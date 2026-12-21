import { metricsRegistry } from "@/observability/metrics";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const expected = process.env.METRICS_TOKEN;
  if (!expected) return false;

  const authorization = request.headers.get("authorization") ?? "";
  const provided = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);

  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  );
}

export async function GET(request: Request): Promise<Response> {
  if (!process.env.METRICS_TOKEN) {
    return new Response("METRICS_TOKEN is not configured", { status: 503 });
  }

  console.log(!isAuthorized(request));

  if (!isAuthorized(request)) {
    return new Response("Unauthorized", { status: 401 });
  }

  return new Response(await metricsRegistry.metrics(), {
    headers: {
      "Content-Type": metricsRegistry.contentType,
      "Cache-Control": "no-store",
    },
  });
}
