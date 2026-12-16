/**
 * CLATS core — PORT IN PROGRESS.
 *
 * This package contains the typed skeleton of the CLATS
 * v5.0 "Decision OS" architecture (originally Pine Script v6 for XAUUSD):
 * stages S0-S3, the 11 falsification challenges, and plan lifecycle states.
 * Phase 1 (marks.ts) ports S0-S2: swings, structure, zones and levels,
 * drawn on the chart as descriptive marks. It produces NO signals: no
 * direction, entry, stop or target. Stage 3 must not be shown until it is
 * ported and validated in Shadow (see README roadmap).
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

/**
 * A hypothesis survives only if every one of the 11 challenges reported
 * exactly once and none FAILed. Duplicates, missing challenges, or
 * unknown ids never survive. No score overrides a FAIL.
 */
export function survives(h: Hypothesis): boolean {
  if (h.challenges.length !== CHALLENGE_IDS.length) return false;
  const seen = new Set<ChallengeId>();
  for (const c of h.challenges) {
    if (!CHALLENGE_IDS.includes(c.id) || seen.has(c.id)) return false;
    seen.add(c.id);
    if (c.verdict === "FAIL") return false;
  }
  return seen.size === CHALLENGE_IDS.length;
}

export * from "./marks.js";
export * from "./lines.js";
export * from "./ask.js";
