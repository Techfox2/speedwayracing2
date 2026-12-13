// SRL GT AI targets (prompt 17: A1–A4 and A6 with a field spread across the four makes) on
// one GT track: see ./fixtures/track-ai-targets.ts.
import { PROVING_OVAL_DATA } from "../track/proving-oval.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

// A4 does not hold for every seed yet: open question #65.
describeTrackAiTargets(PROVING_OVAL_DATA, "gt", {
  A4: "open question #65: Medium beats Easy in 3 of 4 seeds; in seed 3 an Easy car starts ahead in every grid pair and, with the makes about 1% apart and the GT's moderate draft, an Easy CFT Racing car on pole wins",
});
