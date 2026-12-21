import { NextResponse } from "next/server";
import { recordClientEvent } from "@/observability/metrics";

export const runtime = "nodejs";

const WEB_VITALS = ["LCP", "INP", "FCP", "TTFB", "CLS"] as const;
const RATINGS = ["good", "needs-improvement", "poor"] as const;

type WebVitalName = (typeof WEB_VITALS)[number];
type WebVitalRating = (typeof RATINGS)[number];

function isWebVitalName(value: unknown): value is WebVitalName {
  return (
    typeof value === "string" &&
    WEB_VITALS.includes(value as WebVitalName)
  );
}

function isWebVitalRating(value: unknown): value is WebVitalRating {
  return (
    typeof value === "string" &&
    RATINGS.includes(value as WebVitalRating)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function POST(request: Request): Promise<Response> {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 4096) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!isRecord(payload) || typeof payload.route !== "string") {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }

  const route = payload.route;
  if (!route.startsWith("/") || route.length > 512) {
    return NextResponse.json({ error: "Invalid route" }, { status: 400 });
  }

  if (
    payload.type === "error" &&
    (payload.kind === "javascript" || payload.kind === "unhandled_rejection")
  ) {
    recordClientEvent({
      type: "error",
      kind: payload.kind,
      route,
    });
    return new Response(null, { status: 204 });
  }

  if (
    payload.type === "connectivity" &&
    (payload.event === "online" || payload.event === "offline")
  ) {
    recordClientEvent({
      type: "connectivity",
      event: payload.event,
      route,
    });
    return new Response(null, { status: 204 });
  }

  if (
    payload.type === "web-vital" &&
    isWebVitalName(payload.name) &&
    isWebVitalRating(payload.rating) &&
    typeof payload.value === "number" &&
    Number.isFinite(payload.value) &&
    payload.value >= 0 &&
    payload.value <= 1_000_000
  ) {
    recordClientEvent({
      type: "web-vital",
      name: payload.name,
      rating: payload.rating,
      value: payload.value,
      route,
    });
    return new Response(null, { status: 204 });
  }

  return NextResponse.json({ error: "Unsupported event" }, { status: 400 });
}
