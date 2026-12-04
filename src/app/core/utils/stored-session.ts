import { environment } from '../../../environments/environment';

/**
 * Whether this browser keeps a Supabase session, read synchronously from storage.
 * Lets the root route send a returning user straight to /home instead of flashing the
 * public landing (with its "Entrar" buttons) while supabase-js restores the session.
 * A stale or revoked session still ends on /auth/login through authGuard.
 */
export function hasStoredSession(supabaseUrl = environment.supabaseUrl): boolean {
  try {
    const ref = new URL(supabaseUrl).hostname.split('.')[0];
    const raw = localStorage.getItem(`sb-${ref}-auth-token`);
    if (!raw) return false;
    const stored = JSON.parse(raw) as { refresh_token?: unknown } | null;
    return typeof stored?.refresh_token === 'string' && stored.refresh_token.length > 0;
  } catch {
    return false;
  }
}

/** Auth links can land on "/" with tokens or errors in the hash: supabase-js must read them first. */
export function hasAuthHash(hash = typeof location === 'undefined' ? '' : location.hash): boolean {
  return /(access_token|refresh_token|error_description|type=recovery)=?/.test(hash);
}
