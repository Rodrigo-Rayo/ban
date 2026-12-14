import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { LandingComponent } from './landing.component';
import { SupabaseService } from '../../core/services/supabase.service';
import { VacanciesService } from '../../core/services/vacancies.service';
import { SeoService } from '../../core/services/seo.service';
import { AuthService } from '../../core/services/auth.service';

describe('LandingComponent teasers', () => {
  let resolveVacancies: (v: unknown[]) => void;

  function setup() {
    const musiciansQuery = {
      select: () => musiciansQuery,
      order: () => musiciansQuery,
      limit: () => Promise.resolve({ data: [{ id: 'm1', name: 'Ana', city: 'Madrid', instrument: 'Bajo', avatar_url: null }] }),
    };
    TestBed.configureTestingModule({
      imports: [LandingComponent],
      providers: [
        provideRouter([]),
        { provide: SupabaseService, useValue: { client: { from: () => musiciansQuery } } },
        { provide: VacanciesService, useValue: { listOpen: () => new Promise(r => { resolveVacancies = r; }) } },
        { provide: SeoService, useValue: { set: () => {} } },
        { provide: AuthService, useValue: { isLoggedIn: signal(false) } },
      ],
    });
    return TestBed.createComponent(LandingComponent);
  }

  it('shows 4 skeleton rows per list while loading, reserving the space', () => {
    const fixture = setup();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('[data-teaser-list]').length).toBe(2);
    expect(el.querySelectorAll('[data-teaser-row][aria-hidden="true"]').length).toBe(8);
  });

  it('renders real rows after loading and drops vacancies without a band', async () => {
    const fixture = setup();
    fixture.detectChanges();
    resolveVacancies([
      { id: 'v1', instrument: 'Voz', genre: 'Rock', bands: { id: 'b1', name: 'Los Test', city: 'Madrid', genre: 'Rock' } },
      { id: 'v2', instrument: 'Bajo', genre: null, bands: null },
    ]);
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(fixture.componentInstance.teasersLoaded()).toBeTrue();
    expect(fixture.componentInstance.vacancies().length).toBe(1);
    expect(el.querySelectorAll('[data-teaser-row][aria-hidden="true"]').length).toBe(0);
    expect(el.textContent).toContain('Los Test');
    expect(el.textContent).toContain('Ana');
  });

  it('puts the teasers before «Cómo funciona»', () => {
    const fixture = setup();
    fixture.detectChanges();
    const html: string = fixture.nativeElement.innerHTML;
    expect(html.indexOf('necesitan gente')).toBeLessThan(html.indexOf('Cómo funciona'));
  });
});
