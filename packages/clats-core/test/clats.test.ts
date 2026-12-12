import { describe, expect, it } from "vitest";
import {
  CHALLENGE_IDS, survives,
  type ChallengeResult, type ChallengeVerdict, type Hypothesis,
} from "../src/index.js";

function hypothesis(challenges: ChallengeResult[]): Hypothesis {
  return { id: "h1", direction: "LONG", family: "test", originTime: 0, challenges };
}

function all(verdict: ChallengeVerdict): ChallengeResult[] {
  return CHALLENGE_IDS.map((id) => ({ id, verdict, reason: "test" }));
}

describe("survives()", () => {
  it("11 distinct PASS results survive", () => {
    expect(survives(hypothesis(all("PASS")))).toBe(true);
  });

  it("WARN permits survival", () => {
    const cs = all("PASS");
    cs[0] = { ...cs[0]!, verdict: "WARN" };
    expect(survives(hypothesis(cs))).toBe(true);
  });

  it("duplicate challenge ids fail, even with 11 PASS results", () => {
    const dup = all("PASS");
    dup[10] = { ...dup[0]! };
    expect(survives(hypothesis(dup))).toBe(false);
    expect(survives(hypothesis(
      CHALLENGE_IDS.map(() => ({ id: "C1_CONTEXT" as const, verdict: "PASS" as const, reason: "x" })),
    ))).toBe(false);
  });

  it("a missing challenge fails", () => {
    expect(survives(hypothesis(all("PASS").slice(0, 10)))).toBe(false);
    expect(survives(hypothesis([]))).toBe(false);
  });

  it("any FAIL fails", () => {
    const cs = all("PASS");
    cs[5] = { ...cs[5]!, verdict: "FAIL" };
    expect(survives(hypothesis(cs))).toBe(false);
  });
});
