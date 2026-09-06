import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

console.log('SUPABASEADMIN DEBUG — url present:', !!supabaseUrl, '| key present:', !!supabaseServiceRoleKey);

export const supabaseAdmin: SupabaseClient | null =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient(supabaseUrl, supabaseServiceRoleKey, { auth: { persistSession: false } })
    : null;

export async function getMerchantIdFromRequest(authHeader?: string): Promise<string | null> {
  if (!authHeader?.startsWith('Bearer ')) {
    console.log('GETMERCHANTID DEBUG — no Bearer prefix on header');
    return null;
  }
  if (!supabaseAdmin) {
    console.log('GETMERCHANTID DEBUG — supabaseAdmin is null, env vars missing');
    return null;
  }
  const token = authHeader.slice(7);
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error) {
    console.log('GETMERCHANTID DEBUG — getUser error:', error.message);
  }
  if (error || !data.user) return null;
  return data.user.id;
}