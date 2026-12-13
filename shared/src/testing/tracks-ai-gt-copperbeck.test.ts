// SRL GT AI targets (prompt 17 part D: A1–A4 and A6 with a field spread across the four
// makes) on Copperbeck Ridge: see ./fixtures/track-ai-targets.ts.
import { COPPERBECK_RIDGE_DATA } from "../track/copperbeck-ridge.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

// A2 on the road courses (passes after lap 1) does not hold yet, as on Fernhallow Park and
// Port Vellamy: open question #55. A4 in one seed: #65.
describeTrackAiTargets(COPPERBECK_RIDGE_DATA, "gt", {
  A2: "open question #55: no passes after lap 1 among Easy cars on the narrow hill road (3 asked), as on the other road courses",
  A4: "open question #65: in seed 3 an Easy car starts ahead in every grid pair and, with few passes after lap 1, Medium averages 6.8 against Easy's 6.2",
});
