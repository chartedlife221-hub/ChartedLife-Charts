import { supabase } from "./supabase.js";

export class SyncConflictError extends Error {
  constructor() { super("sync-conflict"); this.name = "SyncConflictError"; }
}
export interface CloudState {
  /** Monotonic revision; push refuses to overwrite a newer rev. */
  rev?: number;
  watchlist?: unknown;
  drawings?: Record<string, unknown>;
  /** Additive from v0.10.0; older clients ignore it, newer validate it. */
  alerts?: unknown;
  settings?: Record<string, unknown>;
}

export async function fetchCloudState(userId: string): Promise<CloudState | null> {
  const { data, error } = await supabase
    .from("user_state").select("state").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.state as CloudState | undefined) ?? null;
}

export async function pushCloudState(
  userId: string, state: CloudState, expectedRev?: number,
): Promise<number> {
  // Revision guard: never silently overwrite a newer cloud copy
  // (concurrent phone+desktop edits). Caller tracks last seen rev.
  const current = await fetchCloudState(userId);
  const currentRev = typeof current?.rev === "number" ? current.rev : 0;
  if (expectedRev !== undefined && current && currentRev !== expectedRev) {
    throw new SyncConflictError();
  }
  const rev = Math.max(currentRev, expectedRev ?? 0) + 1;
  const { error } = await supabase.from("user_state").upsert(
    { user_id: userId, state: { ...state, rev }, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(error.message);
  return rev;
}

export function collectDrawings(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let keys: string[] = [];
  try {
    keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      .filter((k): k is string => !!k?.startsWith("chartedlife.drawings."));
  } catch { return out; /* storage unavailable */ }
  for (const k of keys) {
    // Per-key guard: one corrupt value must not abort collection of the
    // other symbols (a partial/empty result would overwrite the cloud
    // copy on the next push and silently drop drawings from exports).
    try {
      const raw = localStorage.getItem(k);
      if (raw) out[k] = JSON.parse(raw) as unknown;
    } catch { /* skip this symbol's corrupt entry only */ }
  }
  return out;
}

/**
 * Delete tombstone: after the user deletes their cloud data, remember
 * which account did so on this device. On a later sign-in with an empty
 * cloud state, App must not treat it as "first time, import this
 * device" — that would silently re-upload everything just deleted.
 */
const CLOUD_DELETED_KEY = "chartedlife.cloudDeletedFor";

export function cloudDeletedFor(): string | null {
  try { return localStorage.getItem(CLOUD_DELETED_KEY); } catch { return null; }
}

export function markCloudDeletedFor(userId: string): void {
  try { localStorage.setItem(CLOUD_DELETED_KEY, userId); } catch { /* storage unavailable */ }
}

export function clearCloudDeletedFor(userId: string): void {
  try {
    if (localStorage.getItem(CLOUD_DELETED_KEY) === userId) {
      localStorage.removeItem(CLOUD_DELETED_KEY);
    }
  } catch { /* storage unavailable */ }
}

export function applyDrawings(drawings: Record<string, unknown>): boolean {
  try {
    for (const [k, v] of Object.entries(drawings)) {
      if (k.startsWith("chartedlife.drawings.")) localStorage.setItem(k, JSON.stringify(v));
    }
    return true;
  } catch {
    window.dispatchEvent(new CustomEvent("chartedlife:storage-error"));
    return false;
  }
}

export async function deleteCloudState(userId: string): Promise<void> {
  const { error } = await supabase.from("user_state").delete().eq("user_id", userId);
  if (error) throw new Error(error.message);
}
