// O8 (AI targets A1–A4 and A6 for SRL Open races) on Fernhallow Park, R5 of prompt 14: see
// ./fixtures/track-ai-targets.ts. A2 and A4 do not hold yet: open question #55. A1 holds
// since prompt 15 (the bench driver slows for traffic).
import { FERNHALLOW_PARK_DATA } from "../track/fernhallow-park.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

describeTrackAiTargets(FERNHALLOW_PARK_DATA, "open", {
  A2: "open question #55: 7 overtakes in the fewest Easy race, 10 asked",
  A4: "open question #55: Medium is quicker alone but rarely gets past after lap 1",
});
