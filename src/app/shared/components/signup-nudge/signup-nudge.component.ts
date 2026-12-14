import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** The nudge goes after this many items, and only when more follow. */
export const SIGNUP_NUDGE_AFTER = 6;

/** True for the one list position the nudge follows: visitors only, lists longer than SIGNUP_NUDGE_AFTER. */
export function signupNudgeAt(index: number, total: number, isLoggedIn: boolean): boolean {
  return !isLoggedIn && total > SIGNUP_NUDGE_AFTER && index === SIGNUP_NUDGE_AFTER - 1;
}

/** Inline call to action for visitors, placed inside a list of profiles or ads. Spans the full grid row. */
@Component({
  selector: 'app-signup-nudge',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block col-span-full' },
  template: `
    <aside class="card-flat shadow-card px-4 py-5 sm:px-6 sm:py-6 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6"
      aria-label="Crea tu perfil gratis">
      <div class="flex-1 min-w-0">
        <span class="tag-accent">Gratis</span>
        <p class="font-display uppercase text-2xl sm:text-3xl leading-none text-ink mt-2.5">{{ headline() }}</p>
      </div>
      <div class="flex items-center gap-4 flex-shrink-0">
        <a routerLink="/auth/register" class="btn-primary min-h-[44px] px-5">Únete gratis</a>
        <a routerLink="/auth/login" class="inline-flex items-center min-h-[44px] font-mono text-xs font-bold uppercase tracking-wide text-ink underline underline-offset-4 hover:text-primary-600">Entrar</a>
      </div>
    </aside>
  `,
})
export class SignupNudgeComponent {
  readonly headline = input.required<string>();
}
