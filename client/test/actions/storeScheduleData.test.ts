import { storeScheduleDataAction } from "@/actions/services";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookiesMock, cookieSetMock } = vi.hoisted(() => ({
  cookiesMock: vi.fn(),
  cookieSetMock: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: cookiesMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/actions/serverApi", () => ({
  serverApiRequest: vi.fn(),
  serverMultipartRequest: vi.fn(),
}));

describe("storeScheduleDataAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cookiesMock.mockResolvedValue({ set: cookieSetMock });
  });

  it("stores the schedule context and returns success", async () => {
    const schedule = { id: 42, status_programacao: "Programado" };

    const result = await storeScheduleDataAction(
      schedule,
      3,
      "Programado",
      "DCIM-123",
    );

    expect(result).toEqual({ success: true });
    expect(cookieSetMock).toHaveBeenNthCalledWith(
      1,
      "form-data",
      JSON.stringify(schedule),
      { path: "/", maxAge: 1800 },
    );
    expect(cookieSetMock).toHaveBeenNthCalledWith(
      2,
      "idStatusWork",
      JSON.stringify(3),
      { path: "/", maxAge: 1800 },
    );
    expect(cookieSetMock).toHaveBeenNthCalledWith(
      3,
      "statusSchedule",
      "Programado",
      { path: "/", maxAge: 1800 },
    );
    expect(cookieSetMock).toHaveBeenNthCalledWith(
      4,
      "ordemDcim",
      JSON.stringify("DCIM-123"),
      { path: "/", maxAge: 1800 },
    );
  });

  it("returns an error when the context cannot be stored", async () => {
    cookieSetMock.mockImplementationOnce(() => {
      throw new Error("Cookie storage failed");
    });

    const result = await storeScheduleDataAction(null, 3, "", undefined);

    expect(result).toEqual({
      success: false,
      error: "Cookie storage failed",
    });
  });
});
