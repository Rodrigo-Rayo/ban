import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { Event, NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router } from '@angular/router';
import { hasAuthHash, hasStoredSession } from './stored-session';

/**
 * Whether the first page of this load is (or will be redirected to) the home: "/home" itself, or "/"
 * for a browser with a stored session, which skipLandingOnce sends to /home.
 */
export function leadsToHome(url: string, storedSession = hasStoredSession(), authHash = hasAuthHash()): boolean {
  const path = url.split(/[?#]/)[0];
  return path === '/home' || (path === '/' && storedSession && !authHash);
}

/**
 * True while the very first navigation of the page load is heading to the home and nothing has been
 * rendered yet. authGuard awaits the session and, once per session, a profile lookup; meanwhile the
 * outlet is empty, so the shell shows the home skeleton instead of a blank page. Later navigations keep
 * the current page on screen as usual. A guard redirect (to /auth/login, /onboarding) starts a new
 * navigation that is not to the home, which hides the skeleton.
 */
export function homeSkeletonWhilePending(router = inject(Router)): Signal<boolean> {
  const pending = signal(false);
  let rendered = false;
  const sub = router.events.subscribe((e: Event) => {
    if (rendered) return;
    if (e instanceof NavigationStart) pending.set(leadsToHome(e.url));
    else if (e instanceof NavigationEnd) { rendered = true; pending.set(false); }
    else if (e instanceof NavigationCancel || e instanceof NavigationError) pending.set(false);
  });
  inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  return pending.asReadonly();
}
