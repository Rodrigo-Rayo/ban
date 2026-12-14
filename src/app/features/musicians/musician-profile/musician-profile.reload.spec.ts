import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { MusicianProfileComponent } from './musician-profile.component';
import { SupabaseService } from '../../../core/services/supabase.service';
import { MessagesService } from '../../../core/services/messages.service';
import { FavoritesService } from '../../../core/services/favorites.service';
import { SeoService } from '../../../core/services/seo.service';
import { ToastService } from '../../../core/services/toast.service';
import { AuthService } from '../../../core/services/auth.service';
import { MediaFeaturesService } from '../../../core/services/media-features.service';

const PEOPLE: Record<string, object> = {
  'm-1': { id: 'm-1', user_id: 'u-1', name: 'Ana', instrument: 'Batería', city: 'Madrid', description: 'Hola' },
  'm-2': { id: 'm-2', user_id: 'u-2', name: 'Luis', instrument: 'Bajo', city: 'Sevilla', description: '' },
};

describe('MusicianProfileComponent (another id on the same route)', () => {
  it('loads the new musician when the :id changes ("Músicos parecidos" link)', async () => {
    const params = new BehaviorSubject<ParamMap>(convertToParamMap({ id: 'm-1' }));
    const route = { snapshot: { paramMap: convertToParamMap({ id: 'm-1' }) }, paramMap: params.asObservable() };
    const builder = (): any => {
      let id = '';
      const b: any = {
        select: () => b, neq: () => b, ilike: () => b, order: () => b, limit: () => b,
        eq: (col: string, v: string) => { if (col === 'id') id = v; return b; },
        maybeSingle: () => Promise.resolve({ data: PEOPLE[id] ?? null, error: null }),
        then: (ok: any, ko: any) => Promise.resolve({ data: [], error: null }).then(ok, ko),
      };
      return b;
    };
    await TestBed.configureTestingModule({
      imports: [MusicianProfileComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        {
          provide: SupabaseService,
          useValue: { auth: { getSession: () => Promise.resolve({ data: { session: null } }) }, client: { from: builder } },
        },
        { provide: MessagesService, useValue: {} },
        { provide: FavoritesService, useValue: { isFavorite: () => Promise.resolve(false) } },
        { provide: SeoService, useValue: jasmine.createSpyObj('SeoService', ['setProfile', 'injectJsonLd', 'setNotFound']) },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['error', 'success']) },
        { provide: AuthService, useValue: { isLoggedIn: () => false } },
        { provide: MediaFeaturesService, useValue: { has: () => Promise.resolve(false), state: () => () => false } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(MusicianProfileComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.musician()?.name).toBe('Ana');

    params.next(convertToParamMap({ id: 'm-2' }));
    await fixture.whenStable();
    await new Promise(r => setTimeout(r));
    fixture.detectChanges();
    expect(fixture.componentInstance.musician()?.name).toBe('Luis');
    expect(fixture.componentInstance.loading()).toBeFalse();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Luis');
  });
});
