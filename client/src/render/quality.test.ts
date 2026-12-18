import { describe, expect, it } from "vitest";
import { defaultQuality, QUALITY_PRESETS } from "./quality.js";

describe("defaultQuality", () => {
  const strong = { gpu: "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)", cores: 8, memoryGb: 8 };

  it("picks High on an ordinary machine with an integrated GPU", () => {
    expect(defaultQuality(strong)).toBe("high");
  });

  it("picks High when the browser tells us nothing", () => {
    expect(defaultQuality({ gpu: undefined, cores: undefined, memoryGb: undefined })).toBe("high");
  });

  it("picks Low for software rendering, few cores or little memory", () => {
    expect(defaultQuality({ ...strong, gpu: "ANGLE (Google, SwiftShader Device)" })).toBe("low");
    expect(defaultQuality({ ...strong, gpu: "llvmpipe (LLVM 17.0.6, 256 bits)" })).toBe("low");
    expect(defaultQuality({ ...strong, cores: 4 })).toBe("low");
    expect(defaultQuality({ ...strong, memoryGb: 4 })).toBe("low");
  });
});

describe("QUALITY_PRESETS", () => {
  it("makes Low clearly cheaper than High", () => {
    const { low, high } = QUALITY_PRESETS;
    expect(low.shadows).toBe(false);
    expect(high.shadows).toBe(true);
    expect(low.antialias).toBe(false);
    expect(low.maxPixelRatio).toBeLessThan(high.maxPixelRatio);
    expect(low.carDetailDistance).toBeLessThan(high.carDetailDistance);
    expect(low.crowdDensity).toBeLessThan(high.crowdDensity);
    expect(low.trees).toBeLessThan(high.trees);
  });
});

describe("Ultra (prompt 20 part B)", () => {
  it("is above High on every detail and is never the default", () => {
    const { high, ultra } = QUALITY_PRESETS;
    expect(ultra.shadows).toBe(true);
    expect(ultra.shadowMapSize).toBeGreaterThan(high.shadowMapSize);
    expect(ultra.supersample).toBeGreaterThan(high.supersample);
    expect(ultra.carDetailDistance).toBeGreaterThan(high.carDetailDistance);
    expect(ultra.crowdDensity).toBeGreaterThan(high.crowdDensity);
    expect(ultra.trees).toBeGreaterThan(high.trees);
    expect(ultra.anisotropy).toBeGreaterThan(high.anisotropy);
    expect(ultra.fencePostSpacing).toBeLessThan(high.fencePostSpacing);
    const best = { gpu: "ANGLE (NVIDIA, NVIDIA GeForce RTX)", cores: 32, memoryGb: 64 };
    expect(defaultQuality(best)).toBe("high");
  });

  it("leaves Low and High as they were", () => {
    expect(QUALITY_PRESETS.low).toMatchObject({
      shadowMapSize: 0,
      maxPixelRatio: 1,
      supersample: 1,
      trees: 110,
    });
    expect(QUALITY_PRESETS.high).toMatchObject({
      shadowMapSize: 2048,
      maxPixelRatio: 2,
      supersample: 1,
      trees: 280,
    });
  });
});
