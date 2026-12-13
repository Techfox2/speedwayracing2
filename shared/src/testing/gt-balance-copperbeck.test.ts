// G1 and G2 on Copperbeck Ridge (prompt 17 part D): see ./fixtures/gt-balance.ts.
import { COPPERBECK_RIDGE_DATA } from "../track/copperbeck-ridge.js";
import { describeGtBalance } from "./fixtures/gt-balance.js";

describeGtBalance(COPPERBECK_RIDGE_DATA, true);
