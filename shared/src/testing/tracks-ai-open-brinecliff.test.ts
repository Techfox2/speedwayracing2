// O8 (AI targets A1–A4 and A6 for SRL Open races) on brinecliff-speedway: see ./fixtures/track-ai-targets.ts.
import { BRINECLIFF_SPEEDWAY_DATA } from "../track/brinecliff-speedway.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

describeTrackAiTargets(BRINECLIFF_SPEEDWAY_DATA, "open");
