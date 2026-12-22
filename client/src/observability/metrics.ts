import { performance } from "node:perf_hooks";
import {
  collectDefaultMetrics,
  Counter,
  Histogram,
  Registry,
} from "prom-client";

const globalMetrics = globalThis as typeof globalThis & {
  sigoWebMetrics?: ReturnType<typeof createMetrics>;
};

function createMetrics() {
  const registry = new Registry();
  registry.setDefaultLabels({ app: "sigo-web" });
  collectDefaultMetrics({ register: registry });

  const backendRequestDuration = new Histogram({
    name: "sigo_front_backend_request_duration_seconds",
    help: "Duração das chamadas do servidor Next.js à API",
    labelNames: ["method", "route", "outcome"] as const,
    buckets: [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60],
    registers: [registry],
  });

  const clientErrors = new Counter({
    name: "sigo_front_client_errors_total",
    help: "Erros JavaScript observados nos navegadores",
    labelNames: ["kind", "route"] as const,
    registers: [registry],
  });

  const clientConnectivity = new Counter({
    name: "sigo_front_client_connectivity_total",
    help: "Eventos de conectividade observados nos navegadores",
    labelNames: ["event", "route"] as const,
    registers: [registry],
  });

  const webVitalsMs = new Histogram({
    name: "sigo_front_web_vitals_ms",
    help: "Métricas de desempenho Web Vitals em milissegundos",
    labelNames: ["name", "rating", "route"] as const,
    buckets: [
      25, 50, 100, 200, 300, 500, 750, 1000, 2000, 3000, 4000, 6000, 10000,
      15000, 20000, 30000, 60000, 120000,
    ],
    registers: [registry],
  });

  const webVitalCls = new Histogram({
    name: "sigo_front_web_vital_cls",
    help: "Cumulative Layout Shift observado nos navegadores",
    labelNames: ["rating", "route"] as const,
    buckets: [0.01, 0.025, 0.05, 0.1, 0.15, 0.25, 0.5, 1],
    registers: [registry],
  });

  return {
    registry,
    backendRequestDuration,
    clientErrors,
    clientConnectivity,
    webVitalsMs,
    webVitalCls,
  };
}

const metrics =
  globalMetrics.sigoWebMetrics ??
  (globalMetrics.sigoWebMetrics = createMetrics());

const HTTP_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
  "HEAD",
]);
const ROUTE_LABEL_LIMIT = 50;
const routeLabels = new Set<string>();

export function normalizeRoute(pathname: string): string {
  const path = pathname.split("?")[0].split("#")[0];
  const normalized = path
    .split("/")
    .map((segment) => {
      if (
        /^\d+$/.test(segment) ||
        /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(segment)
      ) {
        return ":id";
      }
      return segment;
    })
    .join("/")
    .slice(0, 128);

  const route = normalized || "/";
  if (routeLabels.has(route)) return route;
  if (routeLabels.size >= ROUTE_LABEL_LIMIT) return "other";
  routeLabels.add(route);
  return route;
}

function getRoute(input: RequestInfo | URL): string {
  const rawUrl =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  try {
    return normalizeRoute(new URL(rawUrl).pathname);
  } catch {
    return "unknown";
  }
}

export async function observedBackendFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const labels = {
    method: HTTP_METHODS.has(method) ? method : "OTHER",
    route: getRoute(input),
  };
  const startedAt = performance.now();

  try {
    console.log(input);
    const response = await fetch(input, init);
    const outcome =
      response.status >= 500
        ? "http_5xx"
        : response.status >= 400
          ? "http_4xx"
          : "success";
    metrics.backendRequestDuration.observe(
      { ...labels, outcome },
      (performance.now() - startedAt) / 1000,
    );
    return response;
  } catch (error) {
    const outcome =
      error instanceof Error && error.name === "AbortError"
        ? "timeout"
        : "network_error";
    metrics.backendRequestDuration.observe(
      { ...labels, outcome },
      (performance.now() - startedAt) / 1000,
    );
    throw error;
  }
}

export function recordClientEvent(
  event:
    | {
        type: "error";
        kind: "javascript" | "unhandled_rejection";
        route: string;
      }
    | { type: "connectivity"; event: "online" | "offline"; route: string }
    | {
        type: "web-vital";
        name: "LCP" | "INP" | "FCP" | "TTFB" | "CLS";
        rating: "good" | "needs-improvement" | "poor";
        value: number;
        route: string;
      },
): void {
  const route = normalizeRoute(event.route);

  if (event.type === "error") {
    metrics.clientErrors.inc({ kind: event.kind, route });
    return;
  }

  if (event.type === "connectivity") {
    metrics.clientConnectivity.inc({ event: event.event, route });
    return;
  }

  if (event.name === "CLS") {
    metrics.webVitalCls.observe({ rating: event.rating, route }, event.value);
    return;
  }

  metrics.webVitalsMs.observe(
    { name: event.name, rating: event.rating, route },
    event.value,
  );
}

export const metricsRegistry = metrics.registry;
