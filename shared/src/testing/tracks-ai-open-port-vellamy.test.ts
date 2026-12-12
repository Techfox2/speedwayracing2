// O8 (AI targets A1–A4 and A6 for SRL Open races) on Port Vellamy, R5 of prompt 14: see
// ./fixtures/track-ai-targets.ts. A2 and A4 do not hold yet: open question #55.
import { PORT_VELLAMY_DATA } from "../track/port-vellamy.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

describeTrackAiTargets(PORT_VELLAMY_DATA, "open", {
  A2: "open question #55: 5 overtakes in the fewest Easy race, 10 asked",
  A4: "open question #55: Medium is quicker alone but rarely gets past after lap 1",
});
