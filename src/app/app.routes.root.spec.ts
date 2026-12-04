import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { resetLandingSkip, skipLandingOnce } from './app.routes';
import { environment } from '../environments/environment';

describe('root route', () => {
  const key = `sb-${new URL(environment.supabaseUrl).hostname.split('.')[0]}-auth-token`;
  const canMatch = () => skipLandingOnce();
  beforeEach(() => resetLandingSkip());
  afterEach(() => localStorage.removeItem(key));

  it('sends a browser with a kept session straight to /home', () => {
    localStorage.setItem(key, JSON.stringify({ refresh_token: 'r' }));
    const result = TestBed.runInInjectionContext(canMatch);
    expect(result instanceof UrlTree).toBeTrue();
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/home');
  });

  it('shows the landing to everyone else (and to crawlers, which keep no session)', () => {
    expect(TestBed.runInInjectionContext(canMatch)).toBeTrue();
  });

  it('redirects only once per page load, so a dead session cannot loop between / and /home', () => {
    localStorage.setItem(key, JSON.stringify({ refresh_token: 'r' }));
    expect(TestBed.runInInjectionContext(canMatch) instanceof UrlTree).toBeTrue();
    expect(TestBed.runInInjectionContext(canMatch)).toBeTrue();
  });
});
