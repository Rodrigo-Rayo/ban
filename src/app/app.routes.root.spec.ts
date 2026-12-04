import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { resetLandingSkip, routes, skipLandingOnce } from './app.routes';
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

@Component({ template: '' })
class StubComponent {}

describe('root route in the router', () => {
  const key = `sb-${new URL(environment.supabaseUrl).hostname.split('.')[0]}-auth-token`;
  let router: Router;

  beforeEach(() => {
    resetLandingSkip();
    localStorage.setItem(key, JSON.stringify({ refresh_token: 'r' }));
    // The real root entry (path, pathMatch, canMatch) with stub pages instead of lazy chunks.
    const { loadComponent: _lazy, ...root } = routes[0];
    TestBed.configureTestingModule({
      providers: [provideRouter([
        { ...root, component: StubComponent },
        { path: 'home', component: StubComponent },
        { path: 'search', component: StubComponent },
      ])],
    });
    router = TestBed.inject(Router);
  });
  afterEach(() => localStorage.removeItem(key));

  it('a returning user who opens another page first stays on it (no detour to /home)', async () => {
    await router.navigateByUrl('/search?city=Barcelona');
    expect(router.url).toBe('/search?city=Barcelona');
  });

  it('a returning user who opens "/" lands on /home', async () => {
    await router.navigateByUrl('/');
    expect(router.url).toBe('/home');
  });
});
