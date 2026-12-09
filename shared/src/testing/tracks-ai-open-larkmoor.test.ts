// O8 (AI targets A1–A4 and A6 for SRL Open races) on larkmoor-superspeedway: see ./fixtures/track-ai-targets.ts.
import { LARKMOOR_SUPERSPEEDWAY_DATA } from "../track/larkmoor-superspeedway.js";
import { describeTrackAiTargets } from "./fixtures/track-ai-targets.js";

describeTrackAiTargets(LARKMOOR_SUPERSPEEDWAY_DATA, "open");
