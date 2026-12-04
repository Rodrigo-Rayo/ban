import { Component, Injector, Signal, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { homeSkeletonWhilePending, leadsToHome } from './boot-skeleton';

@Component({ template: 'page' })
class PageComponent {}

describe('leadsToHome', () => {
  it('is true for /home, with or without query or hash', () => {
    expect(leadsToHome('/home', false, false)).toBeTrue();
    expect(leadsToHome('/home?x=1', false, false)).toBeTrue();
    expect(leadsToHome('/home#top', false, false)).toBeTrue();
  });

  it('is true for "/" only with a stored session and no auth hash', () => {
    expect(leadsToHome('/', true, false)).toBeTrue();
    expect(leadsToHome('/', false, false)).toBeFalse();
    expect(leadsToHome('/', true, true)).toBeFalse();
  });

  it('is false for other pages', () => {
    expect(leadsToHome('/search', true, false)).toBeFalse();
    expect(leadsToHome('/homes', true, false)).toBeFalse();
    expect(leadsToHome('/auth/login', true, false)).toBeFalse();
  });
});

describe('homeSkeletonWhilePending', () => {
  let releaseGuard: (v: boolean | string) => void;
  let router: Router;
  let pending: Signal<boolean>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([
        {
          path: 'home', component: PageComponent,
          canActivate: [() => new Promise<boolean | ReturnType<Router['parseUrl']>>(res => {
            releaseGuard = v => res(typeof v === 'string' ? TestBed.inject(Router).parseUrl(v) : v);
          })],
        },
        { path: 'auth/login', component: PageComponent },
        { path: 'search', component: PageComponent },
      ])],
    });
    router = TestBed.inject(Router);
    pending = runInInjectionContext(TestBed.inject(Injector), () => homeSkeletonWhilePending());
  });

  const flush = () => new Promise(r => setTimeout(r));

  it('is true while the first navigation to /home waits on its guard, false once it lands', async () => {
    const nav = router.navigateByUrl('/home');
    await flush();
    expect(pending()).toBeTrue();
    releaseGuard(true);
    await nav;
    expect(pending()).toBeFalse();
  });

  it('turns off when the guard redirects to login', async () => {
    const nav = router.navigateByUrl('/home');
    await flush();
    expect(pending()).toBeTrue();
    releaseGuard('/auth/login');
    await nav;
    await flush();
    expect(router.url).toBe('/auth/login');
    expect(pending()).toBeFalse();
  });

  it('stays off for a first navigation elsewhere', async () => {
    await router.navigateByUrl('/search');
    expect(pending()).toBeFalse();
  });

  it('stays off for later navigations to /home: the current page remains on screen', async () => {
    await router.navigateByUrl('/search');
    const nav = router.navigateByUrl('/home');
    await flush();
    expect(pending()).toBeFalse();
    releaseGuard(true);
    await nav;
    expect(pending()).toBeFalse();
  });
});
