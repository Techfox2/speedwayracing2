/**
 * Every track spec in the roster (ADR 0011), in menu order. The spec is the only source of a
 * track; ../../race/config.ts races on the data built from these.
 */
import type { TrackSpec } from "../spec.js";
import { BRINECLIFF_SPEEDWAY_SPEC } from "./brinecliff-speedway.js";
import { COPPERBECK_RIDGE_SPEC } from "./copperbeck-ridge.js";
import { DUSTVALE_BOWL_SPEC } from "./dustvale-bowl.js";
import { FERNHALLOW_PARK_SPEC } from "./fernhallow-park.js";
import { LARKMOOR_SUPERSPEEDWAY_SPEC } from "./larkmoor-superspeedway.js";
import { PORT_VELLAMY_SPEC } from "./port-vellamy.js";
import { PROVING_OVAL_SPEC } from "./proving-oval.js";

export const TRACK_SPECS: readonly TrackSpec[] = [
  DUSTVALE_BOWL_SPEC,
  BRINECLIFF_SPEEDWAY_SPEC,
  LARKMOOR_SUPERSPEEDWAY_SPEC,
  FERNHALLOW_PARK_SPEC,
  PORT_VELLAMY_SPEC,
  COPPERBECK_RIDGE_SPEC,
  PROVING_OVAL_SPEC,
];

export {
  BRINECLIFF_SPEEDWAY_SPEC,
  COPPERBECK_RIDGE_SPEC,
  DUSTVALE_BOWL_SPEC,
  FERNHALLOW_PARK_SPEC,
  LARKMOOR_SUPERSPEEDWAY_SPEC,
  PORT_VELLAMY_SPEC,
  PROVING_OVAL_SPEC,
};
