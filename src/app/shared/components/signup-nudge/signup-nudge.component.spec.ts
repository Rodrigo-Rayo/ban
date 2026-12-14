import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SignupNudgeComponent, signupNudgeAt } from './signup-nudge.component';

describe('signupNudgeAt', () => {
  it('is true only after the 6th item of a longer list, for visitors', () => {
    expect(signupNudgeAt(5, 7, false)).toBeTrue();
    expect(signupNudgeAt(4, 7, false)).toBeFalse();
    expect(signupNudgeAt(6, 7, false)).toBeFalse();
    expect(signupNudgeAt(5, 6, false)).toBeFalse();
    expect(signupNudgeAt(5, 30, true)).toBeFalse();
  });
});

describe('SignupNudgeComponent', () => {
  it('shows the headline, a sign-up button and an "Entrar" link, spanning the whole grid row', () => {
    TestBed.configureTestingModule({ imports: [SignupNudgeComponent], providers: [provideRouter([])] });
    const f = TestBed.createComponent(SignupNudgeComponent);
    f.componentRef.setInput('headline', '¿Te interesa alguien? Crea tu perfil y escríbele');
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.classList).toContain('col-span-full');
    expect(el.textContent).toContain('Gratis');
    expect(el.textContent).toContain('¿Te interesa alguien?');
    const links = Array.from(el.querySelectorAll('a')).map(a => a.getAttribute('href'));
    expect(links).toEqual(['/auth/register', '/auth/login']);
  });
});
