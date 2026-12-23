import { afterEach, describe, expect, it } from "vitest";

import { clearStartTodayRequest, hasStartTodayRequest, requestStartToday } from "@/lib/startToday";

afterEach(clearStartTodayRequest);

describe("start today request", () => {
  it("is off until the button is tapped", () => {
    expect(hasStartTodayRequest(1_000)).toBe(false);
  });

  it("is on right after the tap, and off once used", () => {
    requestStartToday(1_000);
    expect(hasStartTodayRequest(2_000)).toBe(true);
    clearStartTodayRequest();
    expect(hasStartTodayRequest(2_000)).toBe(false);
  });

  it("expires, so a tap that hit the weekly limit can't start a workout later", () => {
    requestStartToday(1_000);
    expect(hasStartTodayRequest(16_000)).toBe(false);
  });

  it("ignores a request from the future (the clock was changed)", () => {
    requestStartToday(10_000);
    expect(hasStartTodayRequest(1_000)).toBe(false);
  });
});
