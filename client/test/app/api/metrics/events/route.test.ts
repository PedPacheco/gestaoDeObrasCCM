import { POST } from "@/app/api/metrics/events/route";

describe("POST /api/metrics/events", () => {
  it("accepts supported browser telemetry and rejects invalid metric labels", async () => {
    const accepted = await POST(
      new Request("http://localhost/api/metrics/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "web-vital",
          name: "LCP",
          rating: "good",
          value: 1200,
          route: "/servicos/123",
        }),
      }),
    );

    const rejected = await POST(
      new Request("http://localhost/api/metrics/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "web-vital",
          name: "arbitrary-label",
          rating: "good",
          value: 1200,
          route: "/",
        }),
      }),
    );

    expect(accepted.status).toBe(204);
    expect(rejected.status).toBe(400);
  });
});
