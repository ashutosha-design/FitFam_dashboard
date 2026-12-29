import type { SupabaseClient } from '@supabase/supabase-js';
import { createCloudStore } from './cloud';
import type { Role, Store } from './types';

export interface PortalConfig {
  supabaseUrl: string;
  supabaseKey: string;
  /** Shows an email and password form under the Google button. */
  passwordSignIn: boolean;
}
declare global {
  interface Window {
    /** Filled in by public/config.js. */
    CONFIG?: Partial<PortalConfig>;
  }
}
export const config = (): Partial<PortalConfig> => window.CONFIG ?? {};

/** What stands between the visitor and their data. */
export type Gate = 'setup' | 'secret' | 'nodb' | 'offline' | 'denied' | 'signin';
export type Session =
  { gate: Gate; email?: string; error?: string | null } | { gate: null; email: string; role: Role; store: Store };

function keyPayload(key: string): string {
  try {
    return atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    return '';
  }
}

let sb: SupabaseClient | undefined;
const client = () => {
  if (!sb) throw new Error('Not connected');
  return sb;
};

export async function openSession(): Promise<Session> {
  const { supabaseUrl: url = '', supabaseKey: key = '' } = config();
  if (!/^https?:\/\//.test(url) || !key || /YOUR-/.test(url + key)) return { gate: 'setup' };
  // Never run with a key that skips the access rules.
  if (key.startsWith('sb_secret_') || keyPayload(key).includes('"service_role"')) return { gate: 'secret' };

  const failed = new URLSearchParams(location.search).get('error_description');
  if (!sb) {
    const { createClient } = await import('@supabase/supabase-js');
    sb ??= createClient(url, key, { auth: { flowType: 'pkce' } });
  }
  const { data, error } = await sb.auth.getSession();
  if (failed) history.replaceState(null, '', location.pathname);
  if (error?.name === 'AuthRetryableFetchError') return { gate: 'offline' };
  const user = data.session?.user;
  if (!user) return { gate: 'signin', error: failed };

  const access = await sb.rpc('my_access').abortSignal(AbortSignal.timeout(20000));
  if (access.error) {
    console.error(access.error);
    if (/PGRST202|42883/.test(access.error.code)) return { gate: 'nodb' };
    return { gate: access.status === 401 ? 'signin' : 'offline' };
  }
  const email = user.email ?? '';
  if (!access.data) return { gate: 'denied', email };
  sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') location.reload();
  });
  return { gate: null, email, role: access.data.role as Role, store: createCloudStore(sb, user.id) };
}

export async function signInWithGoogle() {
  const { error } = await client().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
}
export async function signInWithPassword(email: string, password: string) {
  const { error } = await client().auth.signInWithPassword({ email, password });
  if (error) throw error;
}
export async function signOut() {
  await client().auth.signOut({ scope: 'local' });
  location.reload();
}
