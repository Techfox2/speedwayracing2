// T5 (AI targets A1–A4 and A6) on Fernhallow Park, R5 of prompt 14: see ./fixtures/track-ai-targets.ts.
// A2 does not hold yet on the road courses (not after prompt 15's racecraft either): open
// question #55.
import { FERNHALLOW_PARK_DATA } from "../track/fernhallow-park.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

describeTrackAiTargets(FERNHALLOW_PARK_DATA, "stock", {
  A2: "open question #55: 17.3 overtakes per race on average, 20 asked; after lap 1 the field runs 20-100 m apart",
});
