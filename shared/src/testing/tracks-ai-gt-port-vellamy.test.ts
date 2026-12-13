// SRL GT AI targets (prompt 17: A1–A4 and A6 with a field spread across the four makes) on
// one GT track: see ./fixtures/track-ai-targets.ts.
import { PORT_VELLAMY_DATA } from "../track/port-vellamy.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

// A2 on the road courses (passes after lap 1) does not hold yet, as for the other series:
// open question #55.
describeTrackAiTargets(PORT_VELLAMY_DATA, "gt", {
  A2: "open question #55: no passes after lap 1 on the street circuit (walls close, short straights), as for SRL Open, 3 asked",
  A4: "open question #65: Medium beats Easy in 3 of 4 seeds; in seed 3 an Easy car starts ahead in every grid pair and, with the makes about 1% apart and few passes, keeps it",
});
