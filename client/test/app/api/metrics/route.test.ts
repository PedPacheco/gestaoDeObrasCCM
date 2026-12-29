import { GET } from "@/app/api/metrics/route";

describe("GET /api/metrics", () => {
  const originalToken = process.env.METRICS_TOKEN;

  afterEach(() => {
    if (originalToken === undefined) {
      delete process.env.METRICS_TOKEN;
    } else {
      process.env.METRICS_TOKEN = originalToken;
    }
  });

  it("requires a configured token", async () => {
    delete process.env.METRICS_TOKEN;

    const response = await GET(new Request("http://localhost/api/metrics"));

    expect(response.status).toBe(503);
  });

  it("returns Prometheus metrics only with a valid bearer token", async () => {
    process.env.METRICS_TOKEN = "test-metrics-token";

    const unauthorized = await GET(
      new Request("http://localhost/api/metrics"),
    );
    const authorized = await GET(
      new Request("http://localhost/api/metrics", {
        headers: { Authorization: "Bearer test-metrics-token" },
      }),
    );

    expect(unauthorized.status).toBe(401);
    expect(authorized.status).toBe(200);
    expect(authorized.headers.get("content-type")).toContain(
      "text/plain",
    );
    expect(await authorized.text()).toContain(
      "sigo_front_backend_request_duration_seconds",
    );
  });
});
