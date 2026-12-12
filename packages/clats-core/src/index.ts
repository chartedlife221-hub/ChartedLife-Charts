/**
 * CLATS core — PORT IN PROGRESS.
 *
 * This package currently contains only the typed skeleton of the CLATS
 * v5.0 "Decision OS" architecture (originally Pine Script v6 for XAUUSD):
 * stages S0-S3, the 11 falsification challenges, and plan lifecycle states.
 * It produces NO signals and must not be presented as a working indicator
 * until each engine is ported and validated in Shadow (see README roadmap).
 */

export type ClatsStage =
  | "S0_PRIMITIVE_FACTS"
  | "S1_CONTEXT"
  | "S2_UNDERSTANDING"
  | "S3A_CANDIDATE_HYPOTHESES"
  | "S3B_TRADE_CONSTRUCTION"
  | "S3C_CHALLENGE_ENGINE"
  | "S3D_SURVIVING_HYPOTHESIS"
  | "PLAN_LIFECYCLE";

export const CLATS_STAGES: readonly ClatsStage[] = [
  "S0_PRIMITIVE_FACTS",
  "S1_CONTEXT",
  "S2_UNDERSTANDING",
  "S3A_CANDIDATE_HYPOTHESES",
  "S3B_TRADE_CONSTRUCTION",
  "S3C_CHALLENGE_ENGINE",
  "S3D_SURVIVING_HYPOTHESIS",
  "PLAN_LIFECYCLE",
] as const;

export type ChallengeId =
  | "C1_CONTEXT" | "C2_STRUCTURE" | "C3_LIQUIDITY" | "C4_LOCATION"
  | "C5_ZONE_QUALITY" | "C6_FRESHNESS" | "C7_CONFLICT" | "C8_EXECUTION"
  | "C9_REWARD" | "C10_MATURITY" | "C11_SESSION";

export const CHALLENGE_IDS: readonly ChallengeId[] = [
  "C1_CONTEXT", "C2_STRUCTURE", "C3_LIQUIDITY", "C4_LOCATION",
  "C5_ZONE_QUALITY", "C6_FRESHNESS", "C7_CONFLICT", "C8_EXECUTION",
  "C9_REWARD", "C10_MATURITY", "C11_SESSION",
] as const;

/** FAIL kills the hypothesis; WARN permits survival and stays visible. */
export type ChallengeVerdict = "PASS" | "WARN" | "FAIL";

export interface ChallengeResult {
  id: ChallengeId;
  verdict: ChallengeVerdict;
  reason: string;
}

export type Authority = "SHADOW_LEGACY_LIVE" | "STAGE3";

export type PlanState =
  | "CANDIDATE" | "VALID" | "ENTERED" | "TP_HIT" | "SL_HIT"
  | "INVALIDATED" | "EXPIRED" | "SUPERSEDED";

export interface Hypothesis {
  id: string;
  direction: "LONG" | "SHORT";
  family: string;
  originTime: number;
  challenges: ChallengeResult[];
}

/** A hypothesis survives only if no challenge FAILs. No score overrides. */
export function survives(h: Hypothesis): boolean {
  return h.challenges.length === CHALLENGE_IDS.length &&
    h.challenges.every((c) => c.verdict !== "FAIL");
}
