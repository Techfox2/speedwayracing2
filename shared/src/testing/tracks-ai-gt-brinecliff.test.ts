// SRL GT AI targets (prompt 17: A1–A4 and A6 with a field spread across the four makes) on
// one GT track: see ./fixtures/track-ai-targets.ts.
import { BRINECLIFF_SPEEDWAY_DATA } from "../track/brinecliff-speedway.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

describeTrackAiTargets(BRINECLIFF_SPEEDWAY_DATA, "gt");
