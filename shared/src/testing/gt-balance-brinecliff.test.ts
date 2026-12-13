// G2 (and G1 where it applies) on one SRL GT track: see ./fixtures/gt-balance.ts.
import { BRINECLIFF_SPEEDWAY_DATA } from "../track/brinecliff-speedway.js";
import { describeGtBalance } from "./fixtures/gt-balance.js";

describeGtBalance(BRINECLIFF_SPEEDWAY_DATA, true);
