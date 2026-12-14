import { AgendaBoardComponent } from './agenda/agenda-board.component';
import { Component, signal, computed, inject, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { SupabaseService } from '../../core/services/supabase.service';
import { SeoService } from '../../core/services/seo.service';
import { ALL_PLACES, ANY_PLACE, defaultPlace, isSpanishProvince, placeLabel, whereCity } from '../../core/utils/place';
import { NEARBY_ROWS, NearbyCount, countNearby, nearbyProvinces } from '../../core/constants/nearby-provinces';
import { PlaceFilterComponent } from '../../shared/components/place-filter/place-filter.component';
import { GENRES, INSTRUMENTS } from '../../core/constants/music.constants';
import { genrePattern } from '../../core/utils/genre-match';
import { avatarColor, imageSrc } from '../../core/utils/display.utils';
import { environment } from '../../../environments/environment';
import { localToday } from '../../core/utils/date';
import { parseList } from '../../core/utils/list';
import { ListPipe } from '../../shared/pipes/list.pipe';
import { MediaFeaturesService } from '../../core/services/media-features.service';
import { AuthService } from '../../core/services/auth.service';
import { SignupNudgeComponent, signupNudgeAt } from '../../shared/components/signup-nudge/signup-nudge.component';

type SearchType = 'musicians' | 'bands' | 'venues' | 'events' | 'teachers' | 'rehearsal';

interface MusicianResult { id: string; name: string; city: string; avatar_url: string | null; instrument: string; genre: string; availability_days?: string | null; created_at: string; user_id: string; }
interface BandResult { id: string; name: string; city: string; avatar_url: string | null; genre: string; looking_for?: string | null; open_to_gigs?: boolean | null; created_at: string; user_id: string; }
interface VenueResult { id: string; name: string; city: string; avatar_url: string | null; capacity: number | null; genres: string | null; created_at: string; user_id: string; }
interface EventResult { id: string; title: string; venue: string; city: string; date: string; time: string | null; genre: string; description: string | null; price?: string | null; image_url?: string | null; ticket_url?: string | null; created_at: string; user_id: string; }
interface TeacherResult { id: string; name: string; city: string; avatar_url: string | null; instrument: string; hourly_rate: number | null; modality?: string | null; created_at: string; user_id: string; }
interface RehearsalResult { id: string; name: string; city: string; avatar_url: string | null; capacity: number | null; hourly_rate: number | null; rooms_count?: number | null; created_at: string; user_id: string; }

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'app-search',
    imports: [FormsModule, RouterLink, CommonModule, ListPipe, AgendaBoardComponent, PlaceFilterComponent, SignupNudgeComponent],
    templateUrl: './search.component.html'
})
export class SearchComponent implements OnInit, OnDestroy {
  readonly imageSrc = imageSrc;
  readonly avatarColor = avatarColor;

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private supabase = inject(SupabaseService);
  private seo = inject(SeoService);
  private features = inject(MediaFeaturesService);
  private auth = inject(AuthService);

  /** Visitors get one "crea tu perfil" block after the 6th result of a longer list. */
  nudgeAfter(index: number, total: number): boolean {
    return signupNudgeAt(index, total, this.auth.isLoggedIn());
  }

  activeTab = signal<SearchType>('musicians');
  searchQuery = signal('');
  selectedGenre = signal('');
  selectedCity = signal(defaultPlace());
  selectedInstrument = signal('');
  /** Bands tab: only bands marked "Disponibles para bolos" (URL ?bolos=1). */
  gigsOnly = signal(false);
  /** The filter only exists once bands.open_to_gigs does. */
  readonly canFilterGigs = this.features.state('bandAvailability');
  /** Applied only when the column exists: a stale ?bolos=1 must not claim to filter. */
  readonly gigsFilterOn = computed(() => this.gigsOnly() && this.canFilterGigs());

  /** True from the first frame: the first load starts with the query-param subscription, never "0 resultados" first. */
  loading = signal(true);
  loadingMore = signal(false);
  hasMore = signal(false);
  searchError = signal(false);
  isLoggedIn = signal(false);
  private offset = 0;
  private readonly LIMIT = 30;
  private paramsSub?: Subscription;
  private fetchSeq = 0;
  private searchDebounceTimer: ReturnType<typeof setTimeout> | undefined;

  musicians      = signal<MusicianResult[]>([]);
  events         = signal<EventResult[]>([]);
  bands          = signal<BandResult[]>([]);
  venues         = signal<VenueResult[]>([]);
  teachers       = signal<TeacherResult[]>([]);
  rehearsals     = signal<RehearsalResult[]>([]);
  /** Clases tab: musicians who ticked "También doy clases" (first 30, same filters). */
  lessonMusicians = signal<MusicianResult[]>([]);
  /** Neighbouring provinces with results, shown when the chosen province has none. */
  nearby = signal<readonly NearbyCount[]>([]);


  genres = GENRES;
  readonly placeLabel = placeLabel;
  instruments = INSTRUMENTS;

  tabs: { id: SearchType; label: string; icon: string }[] = [
    { id: 'musicians', label: 'Músicos',  icon: 'music'      },
    { id: 'bands',     label: 'Bandas',   icon: 'mic'        },
    { id: 'rehearsal', label: 'Locales',  icon: 'headphones' },
    { id: 'teachers',  label: 'Clases',   icon: 'book-open'  },
    { id: 'events',    label: 'Agenda',   icon: 'calendar'   },
    { id: 'venues',    label: 'Salas',    icon: 'building'   },
  ];

  /** Mobile: secondary filters (city, instrument, genre) collapse behind a toggle. */
  filtersOpen = signal(false);

  readonly weekdays = [
    { key: 'lunes', label: 'L', full: 'Lunes' },
    { key: 'martes', label: 'M', full: 'Martes' },
    { key: 'miercoles', label: 'X', full: 'Miércoles' },
    { key: 'jueves', label: 'J', full: 'Jueves' },
    { key: 'viernes', label: 'V', full: 'Viernes' },
    { key: 'sabado', label: 'S', full: 'Sábado' },
    { key: 'domingo', label: 'D', full: 'Domingo' },
  ];

  /** Normalised set of available weekday keys ('Miércoles' -> 'miercoles'). */
  availableDays(value: string | null | undefined): Set<string> {
    return new Set(parseList(value).map(d => d.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
  }

  ngOnInit() {
    void this.features.has('bandAvailability');

    // Not awaited: the URL must drive the filters from the first frame. Subscribing only after the auth
    // check let a place picked on a slow first load be reset by the stale first emission of queryParams.
    this.supabase.auth.getUser()
      .then(({ data: { user } }) => this.isLoggedIn.set(!!user))
      .catch(() => this.isLoggedIn.set(false));

    const tabTitles: Record<SearchType, string> = {
      musicians: 'Músicos en España: encuentra músico para tu banda',
      bands: 'Bandas que buscan músico en España',
      venues: 'Salas de conciertos en España',
      events: 'Agenda de conciertos',
      teachers: 'Clases de música: profesores por provincia',
      rehearsal: 'Locales de ensayo por horas',
    };
    const tabDescriptions: Record<SearchType, string> = {
      musicians: 'Encuentra músicos en tu ciudad por instrumento, estilo y nivel, y escríbeles directamente. Gratis en BandYou.',
      bands: 'Bandas de toda España que buscan miembros, bolos o colaboraciones. Contacta directamente en BandYou.',
      venues: 'Salas de conciertos de España: aforo, estilos que programan y contacto directo para tocar.',
      events: 'Conciertos, jams y open stages cerca de ti. La agenda de la escena musical en BandYou.',
      teachers: 'Profesores de música por instrumento y ciudad, presenciales u online. Pide tu clase en BandYou.',
      rehearsal: 'Locales de ensayo por horas en tu ciudad: precio, capacidad y contacto directo.',
    };

    this.paramsSub = this.route.queryParams.subscribe(params => {
      const rawTab = (params['tab'] as string) || 'musicians';
      // "Se busca" now lives in /feed (posts + band vacancies together).
      if (rawTab === 'vacancies') {
        this.router.navigate(['/feed'], { queryParams: { ver: 'bandas' }, replaceUrl: true });
        return;
      }
      const tab: SearchType = this.tabLabelMap.has(rawTab as SearchType) ? rawTab as SearchType : 'musicians';
      this.activeTab.set(tab);
      this.revealActiveTab();
      this.seo.set({
        title: tabTitles[tab] || 'Buscar',
        description: tabDescriptions[tab],
        url: 'https://www.bandyou.es/search',
      });
      // No city in the URL means the person's default: Spain, or their own country abroad.
      this.selectedCity.set(params['city'] || defaultPlace());
      // The URL is the source of truth: absent params mean "no filter" (previously a
      // filter from an earlier URL kept applying invisibly).
      this.selectedGenre.set(params['genre'] || '');
      this.selectedInstrument.set(params['instrument'] || '');
      this.gigsOnly.set(tab === 'bands' && params['bolos'] === '1');
      // Don't overwrite text the user is still typing (debounced navigation pending).
      if (this.searchDebounceTimer === undefined) this.searchQuery.set(params['q'] || '');

      this.loadData();
    });
  }

  ngOnDestroy() {
    this.paramsSub?.unsubscribe();
    if (this.searchDebounceTimer !== undefined) clearTimeout(this.searchDebounceTimer);
  }

  private readonly tabLabelMap = new Map<SearchType, string>(this.tabs.map(t => [t.id, t.label]));

  /** Mobile tabs scroll horizontally: keep the active one in view. */
  private revealActiveTab() {
    setTimeout(() => {
      const el = document.getElementById('tab-' + this.activeTab());
      const strip = el?.parentElement;
      // Scroll the strip itself: scrollIntoView would move the sequential-focus start point past the skip link.
      if (el && strip) strip.scrollLeft += el.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - el.offsetWidth) / 2;
    }, 0);
  }

  readonly tabLabel = computed(() => this.tabLabelMap.get(this.activeTab()) ?? 'Resultados');
  private static readonly PLACEHOLDERS: Record<string, string> = {
    musicians: 'Buscar músicos…',
    bands: 'Buscar bandas…',
    rehearsal: 'Buscar locales…',
    venues: 'Buscar salas…',
    events: 'Buscar eventos…',
    teachers: 'Buscar clases…',
  };
  readonly searchPlaceholder = computed(() => SearchComponent.PLACEHOLDERS[this.activeTab()] ?? 'Buscar…');

  readonly currentCount = computed(() => {
    const tab = this.activeTab();
    if (tab === 'musicians') return this.musicians().length;
    if (tab === 'bands')     return this.bands().length;
    if (tab === 'venues')    return this.venues().length;
    if (tab === 'events')    return this.events().length;
    if (tab === 'teachers')  return this.teachers().length;
    if (tab === 'rehearsal') return this.rehearsals().length;
    return 0;
  });

  readonly hasInstrumentFilter = computed(() => {
    const tab = this.activeTab();
    return tab === 'musicians' || tab === 'teachers';
  });

  /** Page kicker: what the active category is about. */
  readonly tabKicker = computed(() => ({
    musicians: 'Gente que toca cerca de ti',
    bands: 'Bandas que buscan gente',
    rehearsal: 'Locales de ensayo',
    teachers: 'Clases de música',
    events: 'Conciertos, jams y festivales',
    venues: 'Salas de conciertos',
  } as Record<SearchType, string>)[this.activeTab()]);

  /** " en Madrid" when a place is selected, nothing for all of Spain or every country (used in titles and empty states). */
  readonly cityScope = computed(() => [ALL_PLACES, ANY_PLACE].includes(this.selectedCity()) ? '' : ' en ' + placeLabel(this.selectedCity()));

  /** Where an empty list widens to: all of Spain from a province, every country from anywhere else. */
  readonly widerPlace = computed(() => isSpanishProvince(this.selectedCity())
    ? { value: ALL_PLACES, label: 'Ver toda España' }
    : { value: ANY_PLACE, label: 'Ver todos los países' });
  readonly hasGenreFilter = computed(() => !['rehearsal', 'events', 'teachers'].includes(this.activeTab()));

  /** Whether this tab has filters besides place (instrument, genre, gigs) to fold away on mobile. */
  readonly hasSecondaryFilters = computed(() =>
    this.hasInstrumentFilter() || this.hasGenreFilter() || (this.activeTab() === 'bands' && this.canFilterGigs()));

  /** Number of folded-away filters applied (instrument, genre, gigs); place is always visible. */
  readonly activeFilterCount = computed(() =>
    (this.selectedInstrument() ? 1 : 0) +
    (this.selectedGenre() ? 1 : 0) +
    (this.gigsFilterOn() ? 1 : 0)
  );

  readonly hasActiveFilters = computed(() =>
    !!this.searchQuery() ||
    !!this.selectedGenre() ||
    this.selectedCity() !== defaultPlace() ||
    !!this.selectedInstrument() ||
    this.gigsFilterOn()
  );

  async setTab(tab: SearchType) {
    this.activeTab.set(tab);
    this.revealActiveTab();
    this.selectedGenre.set('');
    const hasInstrumentTab = tab === 'musicians' || tab === 'teachers';
    if (!hasInstrumentTab) this.selectedInstrument.set('');
    if (tab !== 'bands') this.gigsOnly.set(false);
    this.filterChanged();
  }

  onSearchQueryChange(val: string) {
    this.searchQuery.set(val);
    if (this.searchDebounceTimer !== undefined) {
      clearTimeout(this.searchDebounceTimer);
    }
    this.searchDebounceTimer = setTimeout(() => {
      this.searchDebounceTimer = undefined;
      this.filterChanged();
    }, 400);
  }

  filterChanged() {
    const params: Record<string, string> = { tab: this.activeTab() };
    const city = this.selectedCity();
    if (city && city !== defaultPlace()) params['city'] = city;
    const genre = this.selectedGenre();
    if (genre) params['genre'] = genre;
    const q = this.searchQuery();
    if (q) params['q'] = q;
    const inst = this.selectedInstrument();
    if (inst) params['instrument'] = inst;
    if (this.gigsFilterOn() && this.activeTab() === 'bands') params['bolos'] = '1';
    this.router.navigate([], { queryParams: params, replaceUrl: true });
  }

  async loadData() {
    this.offset = 0;
    this.hasMore.set(false);
    this.loading.set(true);
    const seq = ++this.fetchSeq;
    this.searchError.set(false);
    try {
      const [data, lessons] = await Promise.all([
        this.fetchPage(0),
        this.activeTab() === 'teachers' ? this.fetchLessonMusicians() : Promise.resolve([]),
      ]);
      if (seq !== this.fetchSeq) return;
      this.setResults(data);
      this.lessonMusicians.set(lessons);
      this.nearby.set([]);
      if (!data.length && !lessons.length) void this.loadNearby(seq);
      this.hasMore.set(data.length === this.LIMIT);
    } catch (err) {
      if (!environment.production) console.error('[Search] fetchPage error:', err);
      this.searchError.set(true);
    } finally {
      if (seq === this.fetchSeq) this.loading.set(false);
    }
  }

  async loadMore() {
    if (this.loadingMore() || !this.hasMore()) return;
    this.loadingMore.set(true);
    const seq = this.fetchSeq;
    try {
      this.offset += this.LIMIT;
      const data = await this.fetchPage(this.offset);
      // A filter change while loading started a new list: drop this stale page.
      if (seq !== this.fetchSeq) return;
      this.appendResults(data);
      this.hasMore.set(data.length === this.LIMIT);
    } catch {
      this.offset -= this.LIMIT;
    } finally {
      this.loadingMore.set(false);
    }
  }

  private setResults(data: unknown[]) {
    const tab = this.activeTab();
    if (tab === 'musicians') this.musicians.set(data as MusicianResult[]);
    else if (tab === 'events') this.events.set(data as EventResult[]);
    else if (tab === 'bands') this.bands.set(data as BandResult[]);
    else if (tab === 'venues') this.venues.set(data as VenueResult[]);
    else if (tab === 'teachers') this.teachers.set(data as TeacherResult[]);
    else if (tab === 'rehearsal') this.rehearsals.set(data as RehearsalResult[]);
  }

  private appendResults(data: unknown[]) {
    const tab = this.activeTab();
    if (tab === 'musicians') this.musicians.update(r => [...r, ...data as MusicianResult[]]);
    else if (tab === 'events') this.events.update(r => [...r, ...data as EventResult[]]);
    else if (tab === 'bands') this.bands.update(r => [...r, ...data as BandResult[]]);
    else if (tab === 'venues') this.venues.update(r => [...r, ...data as VenueResult[]]);
    else if (tab === 'teachers') this.teachers.update(r => [...r, ...data as TeacherResult[]]);
    else if (tab === 'rehearsal') this.rehearsals.update(r => [...r, ...data as RehearsalResult[]]);
  }

  /** An empty province with no search text: count what the provinces next to it have (one query). */
  private async loadNearby(seq: number) {
    const city = this.selectedCity();
    const near = nearbyProvinces(city);
    if (!near.length || this.searchQuery().trim()) return;
    try {
      const rows = await this.fetchPage(0, near) as { city?: string }[];
      if (seq !== this.fetchSeq) return;
      this.nearby.set(countNearby(rows, near));
    } catch {
      // A hint, not the list: failing quietly leaves the usual empty state.
    }
  }

  /** Musicians who also teach; empty until musicians.gives_lessons exists or on any error. */
  private async fetchLessonMusicians(): Promise<MusicianResult[]> {
    try {
      if (!(await this.features.has('giveLessons'))) return [];
      const city = this.selectedCity();
      const instrument = this.selectedInstrument();
      const query = this.searchQuery().trim();
      let q = this.supabase.client.from('musicians').select(SearchComponent.SEARCH_COLS.musicians).eq('gives_lessons', true);
      q = whereCity(q, city);
      if (instrument) q = q.ilike('instrument', `%${instrument}%`);
      if (query) q = q.ilike('name', `%${query}%`);
      const { data, error } = await q.order('created_at', { ascending: false }).range(0, this.LIMIT - 1);
      return error ? [] : (data ?? []) as MusicianResult[];
    } catch {
      return [];
    }
  }

  private static readonly SEARCH_COLS = {
    musicians:  'id,name,city,avatar_url,instrument,genre,availability_days,created_at,user_id',
    bands:      'id,name,city,avatar_url,genre,looking_for,created_at,user_id',
    venues:     'id,name,city,avatar_url,capacity,genres,created_at,user_id',
    events:     'id,title,venue,city,date,time,genre,description,price,ticket_url,created_at,user_id',
    teachers:   'id,name,city,avatar_url,instrument,hourly_rate,modality,created_at,user_id',
    rehearsal:  'id,name,city,avatar_url,capacity,hourly_rate,created_at,user_id',
  } as const;

  /** One page of the active tab; with `cities`, rows from those places instead (for "Cerca de…"). */
  private async fetchPage(offset: number, cities?: readonly string[]): Promise<unknown[]> {
    const tab = this.activeTab();
    const size = cities ? NEARBY_ROWS : this.LIMIT;
    const city = this.selectedCity();
    const genre = this.selectedGenre();
    const query = this.searchQuery().toLowerCase();

    if (tab === 'musicians') {
      const instrument = this.selectedInstrument();
      let q = this.supabase.client.from('musicians').select(SearchComponent.SEARCH_COLS.musicians);
      q = cities ? q.in('city', cities) : whereCity(q, city);
      if (genre && genre !== 'Todos') q = q.filter('genre', 'imatch', genrePattern(genre));
      if (instrument) q = q.ilike('instrument', `%${instrument}%`);
      if (query) { q = q.ilike('name', `%${query}%`); }
      const { data, error } = await q.order('created_at', { ascending: false }).range(offset, offset + size - 1);
      if (error) throw error;
      return data || [];
    }

    if (tab === 'events') {
      // Poster thumbnails only once events.image_url exists (cached per session).
      const cols: string = (await this.features.has('eventImage'))
        ? `${SearchComponent.SEARCH_COLS.events},image_url` : SearchComponent.SEARCH_COLS.events;
      let q = this.supabase.client.from('events').select(cols).gte('date', localToday());
      q = cities ? q.in('city', cities) : whereCity(q, city);
      if (genre && genre !== 'Todos') q = q.eq('genre', genre);
      if (query) q = q.ilike('title', `%${query}%`);
      const { data, error } = await q.order('date', { ascending: true }).range(offset, offset + size - 1);
      if (error) throw error;
      return data || [];
    }

    if (tab === 'bands') {
      // open_to_gigs is only named once the column exists (cached per session).
      const hasGigs = await this.features.has('bandAvailability');
      let q = this.supabase.client.from('bands').select(hasGigs ? `${SearchComponent.SEARCH_COLS.bands},open_to_gigs` : SearchComponent.SEARCH_COLS.bands);
      if (hasGigs && this.gigsOnly()) q = q.eq('open_to_gigs', true);
      q = cities ? q.in('city', cities) : whereCity(q, city);
      if (genre && genre !== 'Todos') q = q.filter('genre', 'imatch', genrePattern(genre));
      if (query) q = q.ilike('name', `%${query}%`);
      const { data, error } = await q.order('created_at', { ascending: false }).range(offset, offset + size - 1);
      if (error) throw error;
      return data || [];
    }

    if (tab === 'venues') {
      let q = this.supabase.client.from('venues').select(SearchComponent.SEARCH_COLS.venues);
      q = cities ? q.in('city', cities) : whereCity(q, city);
      if (genre && genre !== 'Todos') q = q.filter('genres', 'imatch', genrePattern(genre));
      if (query) q = q.ilike('name', `%${query}%`);
      const { data, error } = await q.order('created_at', { ascending: false }).range(offset, offset + size - 1);
      if (error) throw error;
      return data || [];
    }

    if (tab === 'teachers') {
      const instrument = this.selectedInstrument();
      let q = this.supabase.client.from('teachers').select(SearchComponent.SEARCH_COLS.teachers);
      q = cities ? q.in('city', cities) : whereCity(q, city);
      if (instrument) q = q.ilike('instrument', `%${instrument}%`);
      if (query) { q = q.ilike('name', `%${query}%`); }
      const { data, error } = await q.order('created_at', { ascending: false }).range(offset, offset + size - 1);
      if (error) throw error;
      return data || [];
    }

    if (tab === 'rehearsal') {
      let q = this.supabase.client.from('rehearsal_spaces').select(SearchComponent.SEARCH_COLS.rehearsal);
      q = cities ? q.in('city', cities) : whereCity(q, city);
      if (query) q = q.ilike('name', `%${query}%`);
      const { data, error } = await q.order('created_at', { ascending: false }).range(offset, offset + size - 1);
      if (error) throw error;
      return data || [];
    }

    return [];
  }

  /** Why the list is empty decides the empty-state copy. */
  readonly emptyMode = computed<'query' | 'filters' | 'none'>(() =>
    this.searchQuery().trim() ? 'query'
      : (this.selectedCity() !== defaultPlace() || this.selectedInstrument() || this.selectedGenre() || this.gigsFilterOn()) ? 'filters' : 'none');

  /** Initials from first + last word ("Sofía López" -> "SL"). */
  initials(name: string | null | undefined): string {
    const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    const first = words[0].charAt(0);
    const last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  }

  clearFilters() {
    this.selectedGenre.set('');
    this.selectedCity.set(defaultPlace());
    this.searchQuery.set('');
    this.selectedInstrument.set('');
    this.gigsOnly.set(false);
    this.filterChanged();
  }

  async joinAs(role: string) {
    const { data: { session } } = await this.supabase.auth.getSession();
    if (!session) {
      localStorage.setItem('bandyou_role', role);
      this.router.navigate(['/auth/register']);
      return;
    }
    // User is logged in — send to onboarding (they edit their existing profile or create new)
    this.router.navigate(['/onboarding']);
  }
}
