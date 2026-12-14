import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { SearchComponent } from './search.component';
import { SupabaseService } from '../../core/services/supabase.service';
import { SeoService } from '../../core/services/seo.service';
import { MediaFeaturesService } from '../../core/services/media-features.service';
import { AuthService } from '../../core/services/auth.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function builder(rows: unknown[] = []): any {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const b: any = { then: (res: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(res) };
  ['select', 'eq', 'in', 'like', 'ilike', 'filter', 'gte', 'order', 'range'].forEach(m => { b[m] = jasmine.createSpy(m).and.returnValue(b); });
  return b;
}

describe('SearchComponent', () => {
  let params: BehaviorSubject<Record<string, string>>;
  let from: jasmine.Spy;
  let navigate: jasmine.Spy;
  let gigsColumn: boolean;
  let last: ReturnType<typeof builder>;
  const loggedIn = signal(false);

  async function create(query: Record<string, string>) {
    params = new BehaviorSubject(query);
    last = builder();
    from = jasmine.createSpy('from').and.callFake(() => (last = builder()));
    navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    TestBed.configureTestingModule({
      providers: [
        SearchComponent,
        { provide: ActivatedRoute, useValue: { queryParams: params } },
        { provide: Router, useValue: { navigate } },
        { provide: SupabaseService, useValue: { auth: { getUser: () => Promise.resolve({ data: { user: null } }) }, client: { from } } },
        { provide: SeoService, useValue: { set: () => {} } },
        { provide: AuthService, useValue: { isLoggedIn: loggedIn } },
        { provide: MediaFeaturesService, useValue: { has: () => Promise.resolve(gigsColumn), state: () => signal(gigsColumn).asReadonly() } },
      ],
    });
    TestBed.overrideComponent(SearchComponent, { set: { imports: [], template: '<div></div>' } });
    const c = TestBed.createComponent(SearchComponent).componentInstance;
    await c.ngOnInit();
    await new Promise(r => setTimeout(r));
    return c;
  }

  beforeEach(() => { gigsColumn = true; loggedIn.set(false); });

  it('shows visitors one sign-up nudge, after the 6th result, only in lists longer than 6', async () => {
    const c = await create({ tab: 'musicians' });
    expect([0, 4, 5, 6, 29].filter(i => c.nudgeAfter(i, 30))).toEqual([5]);
    expect(c.nudgeAfter(5, 6)).toBeFalse();
  });

  it('never shows the sign-up nudge to a signed-in user', async () => {
    const c = await create({ tab: 'musicians' });
    loggedIn.set(true);
    expect(c.nudgeAfter(5, 30)).toBeFalse();
  });

  it('an empty province suggests the provinces next to it that have musicians', async () => {
    const c = await create({ tab: 'musicians', city: 'Sevilla' });
    // First query (Sevilla) came back empty; the next one asks the neighbours.
    expect(from.calls.count()).toBe(2);
    expect(last.in).toHaveBeenCalledWith('city', jasmine.arrayContaining(['Cádiz', 'Málaga']));
    from.and.returnValues(builder(), builder([{ city: 'Málaga' }, { city: 'Málaga' }, { city: 'Cádiz' }]));
    await c.loadData();
    await new Promise(r => setTimeout(r));
    expect(c.nearby()).toEqual([{ city: 'Málaga', n: 2 }, { city: 'Cádiz', n: 1 }]);
  });

  it('asks nothing extra when the list has results or a search text', async () => {
    const c = await create({ tab: 'musicians', city: 'Madrid', q: 'ana' });
    expect(from.calls.count()).toBe(1);
    expect(c.nearby()).toEqual([]);
  });

  it('?tab=bands&bolos=1 asks only for bands open to gigs', async () => {
    const c = await create({ tab: 'bands', bolos: '1' });
    expect(c.gigsOnly()).toBeTrue();
    expect(from).toHaveBeenCalledWith('bands');
    expect(last.select.calls.mostRecent().args[0]).toContain('open_to_gigs');
    expect(last.eq).toHaveBeenCalledWith('open_to_gigs', true);
    expect(c.activeFilterCount()).toBe(1);
  });

  it('never names open_to_gigs while the column does not exist', async () => {
    gigsColumn = false;
    const c = await create({ tab: 'bands', bolos: '1' });
    expect(last.select.calls.mostRecent().args[0]).not.toContain('open_to_gigs');
    expect(last.eq).not.toHaveBeenCalledWith('open_to_gigs', true);
    expect(c.canFilterGigs()).toBeFalse();
    expect(c.activeFilterCount()).toBe(0);
    expect(c.emptyMode()).toBe('none');
  });

  it('the gigs filter only lives on the bands tab and goes into the URL', async () => {
    const c = await create({ tab: 'musicians', bolos: '1' });
    expect(c.gigsOnly()).toBeFalse();

    c.activeTab.set('bands');
    c.gigsOnly.set(true);
    c.filterChanged();
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({ tab: 'bands', bolos: '1' });

    await c.setTab('musicians');
    expect(c.gigsOnly()).toBeFalse();
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({ tab: 'musicians' });
  });

  it('clearFilters also clears the gigs filter', async () => {
    const c = await create({ tab: 'bands', bolos: '1' });
    c.clearFilters();
    expect(c.gigsOnly()).toBeFalse();
  });

  it('initials use the first and last word', async () => {
    const c = await create({});
    expect(c.initials('Sofía López')).toBe('SL');
    expect(c.initials('Los Lunes Grises')).toBe('LG');
    expect(c.initials('')).toBe('?');
  });
});

describe('SearchComponent on a slow first load', () => {
  let params: BehaviorSubject<Record<string, string>>;
  let navigate: jasmine.Spy;
  let resolveUser: (v: { data: { user: { id: string } | null } }) => void;
  const loggedIn = signal(false);

  function create(query: Record<string, string>) {
    params = new BehaviorSubject(query);
    // A navigation that is still in flight: the URL (and queryParams) has not changed yet.
    navigate = jasmine.createSpy('navigate').and.returnValue(new Promise(() => {}));
    const pendingUser = new Promise<{ data: { user: { id: string } | null } }>(r => (resolveUser = r));
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { queryParams: params } },
        { provide: Router, useValue: { navigate } },
        { provide: SupabaseService, useValue: { auth: { getUser: () => pendingUser }, client: { from: () => builder() } } },
        { provide: SeoService, useValue: { set: () => {} } },
        { provide: AuthService, useValue: { isLoggedIn: loggedIn } },
        { provide: MediaFeaturesService, useValue: { has: () => Promise.resolve(true), state: () => signal(true).asReadonly() } },
      ],
    });
    TestBed.overrideComponent(SearchComponent, { set: { imports: [], template: '<div></div>' } });
    const c = TestBed.createComponent(SearchComponent).componentInstance;
    c.ngOnInit();
    return c;
  }

  it('applies the URL filters before the auth check answers', () => {
    const c = create({ tab: 'bands', city: 'Sevilla' });
    expect(c.activeTab()).toBe('bands');
    expect(c.selectedCity()).toBe('Sevilla');
  });

  it('shows the loading state from the first frame, not "0 resultados"', () => {
    const c = create({});
    expect(c.loading()).toBeTrue();
  });

  it('keeps a place picked while the auth check is still pending', async () => {
    const c = create({});
    // The person types "barce" and picks Barcelona before getUser() resolves.
    c.selectedCity.set('Barcelona');
    c.filterChanged();
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: jasmine.objectContaining({ city: 'Barcelona' }) }));
    resolveUser({ data: { user: null } });
    await new Promise(r => setTimeout(r));
    expect(c.selectedCity()).toBe('Barcelona');
    expect(c.isLoggedIn()).toBeFalse();
  });

  it('still learns that the visitor is signed in', async () => {
    const c = create({});
    resolveUser({ data: { user: { id: 'u1' } } });
    await new Promise(r => setTimeout(r));
    expect(c.isLoggedIn()).toBeTrue();
  });
});
