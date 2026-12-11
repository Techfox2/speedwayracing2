// T5 (AI targets A1–A4 and A6) on Fernhallow Park, R5 of prompt 14: see ./fixtures/track-ai-targets.ts.
// A2 does not hold yet on the road courses: open question #55.
import { FERNHALLOW_PARK_DATA } from "../track/fernhallow-park.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

describeTrackAiTargets(FERNHALLOW_PARK_DATA, "stock", {
  A2: "open question #55: 17.5 overtakes per race on average, 20 asked",
});
