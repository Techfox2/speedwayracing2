// G2 (and G1 where it applies) on one SRL GT track: see ./fixtures/gt-balance.ts.
import { PORT_VELLAMY_DATA } from "../track/port-vellamy.js";
import { describeGtBalance } from "./fixtures/gt-balance.js";

describeGtBalance(PORT_VELLAMY_DATA);
