// T5 (AI targets A1–A4 and A6) on Fernhallow Park, R5 of prompt 14: see ./fixtures/track-ai-targets.ts.
// Since prompt 16 A2 on a road course counts passes after lap 1; it does not hold yet: open
// question #55.
import { FERNHALLOW_PARK_DATA } from "../track/fernhallow-park.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

describeTrackAiTargets(FERNHALLOW_PARK_DATA, "stock", {
  A2: "open question #55: about 1–1.5 passes after lap 1 per race with prompt 16's pace spread and pressing, 4 asked",
});
