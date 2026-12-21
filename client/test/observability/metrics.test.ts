import {
  metricsRegistry,
  normalizeRoute,
  observedBackendFetch,
} from "@/observability/metrics";

describe("frontend metrics", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("normalizes dynamic IDs in backend route labels", () => {
    expect(normalizeRoute("/servicos/123?include=history")).toBe(
      "/servicos/:id",
    );
  });

  it("records backend status and latency without query parameters", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{}", { status: 503 })),
    );

    await observedBackendFetch("http://api.local/servicos/123?token=hidden", {
      method: "POST",
    });

    const exposition = await metricsRegistry.metrics();
    expect(exposition).toContain(
      'method="POST",route="/servicos/:id",outcome="http_5xx"',
    );
  });
});
