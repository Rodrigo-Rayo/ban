import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Placeholder for the home while the first navigation is still pending (session restore + profile check).
 * Same frame as the real home top (header, quick-access tiles, "Se busca" rows) so nothing jumps when it
 * arrives. Kept tiny and dependency-free: it lives in the eagerly loaded shell.
 */
@Component({
  selector: 'app-home-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-dark-900 pt-16" role="status" aria-busy="true">
      <span class="sr-only">Cargando la portada…</span>
      <div class="motion-safe:animate-pulse" aria-hidden="true">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pt-4 lg:pt-8">
          <div class="mb-4 lg:mb-2 lg:flex lg:items-end lg:justify-between lg:gap-10">
            <div class="min-w-0 flex-1">
              <span class="block h-4 w-28 mb-1 bg-dark-700/70"></span>
              <span class="block mt-2 h-[4.5rem] sm:h-[3.75rem] lg:h-[4.5rem] w-11/12 sm:w-4/5 lg:w-full max-w-3xl bg-dark-700/70"></span>
            </div>
            <span class="block mt-3 lg:mt-0 lg:w-[22rem] lg:shrink-0 min-h-[48px] bg-white border-2 border-ink/20"></span>
          </div>
          <div class="grid grid-cols-4 gap-2 sm:gap-3 lg:hidden">
            @for (i of tiles; track i) {
              <span class="block aspect-[6/5] sm:aspect-auto sm:min-h-[6.5rem] border-2 border-ink/20 bg-dark-700/40"></span>
            }
          </div>
        </div>
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pt-5 lg:pt-10 pb-10 grid gap-9 lg:gap-12 lg:grid-cols-[1.45fr_1fr] items-start">
          <div class="min-w-0">
            <span class="block h-9 lg:h-10 w-40 bg-dark-700/70"></span>
            <span class="block h-3 w-28 mt-2 mb-1 bg-dark-700/70"></span>
            @for (i of rows; track i) {
              <div class="flex items-center gap-3 py-3 border-b border-ink/15 min-h-[64px]">
                <span class="w-[52px] h-[52px] shrink-0 bg-dark-700/70"></span>
                <span class="flex-1 min-w-0">
                  <span class="block h-5 bg-dark-700/70 w-3/5"></span>
                  <span class="flex items-center gap-2 mt-2"><span class="h-5 w-24 bg-dark-700/70"></span><span class="h-3 w-32 bg-dark-700/70"></span></span>
                </span>
              </div>
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class HomeSkeletonComponent {
  readonly tiles = [1, 2, 3, 4];
  readonly rows = [1, 2, 3];
}
