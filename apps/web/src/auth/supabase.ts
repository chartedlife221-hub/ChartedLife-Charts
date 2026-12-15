import { createClient, type Session, type User } from "@supabase/supabase-js";

// Public by design: publishable key + RLS protect data. Never put
// service-role/secret keys in this repo or browser bundle.
export const SUPABASE_URL = "https://dgodwkzjotvbkpfyohyv.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_nZ2OlJIS_EKp214E0sJ8Rg_66y_Dx44";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export type { Session, User };

export async function signInWithGoogle(): Promise<string | null> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin + window.location.pathname },
  });
  return error ? error.message : null;
}

export async function signInWithEmail(email: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin + window.location.pathname },
  });
  return error ? error.message : null;
}

export async function signOutCloud(): Promise<void> {
  await supabase.auth.signOut();
}
