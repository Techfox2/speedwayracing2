import { FIXED_DT } from "@game/shared";
import { describe, expect, it } from "vitest";
import { DEFAULT_BINDINGS, PAD, rebindButton } from "./bindings.js";
import {
  applyDeadZone,
  createGamepadInput,
  GAMEPAD_SETTINGS,
  type GamepadLike,
  STANDARD_BUTTON,
  stickToSteer,
} from "./gamepad.js";
import { combineInputs, type InputSource } from "./input-source.js";
import { RebindCapture } from "./rebind-capture.js";
import { KEYBOARD_STEERING } from "./steering.js";

const BUTTONS = 17;

/** A fake standard-mapping pad: set axes and buttons, then poll the source. */
class FakePad implements GamepadLike {
  connected = true;
  mapping = "standard";
  axes = [0, 0, 0, 0];
  buttons = Array.from({ length: BUTTONS }, () => ({ pressed: false, value: 0 }));
  constructor(readonly index: number) {}
  press(button: number, value = 1): this {
    this.buttons[button] = { pressed: value > 0.5, value };
    return this;
  }
  release(button: number): this {
    return this.press(button, 0);
  }
  stick(x: number): this {
    this.axes[0] = x;
    return this;
  }
}

function setup(...pads: FakePad[]) {
  const slots: (FakePad | null)[] = [...pads];
  const source = createGamepadInput(() => slots);
  return { slots, source };
}

const atSpeed = (speed: number) => ({ speed });
const sample = (source: InputSource, speed = 0) => source.sample(FIXED_DT, atSpeed(speed));

describe("stick shaping", () => {
  it("ignores the dead zone and rescales beyond it", () => {
    expect(
      applyDeadZone(GAMEPAD_SETTINGS.stickDeadZone * 0.9, GAMEPAD_SETTINGS.stickDeadZone),
    ).toBe(0);
    expect(applyDeadZone(1, 0.12)).toBe(1);
    expect(applyDeadZone(-1, 0.12)).toBe(-1);
    expect(applyDeadZone(0.56, 0.12)).toBeCloseTo(0.5);
  });

  it("maps full deflection to full lock, keeping the sign", () => {
    expect(stickToSteer(1)).toBe(1);
    expect(stickToSteer(-1)).toBe(-1);
    expect(stickToSteer(0.05)).toBe(0);
    const half = stickToSteer(0.56);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(0.5); // response curve: finer near the centre
  });
});

describe("gamepad input", () => {
  it("steers with the left stick, throttles with RT and brakes with LT", () => {
    const pad = new FakePad(0).stick(1).press(STANDARD_BUTTON.rightTrigger, 0.8);
    pad.press(STANDARD_BUTTON.leftTrigger, 0.3);
    const { source } = setup(pad);
    const input = sample(source);
    expect(input.steer).toBe(1);
    expect(input.throttle).toBeGreaterThan(0.75);
    expect(input.throttle).toBeLessThan(0.8);
    expect(input.brake).toBeGreaterThan(0.2);
  });

  it("applies no smoothing to the stick, even at top speed", () => {
    const pad = new FakePad(0).stick(-1);
    const { source } = setup(pad);
    expect(sample(source, 75).steer).toBe(-1); // full lock on the very first step
    pad.stick(0);
    expect(sample(source, 75).steer).toBe(0); // and straight back
  });

  it("snaps the digital D-pad like keyboard keys (prompt 13)", () => {
    const pad = new FakePad(0).press(STANDARD_BUTTON.dpadRight);
    const { source } = setup(pad);
    expect(sample(source).steer).toBe(KEYBOARD_STEERING.snapAngle);
    pad.release(STANDARD_BUTTON.dpadRight);
    expect(sample(source).steer).toBe(0);
  });

  it("turns button presses into one-shot actions", () => {
    const pad = new FakePad(0).press(STANDARD_BUTTON.start);
    const { source } = setup(pad);
    expect([...source.consumeActions()].sort()).toEqual(["confirm", "pause"]);
    expect(source.consumeActions().size).toBe(0); // still held: no new press
    pad.release(STANDARD_BUTTON.start);
    source.consumeActions();
    pad.press(STANDARD_BUTTON.start);
    expect(source.consumeActions().has("pause")).toBe(true);
  });

  it("the right bumper switches the pit service (prompt 15)", () => {
    const pad = new FakePad(0).press(STANDARD_BUTTON.rightBumper);
    const { source } = setup(pad);
    expect([...source.consumeActions()]).toEqual(["pitService"]);
  });

  it("ignores pads without the standard mapping", () => {
    const pad = new FakePad(0).stick(1);
    pad.mapping = "";
    const { source } = setup(pad);
    expect(sample(source).steer).toBe(0);
  });

  it("follows the last pad that was touched", () => {
    const a = new FakePad(0).stick(1);
    const b = new FakePad(1);
    const { source } = setup(a, b);
    expect(sample(source).steer).toBe(1);
    a.stick(0);
    b.stick(-1);
    expect(sample(source).steer).toBe(-1);
  });
});

describe("connect and disconnect", () => {
  it("picks up a pad connected mid-game", () => {
    const { slots, source } = setup();
    expect(sample(source).steer).toBe(0);
    slots[0] = new FakePad(0).stick(1);
    expect(sample(source).steer).toBe(1);
  });

  it("asks for a pause once when the active pad disconnects", () => {
    const pad = new FakePad(0).stick(1);
    const { slots, source } = setup(pad);
    sample(source);
    pad.connected = false;
    expect(source.consumeActions().has("forcePause")).toBe(true);
    expect(source.consumeActions().has("forcePause")).toBe(false);
    expect(sample(source).steer).toBe(0);
    slots[0] = null;
    expect(source.consumeActions().has("forcePause")).toBe(false);
  });

  it("does not pause when a pad that was never used disconnects", () => {
    const a = new FakePad(0).stick(1);
    const idle = new FakePad(1);
    const { source } = setup(a, idle);
    sample(source);
    idle.connected = false;
    expect(source.consumeActions().has("forcePause")).toBe(false);
  });
});

describe("keyboard and gamepad together", () => {
  function fixed(steer: number, throttle: number, brake: number): InputSource {
    return {
      sample: () => ({ steer, throttle, brake }),
      consumeActions: () => new Set(),
      releaseAll() {},
      dispose() {},
    };
  }

  it("the stronger input wins per control", () => {
    const combined = combineInputs([fixed(0.3, 1, 0), fixed(-0.8, 0.5, 0.2)]);
    expect(combined.sample(FIXED_DT, atSpeed(0))).toEqual({ steer: -0.8, throttle: 1, brake: 0.2 });
  });

  it("keeps a pit-service choice from any source", () => {
    const pit: InputSource = {
      ...fixed(0, 0, 0),
      sample: () => ({ steer: 0, throttle: 0, brake: 0, pitService: "right" }),
    };
    const combined = combineInputs([fixed(0.3, 1, 0), pit]);
    expect(combined.sample(FIXED_DT, atSpeed(0))).toEqual({
      steer: 0.3,
      throttle: 1,
      brake: 0,
      pitService: "right",
    });
  });

  it("merges actions from every source", () => {
    const pad = new FakePad(0).press(STANDARD_BUTTON.b);
    const combined = combineInputs([setup(pad).source, fixed(0, 0, 0)]);
    expect(combined.consumeActions().has("back")).toBe(true);
  });
});

describe("gamepad rebinding (prompt 20 part B)", () => {
  it("uses the bound buttons, a face button as a full pedal", () => {
    const pad = new FakePad(0);
    let bindings = DEFAULT_BINDINGS;
    const source = createGamepadInput(
      () => [pad],
      GAMEPAD_SETTINGS,
      () => bindings,
    );
    bindings = rebindButton(bindings, "throttle", PAD.a).bindings;
    pad.press(STANDARD_BUTTON.rightTrigger, 1);
    expect(source.sample(FIXED_DT, { speed: 0 }).throttle).toBe(0);
    pad.release(STANDARD_BUTTON.rightTrigger).press(PAD.a);
    expect(source.sample(FIXED_DT, { speed: 0 }).throttle).toBe(1);
    expect(source.activePad()).toBe(pad);
  });

  it("hands the next button to a rebind (not one held already), and Start cancels", () => {
    const pad = new FakePad(0);
    const capture = new RebindCapture();
    const source = createGamepadInput(
      () => [pad],
      GAMEPAD_SETTINGS,
      () => DEFAULT_BINDINGS,
      capture,
    );
    pad.press(PAD.a);
    source.consumeActions();
    const got: unknown[] = [];
    capture.listen("button", (press) => got.push(press));
    source.consumeActions(); // Ⓐ still held from opening the rebind: not taken
    expect(got).toEqual([]);
    pad.press(PAD.y);
    expect(source.consumeActions().size).toBe(0);
    expect(got).toEqual([{ kind: "button", button: PAD.y }]);
    capture.listen("button", (press) => got.push(press));
    pad.press(PAD.start);
    expect(source.consumeActions().size).toBe(0);
    expect(got[1]).toEqual({ kind: "cancel" });
  });
});
