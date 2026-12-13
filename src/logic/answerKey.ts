// The answer key. Import this ONLY where rules are scored (evaluation),
// never from rules.ts or anything that produces a live recommendation.
import verified from "../../data/verified-outcomes.json";
import type { VerifiedOutcome } from "./types";

export const VERIFIED_OUTCOMES = verified.outcomes as Record<string, VerifiedOutcome>;
