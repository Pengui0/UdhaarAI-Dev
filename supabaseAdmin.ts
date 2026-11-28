import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { appLogger } from './server/security/middleware';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

appLogger.debug(
  { urlPresent: Boolean(supabaseUrl), keyPresent: Boolean(supabaseServiceRoleKey) },
  'Supabase admin initialization state'
);

export const supabaseAdmin: SupabaseClient | null =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient(supabaseUrl, supabaseServiceRoleKey, { auth: { persistSession: false } })
    : null;

export async function getMerchantIdFromRequest(authHeader?: string): Promise<string | null> {
  if (!authHeader?.startsWith('Bearer ')) {
    appLogger.debug('Auth lookup skipped: missing Bearer prefix');
    return null;
  }
  if (!supabaseAdmin) {
    appLogger.debug('Auth lookup skipped: supabaseAdmin unconfigured');
    return null;
  }
  const token = authHeader.slice(7);
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error) {
    appLogger.debug({ errMsg: error.message }, 'Supabase auth getUser returned error');
  }
  if (error || !data.user) return null;
  return data.user.id;
}