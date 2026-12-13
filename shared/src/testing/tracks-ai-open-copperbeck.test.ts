// SRL Open AI targets (prompt 17 part D: A1–A4 and A6) on Copperbeck Ridge: see
// ./fixtures/track-ai-targets.ts.
import { COPPERBECK_RIDGE_DATA } from "../track/copperbeck-ridge.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

// A2 (passes after lap 1) and A4 do not hold yet, as on Fernhallow Park and Port Vellamy:
// open question #55.
describeTrackAiTargets(COPPERBECK_RIDGE_DATA, "open", {
  A2: "open question #55: about 1.75 passes after lap 1 per race among Easy cars on the narrow hill road, 3 asked",
  A4: "open question #55: Medium is quicker alone but in a mixed field rarely gets past after lap 1 (seed 1: 6.7 against 6.3)",
});
