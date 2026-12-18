import { describe, expect, it } from "vitest";
import type { GamepadLike, VibrationActuatorLike } from "./gamepad.js";
import { Rumble, type RumbleFrame, rumbleEffect } from "./rumble.js";

const QUIET: RumbleFrame = { contact: false, wallHit: false, kerb: 0, gravel: 0 };

function fakePad() {
  const calls: { strongMagnitude: number; weakMagnitude: number; duration: number }[] = [];
  let resets = 0;
  const actuator: VibrationActuatorLike = {
    playEffect: (_type, params) => {
      calls.push(params);
      return Promise.resolve("complete");
    },
    reset: () => {
      resets++;
      return Promise.resolve("complete");
    },
  };
  const pad: GamepadLike = {
    index: 0,
    connected: true,
    mapping: "standard",
    axes: [0, 0, 0, 0],
    buttons: [],
    vibrationActuator: actuator,
  };
  return { pad, calls, resets: () => resets };
}

describe("controller vibration (prompt 20 part B)", () => {
  it("rumbles hard on a wall hit, less on contact, lightly on kerbs and gravel", () => {
    const wall = rumbleEffect({ ...QUIET, wallHit: true });
    const contact = rumbleEffect({ ...QUIET, contact: true });
    const kerb = rumbleEffect({ ...QUIET, kerb: 1 });
    const gravel = rumbleEffect({ ...QUIET, gravel: 1 });
    expect(wall?.strongMagnitude).toBe(1);
    expect(contact?.strongMagnitude).toBeLessThan(1);
    expect(kerb?.strongMagnitude).toBeLessThan(contact?.strongMagnitude ?? 0);
    expect(gravel?.strongMagnitude).toBeGreaterThan(kerb?.strongMagnitude ?? 1);
    expect(rumbleEffect(QUIET)).toBeUndefined();
    // Slow over a kerb: a fainter buzz; almost stopped: none.
    expect(rumbleEffect({ ...QUIET, kerb: 0.5 })?.weakMagnitude).toBeLessThan(
      kerb?.weakMagnitude ?? 0,
    );
    expect(rumbleEffect({ ...QUIET, kerb: 0.01 })).toBeUndefined();
  });

  it("plays on the active pad only when vibration is on", () => {
    const { pad, calls } = fakePad();
    const rumble = new Rumble(() => pad);
    rumble.update(false, { ...QUIET, wallHit: true }, 0);
    expect(calls).toHaveLength(0);
    rumble.update(true, { ...QUIET, wallHit: true }, 0);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.strongMagnitude).toBe(1);
  });

  it("renews a surface buzz at most every 100 ms, and never over a hit", () => {
    const { pad, calls } = fakePad();
    const rumble = new Rumble(() => pad);
    for (let t = 0; t < 1000; t += 16) rumble.update(true, { ...QUIET, kerb: 1 }, t);
    expect(calls.length).toBeGreaterThanOrEqual(7);
    expect(calls.length).toBeLessThanOrEqual(10);
    calls.length = 0;
    rumble.update(true, { ...QUIET, wallHit: true }, 2000);
    rumble.update(true, { ...QUIET, kerb: 1 }, 2100);
    expect(calls).toHaveLength(1);
  });

  it("does nothing without a pad or a pad without motors, and stops on request", () => {
    new Rumble(() => undefined).update(true, { ...QUIET, wallHit: true }, 0);
    const { pad, resets } = fakePad();
    const bare: GamepadLike = { ...pad, vibrationActuator: null };
    new Rumble(() => bare).update(true, { ...QUIET, wallHit: true }, 0);
    const rumble = new Rumble(() => pad);
    rumble.stop();
    expect(resets()).toBe(1);
  });
});
