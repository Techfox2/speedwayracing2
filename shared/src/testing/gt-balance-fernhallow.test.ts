// G2 (and G1 where it applies) on one SRL GT track: see ./fixtures/gt-balance.ts.
import { FERNHALLOW_PARK_DATA } from "../track/fernhallow-park.js";
import { describeGtBalance } from "./fixtures/gt-balance.js";

describeGtBalance(FERNHALLOW_PARK_DATA, true);
