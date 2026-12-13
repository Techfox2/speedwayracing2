import type { CarState } from "../car/types.js";
import { imul } from "../math/index.js";

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const BYTE_MASK = 0xff;
const FLOAT64_BYTES = 8;

const scratch = new DataView(new ArrayBuffer(FLOAT64_BYTES));

function mixByte(hash: number, byte: number): number {
  return imul(hash ^ (byte & BYTE_MASK), FNV_PRIME);
}

function mixFloat64(hash: number, value: number): number {
  scratch.setFloat64(0, value, true);
  let h = hash;
  for (let i = 0; i < FLOAT64_BYTES; i++) h = mixByte(h, scratch.getUint8(i));
  return h;
}

/**
 * Stable 32-bit FNV-1a hash of a car state, over the exact bit patterns of every field,
 * returned as 8 hex digits. Two states hash equal only if every field is bit-identical
 * (in practice). Field order is fixed: changing it changes every hash.
 */
export function hashCarState(state: CarState): string {
  return toHex(mixCarState(FNV_OFFSET_BASIS, state));
}

/** Hash of several car states in order (for multi-car races). */
export function hashCarStates(states: readonly CarState[]): string {
  let h = FNV_OFFSET_BASIS;
  for (const state of states) h = mixCarState(h, state);
  return toHex(h);
}

function toHex(h: number): string {
  return (h >>> 0).toString(16).padStart(8, "0");
}

function mixCarState(start: number, state: CarState): number {
  let h = start;
  h = mixFloat64(h, state.x);
  h = mixFloat64(h, state.y);
  h = mixFloat64(h, state.heading);
  h = mixFloat64(h, state.speed);
  h = mixFloat64(h, state.lateralSpeed);
  h = mixFloat64(h, state.vx);
  h = mixFloat64(h, state.vy);
  h = mixFloat64(h, state.yawRate);
  h = mixByte(h, state.surface);
  h = mixByte(h, state.wallContact ? 1 : 0);
  h = mixFloat64(h, state.tyreWear.fl);
  h = mixFloat64(h, state.tyreWear.fr);
  h = mixFloat64(h, state.tyreWear.rl);
  h = mixFloat64(h, state.tyreWear.rr);
  h = mixFloat64(h, state.brake);
  h = mixFloat64(h, state.reverseHold);
  h = mixFloat64(h, state.wheelSlip.front);
  h = mixFloat64(h, state.wheelSlip.rear);
  return h;
}
