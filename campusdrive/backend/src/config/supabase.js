import { createClient } from '@supabase/supabase-js';
import { getEnvConfig } from './env.js';

let supabaseInstance = null;

/**
 * Returns a stateless Supabase admin client configured with the Service Role key.
 * Only the Express backend communicates with Supabase PostgreSQL & Storage.
 */
export function getSupabaseClient() {
  if (supabaseInstance) {
    return supabaseInstance;
  }

  const { supabaseUrl, supabaseServiceRoleKey } = getEnvConfig();

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error(
      'Supabase client cannot be initialized: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.'
    );
  }

  supabaseInstance = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return supabaseInstance;
}
