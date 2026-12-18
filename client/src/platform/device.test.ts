import { describe, expect, it } from "vitest";
import { isPhoneOrTablet } from "./platform.js";

const SURFACE_EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPAD_AS_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID_TABLET =
  "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CHROMEBOOK =
  "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

describe("isPhoneOrTablet", () => {
  it("counts a Windows touch device (a Surface) as a desktop, whatever its touch points", () => {
    expect(isPhoneOrTablet({ userAgent: SURFACE_EDGE, maxTouchPoints: 10, uaMobile: false })).toBe(
      false,
    );
    expect(isPhoneOrTablet({ userAgent: SURFACE_EDGE, maxTouchPoints: 10 })).toBe(false);
  });
  it("counts a touch Chromebook as a desktop", () => {
    expect(isPhoneOrTablet({ userAgent: CHROMEBOOK, maxTouchPoints: 10, uaMobile: false })).toBe(
      false,
    );
  });
  it("counts a Mac without touch as a desktop", () => {
    expect(isPhoneOrTablet({ userAgent: IPAD_AS_MAC, maxTouchPoints: 0 })).toBe(false);
  });
  it("counts phones and tablets as mobile", () => {
    expect(isPhoneOrTablet({ userAgent: IPHONE, maxTouchPoints: 5 })).toBe(true);
    expect(isPhoneOrTablet({ userAgent: IPAD_AS_MAC, maxTouchPoints: 5 })).toBe(true);
    expect(
      isPhoneOrTablet({ userAgent: ANDROID_TABLET, maxTouchPoints: 10, uaMobile: false }),
    ).toBe(true);
    expect(isPhoneOrTablet({ userAgent: SURFACE_EDGE, maxTouchPoints: 10, uaMobile: true })).toBe(
      true,
    );
  });
});
