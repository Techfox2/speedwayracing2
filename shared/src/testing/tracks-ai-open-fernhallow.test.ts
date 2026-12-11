// O8 (AI targets A1–A4 and A6 for SRL Open races) on Fernhallow Park, R5 of prompt 14: see
// ./fixtures/track-ai-targets.ts. A1, A2 and A4 do not hold yet: open question #55.
import { FERNHALLOW_PARK_DATA } from "../track/fernhallow-park.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

describeTrackAiTargets(FERNHALLOW_PARK_DATA, "open", {
  A1: "open question #55: the traffic-blind bench driver hits the lap-1 pack and sticks in the gravel",
  A2: "open question #55: 7 overtakes in the fewest Easy race, 10 asked",
  A4: "open question #55: Medium is quicker but rarely gets past",
});
