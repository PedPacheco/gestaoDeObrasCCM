"use client";

import { useEffect } from "react";
import { useReportWebVitals } from "next/web-vitals";

type TelemetryEvent =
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
    };

function reportEvent(event: TelemetryEvent): void {
  void fetch("/api/metrics/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...event, route: window.location.pathname }),
    keepalive: true,
  }).catch((error: unknown) => {
    console.warn("Falha ao enviar evento de observabilidade do cliente", error);
  });
}

export function ClientTelemetry() {
  useReportWebVitals((metric) => {
    if (
      metric.name !== "LCP" &&
      metric.name !== "INP" &&
      metric.name !== "FCP" &&
      metric.name !== "TTFB" &&
      metric.name !== "CLS"
    ) {
      return;
    }

    reportEvent({
      type: "web-vital",
      name: metric.name,
      rating: metric.rating,
      value: metric.value,
      route: window.location.pathname,
    });
  });

  useEffect(() => {
    let connectivityLost = false;

    const onError = () => {
      reportEvent({
        type: "error",
        kind: "javascript",
        route: window.location.pathname,
      });
    };
    const onUnhandledRejection = () => {
      reportEvent({
        type: "error",
        kind: "unhandled_rejection",
        route: window.location.pathname,
      });
    };
    const onOffline = () => {
      connectivityLost = true;
    };
    const onOnline = () => {
      if (connectivityLost) {
        connectivityLost = false;
        reportEvent({
          type: "connectivity",
          event: "offline",
          route: window.location.pathname,
        });
      }
      reportEvent({
        type: "connectivity",
        event: "online",
        route: window.location.pathname,
      });
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);

    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  return null;
}
