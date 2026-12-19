import { describe, expect, it } from "vitest";
import {
  formatSessionCountdown,
  sessionBandsForRange,
  sessionStatus,
  zonedTimeToUtcMs,
} from "../src/sessions.js";

const utc = (iso: string): number => Date.parse(iso);

// 2026-01-15 is a Thursday (winter: London GMT = UTC, New York EST = UTC-5,
// Kuwait UTC+3 year-round). 2026-07-15 is a Wednesday (summer: London
// BST = UTC+1, New York EDT = UTC-4).
describe("zonedTimeToUtcMs", () => {
  it("winter: London 08:00 local is 08:00 UTC, New York 09:30 is 14:30 UTC", () => {
    expect(zonedTimeToUtcMs("Europe/London", 2026, 1, 15, 8, 0)).toBe(utc("2026-01-15T08:00:00Z"));
    expect(zonedTimeToUtcMs("America/New_York", 2026, 1, 15, 9, 30)).toBe(utc("2026-01-15T14:30:00Z"));
  });

  it("summer: London 08:00 local is 07:00 UTC, New York 09:30 is 13:30 UTC", () => {
    expect(zonedTimeToUtcMs("Europe/London", 2026, 7, 15, 8, 0)).toBe(utc("2026-07-15T07:00:00Z"));
    expect(zonedTimeToUtcMs("America/New_York", 2026, 7, 15, 9, 30)).toBe(utc("2026-07-15T13:30:00Z"));
  });

  it("Kuwait is UTC+3 in both seasons", () => {
    expect(zonedTimeToUtcMs("Asia/Kuwait", 2026, 1, 15, 17, 30)).toBe(utc("2026-01-15T14:30:00Z"));
    expect(zonedTimeToUtcMs("Asia/Kuwait", 2026, 7, 15, 16, 30)).toBe(utc("2026-07-15T13:30:00Z"));
  });
});

describe("sessionBandsForRange", () => {
  it("winter day: London 08:00-16:30 UTC, New York 14:30-21:00 UTC, sorted", () => {
    const bands = sessionBandsForRange(utc("2026-01-15T00:00:00Z"), utc("2026-01-16T00:00:00Z"));
    expect(bands).toEqual([
      { kind: "london", start: utc("2026-01-15T08:00:00Z"), end: utc("2026-01-15T16:30:00Z") },
      { kind: "newyork", start: utc("2026-01-15T14:30:00Z"), end: utc("2026-01-15T21:00:00Z") },
    ]);
  });

  it("summer day: London 07:00-15:30 UTC, New York 13:30-20:00 UTC", () => {
    const bands = sessionBandsForRange(utc("2026-07-15T00:00:00Z"), utc("2026-07-16T00:00:00Z"));
    expect(bands).toEqual([
      { kind: "london", start: utc("2026-07-15T07:00:00Z"), end: utc("2026-07-15T15:30:00Z") },
      { kind: "newyork", start: utc("2026-07-15T13:30:00Z"), end: utc("2026-07-15T20:00:00Z") },
    ]);
  });

  it("range inside the overlap returns both bands at full extent, unclipped", () => {
    const bands = sessionBandsForRange(utc("2026-01-15T15:00:00Z"), utc("2026-01-15T15:15:00Z"));
    expect(bands).toEqual([
      { kind: "london", start: utc("2026-01-15T08:00:00Z"), end: utc("2026-01-15T16:30:00Z") },
      { kind: "newyork", start: utc("2026-01-15T14:30:00Z"), end: utc("2026-01-15T21:00:00Z") },
    ]);
  });

  it("multi-day range returns every overlapping band sorted by start", () => {
    const bands = sessionBandsForRange(utc("2026-01-15T00:00:00Z"), utc("2026-01-17T00:00:00Z"));
    expect(bands.map((b) => `${b.kind}@${new Date(b.start).toISOString()}`)).toEqual([
      "london@2026-01-15T08:00:00.000Z",
      "newyork@2026-01-15T14:30:00.000Z",
      "london@2026-01-16T08:00:00.000Z",
      "newyork@2026-01-16T14:30:00.000Z",
    ]);
  });

  it("bands merely touching a range boundary do not overlap", () => {
    // Ends exactly at London open.
    expect(sessionBandsForRange(utc("2026-01-15T07:00:00Z"), utc("2026-01-15T08:00:00Z"))).toEqual([]);
    // Starts exactly at London close; New York is still open.
    const bands = sessionBandsForRange(utc("2026-01-15T16:30:00Z"), utc("2026-01-15T17:00:00Z"));
    expect(bands.map((b) => b.kind)).toEqual(["newyork"]);
  });

  it("weekend range has no bands; empty/inverted ranges are empty", () => {
    // Sat 2026-01-17 00:00 UTC through Mon 2026-01-19 00:00 UTC.
    expect(sessionBandsForRange(utc("2026-01-17T00:00:00Z"), utc("2026-01-19T00:00:00Z"))).toEqual([]);
    const t = utc("2026-01-15T12:00:00Z");
    expect(sessionBandsForRange(t, t)).toEqual([]);
    expect(sessionBandsForRange(t, t - 1)).toEqual([]);
  });
});

describe("sessionStatus", () => {
  it("winter before New York open: London active, NY opens 14:30 UTC = 17:30 Kuwait", () => {
    const status = sessionStatus(utc("2026-01-15T14:00:00Z"));
    expect(status.active).toEqual(["london"]);
    expect(status.next).toEqual({
      kind: "newyork",
      opensAt: utc("2026-01-15T14:30:00Z"),
      inMs: 30 * 60_000,
    });
    expect(status.kuwaitTimeForNext).toBe("17:30");
  });

  it("summer before New York open: NY opens 13:30 UTC = 16:30 Kuwait", () => {
    const status = sessionStatus(utc("2026-07-15T13:00:00Z"));
    expect(status.active).toEqual(["london"]);
    expect(status.next).toEqual({
      kind: "newyork",
      opensAt: utc("2026-07-15T13:30:00Z"),
      inMs: 30 * 60_000,
    });
    expect(status.kuwaitTimeForNext).toBe("16:30");
  });

  it("overlap: both sessions active (winter 15:00 UTC, summer 14:00 UTC)", () => {
    expect(sessionStatus(utc("2026-01-15T15:00:00Z")).active).toEqual(["london", "newyork"]);
    expect(sessionStatus(utc("2026-07-15T14:00:00Z")).active).toEqual(["london", "newyork"]);
    // Next opening after the winter overlap is London the following day.
    const status = sessionStatus(utc("2026-01-15T15:00:00Z"));
    expect(status.next?.kind).toBe("london");
    expect(status.next?.opensAt).toBe(utc("2026-01-16T08:00:00Z"));
    expect(status.kuwaitTimeForNext).toBe("11:00");
  });

  it("open instant is active, close instant is not", () => {
    expect(sessionStatus(utc("2026-01-15T08:00:00Z")).active).toEqual(["london"]);
    expect(sessionStatus(utc("2026-01-15T16:30:00Z")).active).toEqual(["newyork"]);
    expect(sessionStatus(utc("2026-01-15T21:00:00Z")).active).toEqual([]);
  });

  it("weekend: closed Saturday, next is London Monday 08:00 UTC = 11:00 Kuwait", () => {
    const status = sessionStatus(utc("2026-01-17T12:00:00Z")); // Saturday
    expect(status.active).toEqual([]);
    expect(status.next).toEqual({
      kind: "london",
      opensAt: utc("2026-01-19T08:00:00Z"), // Monday
      inMs: utc("2026-01-19T08:00:00Z") - utc("2026-01-17T12:00:00Z"),
    });
    expect(status.kuwaitTimeForNext).toBe("11:00");
    // Sunday evening is likewise closed with the same next open.
    const sunday = sessionStatus(utc("2026-01-18T20:00:00Z"));
    expect(sunday.active).toEqual([]);
    expect(sunday.next?.opensAt).toBe(utc("2026-01-19T08:00:00Z"));
  });

  it("Friday after New York close: next is London Monday", () => {
    const status = sessionStatus(utc("2026-01-16T22:00:00Z"));
    expect(status.active).toEqual([]);
    expect(status.next?.kind).toBe("london");
    expect(status.next?.opensAt).toBe(utc("2026-01-19T08:00:00Z"));
  });
});

describe("formatSessionCountdown", () => {
  it("formats minutes, hours, and days", () => {
    expect(formatSessionCountdown(45 * 60_000)).toBe("45m");
    expect(formatSessionCountdown(80 * 60_000)).toBe("1h 20m");
    expect(formatSessionCountdown(60 * 60_000)).toBe("1h");
    expect(formatSessionCountdown((2 * 24 + 3) * 60 * 60_000)).toBe("2d 3h");
    expect(formatSessionCountdown(2 * 24 * 60 * 60_000)).toBe("2d");
  });

  it("floors partial minutes and uses <1m under a minute / at / past zero", () => {
    expect(formatSessionCountdown(90_000)).toBe("1m");
    expect(formatSessionCountdown(59_999)).toBe("<1m");
    expect(formatSessionCountdown(0)).toBe("<1m");
    expect(formatSessionCountdown(-5 * 60_000)).toBe("<1m");
  });
});
