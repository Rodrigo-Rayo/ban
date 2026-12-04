import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { routes } from './app.routes';
import { environment } from '../environments/environment';

describe('root route', () => {
  const key = `sb-${new URL(environment.supabaseUrl).hostname.split('.')[0]}-auth-token`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const canMatch = () => (routes.find(r => r.path === '')!.canMatch![0] as any)();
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
});
