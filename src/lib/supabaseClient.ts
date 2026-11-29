import type { SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let cachedClient: SupabaseClient | null = null;
let pendingClientPromise: Promise<SupabaseClient | null> | null = null;

/**
 * Lazily loads @supabase/supabase-js only when Supabase env vars are configured
 * so default demo / Simple mode does not pay the client SDK bundle cost.
 */
export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured) return null;
  if (cachedClient) return cachedClient;
  if (!pendingClientPromise) {
    pendingClientPromise = import('@supabase/supabase-js').then(({ createClient }) => {
      cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
      return cachedClient;
    });
  }
  return pendingClientPromise;
}
