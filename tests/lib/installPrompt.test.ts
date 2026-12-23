import { describe, expect, it } from "vitest";

import { isIosSafari } from "@/lib/installPrompt";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";

describe("isIosSafari", () => {
  it("is true in Safari on an iPhone, and on an iPad that says it is a Mac", () => {
    expect(isIosSafari(`${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`, 5)).toBe(true);
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
    expect(isIosSafari(mac, 5)).toBe(true);
    expect(isIosSafari(mac, 0)).toBe(false);
  });

  it.each([
    ["Instagram", `${IPHONE} Mobile/15E148 Instagram 390.0.0.28.85 (iPhone15,2; iOS 18_5; en_US)`],
    ["Facebook", `${IPHONE} Mobile/15E148 [FBAN/FBIOS;FBAV/500.0.0.0;FBDV/iPhone15,2]`],
    ["TikTok", `${IPHONE} Mobile/15E148 musical_ly_39.0.0 BytedanceWebview/d8a21c6`],
    ["Chrome", `${IPHONE} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`]
  ])("is false in %s, which has different steps or none", (_name, userAgent) => {
    expect(isIosSafari(userAgent, 5)).toBe(false);
  });
});
