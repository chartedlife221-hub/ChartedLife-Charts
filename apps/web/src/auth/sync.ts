import { supabase } from "./supabase.js";

export interface CloudState {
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

export async function pushCloudState(userId: string, state: CloudState): Promise<void> {
  const { error } = await supabase.from("user_state").upsert(
    { user_id: userId, state, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(error.message);
}

export function collectDrawings(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith("chartedlife.drawings.")) {
        const raw = localStorage.getItem(k);
        if (raw) out[k] = JSON.parse(raw) as unknown;
      }
    }
  } catch { /* storage unavailable */ }
  return out;
}

export function applyDrawings(drawings: Record<string, unknown>): void {
  try {
    for (const [k, v] of Object.entries(drawings)) {
      if (k.startsWith("chartedlife.drawings.")) localStorage.setItem(k, JSON.stringify(v));
    }
  } catch { /* storage unavailable */ }
}

export async function deleteCloudState(userId: string): Promise<void> {
  const { error } = await supabase.from("user_state").delete().eq("user_id", userId);
  if (error) throw new Error(error.message);
}
