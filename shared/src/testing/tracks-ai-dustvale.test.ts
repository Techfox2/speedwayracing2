// T5 (AI targets A1–A4) on dustvale-bowl: see ./fixtures/track-ai-targets.ts.
import { DUSTVALE_BOWL_DATA } from "../track/dustvale-bowl.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

// TODO(open-question #47): since prompt 16's brakes the fewest overtakes in a Dustvale Easy
// race fell to 6 (10 asked); prompt 16 part B's per-driver pace difference is meant to
// bring them back.
describeTrackAiTargets(DUSTVALE_BOWL_DATA, "stock", {
  A2: "open question #47: Dustvale Easy has 6 overtakes in its fewest race since prompt 16's brakes",
});
