// O8 (AI targets A1–A4 and A6 for SRL Open races) on proving-oval: see ./fixtures/track-ai-targets.ts.
import { PROVING_OVAL_DATA } from "../track/proving-oval.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

describeTrackAiTargets(PROVING_OVAL_DATA, "open");
