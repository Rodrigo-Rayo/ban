import { hasAuthHash, hasStoredSession } from './stored-session';

describe('hasStoredSession', () => {
  const url = 'https://abcdef.supabase.co';
  const key = 'sb-abcdef-auth-token';
  afterEach(() => localStorage.removeItem(key));

  it('is true when supabase-js kept a session with a refresh token', () => {
    localStorage.setItem(key, JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_at: 1 }));
    expect(hasStoredSession(url)).toBeTrue();
  });

  it('is false with nothing stored, without a refresh token, or with junk', () => {
    expect(hasStoredSession(url)).toBeFalse();
    localStorage.setItem(key, JSON.stringify({ access_token: 'a' }));
    expect(hasStoredSession(url)).toBeFalse();
    localStorage.setItem(key, 'not json');
    expect(hasStoredSession(url)).toBeFalse();
    localStorage.setItem(key, 'null');
    expect(hasStoredSession(url)).toBeFalse();
  });

  it('never throws when storage is blocked', () => {
    spyOn(localStorage, 'getItem').and.throwError('blocked');
    expect(hasStoredSession(url)).toBeFalse();
  });
});

describe('hasAuthHash', () => {
  it('spots tokens and errors that supabase-js reads from the URL', () => {
    expect(hasAuthHash('#access_token=x&refresh_token=y')).toBeTrue();
    expect(hasAuthHash('#error=access_denied&error_description=expired')).toBeTrue();
    expect(hasAuthHash('#main-content')).toBeFalse();
    expect(hasAuthHash('')).toBeFalse();
  });
});
