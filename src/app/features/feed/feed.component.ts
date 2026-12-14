import { MediaFeaturesService } from '../../core/services/media-features.service';
import { publishErrorMessage } from '../../core/utils/publish-error';
import { Component, signal, inject, OnInit, DestroyRef, computed, ElementRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Location } from '@angular/common';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { User } from '@supabase/supabase-js';
import { SupabaseService } from '../../core/services/supabase.service';
import { VacanciesService, OpenVacancy } from '../../core/services/vacancies.service';
import { AuthService } from '../../core/services/auth.service';
import { SignupNudgeComponent, signupNudgeAt } from '../../shared/components/signup-nudge/signup-nudge.component';
import { ToastService } from '../../core/services/toast.service';
import { SeoService } from '../../core/services/seo.service';
import { Post, PostType } from '../../core/models';
import { ALL_PLACES, ANY_PLACE, defaultPlace, isKnownPlace, isSpanishProvince, placeLabel, whereCity } from '../../core/utils/place';
import { NEARBY_ROWS, NearbyCount, countNearby, nearbyProvinces } from '../../core/constants/nearby-provinces';


/**
 * The city "Se busca" opens on: the profile's city, else the last city the
 * user picked on the home (localStorage). Unknown values fall back to all of Spain.
 */
export function preferredFeedCity(profileCity: string | null | undefined, cachedCity: string | null | undefined): string | null {
  const known = (c: string | null | undefined) => isKnownPlace(c);
  if (known(profileCity)) return profileCity!;
  if (known(cachedCity)) return cachedCity!;
  return null;
}
import { GENRES, INSTRUMENTS } from '../../core/constants/music.constants';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { InstrumentIconComponent } from '../../shared/components/instrument-icon/instrument-icon.component';
import { PostAlertsComponent } from './post-alerts/post-alerts.component';
import { ConfirmService } from '../../core/services/confirm.service';
import { timeAgo } from '../../core/utils/display.utils';
import { addDaysISO, askLabel, askStampClass, gigLabel, GIG_MAX_DAYS_AHEAD, isValidGigDate, POST_TYPE_OPTIONS, SE_BUSCA_MAX_DAYS, SE_BUSCA_PERIODS, sinceISO } from '../../core/utils/se-busca';
import { localToday } from '../../core/utils/date';
import { composeGuidedText, firstKnown, GuidedAnswers, GuidedGroup, GuidedOption, guidedGroups, suggestTitle, toggleAnswer } from '../../core/utils/guided-post';
import { PlacePickerComponent } from '../../shared/components/place-picker/place-picker.component';
import { PlaceFilterComponent } from '../../shared/components/place-filter/place-filter.component';

export type SeBuscaSection = 'todo' | 'bandas' | 'musicos' | 'otros';

/** "Se busca" sections; `types` = post types listed in each (null = all). */
export const SE_BUSCA_SECTIONS: readonly { id: SeBuscaSection; label: string; types: PostType[] | null }[] = [
  { id: 'todo',    label: 'Todo',                   types: null },
  { id: 'bandas',  label: 'Bandas buscan',          types: ['band_seeking_musician'] },
  { id: 'musicos', label: 'Músicos buscan',         types: ['musician_seeking_band'] },
  { id: 'otros',   label: 'Colaboraciones y otros', types: ['collab', 'session_offer', 'looking_for_rehearsal', 'event_announcement', 'gear_sale', 'other'] },
];
const VACANCY_LIMIT = 30;

/** One row of the merged "Se busca" list: a free-text post or a band vacancy. */
export type SeBuscaItem =
  | { kind: 'post'; id: string; created_at: string; post: Post }
  | { kind: 'vacancy'; id: string; created_at: string; vacancy: OpenVacancy };

const norm = (v: string | null | undefined) => (v ?? '').trim().toLowerCase();

/**
 * Posts + vacancies in one list, newest first. A "banda busca músico" post that
 * repeats one of the band's open vacancies (same band, same instrument) is shown
 * once, as the vacancy (it links to the profile where musicians can apply).
 * While more posts can be loaded, vacancies older than the oldest loaded post wait
 * for the next page so the date order stays true.
 */
export function mergeSeBusca(posts: Post[], vacancies: OpenVacancy[], morePosts: boolean): SeBuscaItem[] {
  const covered = new Set(vacancies.flatMap(v => [
    `${v.bands.id}|${norm(v.instrument)}`, `${norm(v.bands.name)}|${norm(v.instrument)}`,
  ]));
  const isDuplicate = (p: Post) => p.type === 'band_seeking_musician' && (
    covered.has(`${p.author_profile_id}|${norm(p.instrument)}`) || covered.has(`${norm(p.author_name)}|${norm(p.instrument)}`));
  const oldestPost = posts.at(-1)?.created_at ?? '';
  const items: SeBuscaItem[] = [
    ...posts.filter(p => !isDuplicate(p)).map(p => ({ kind: 'post' as const, id: p.id, created_at: p.created_at, post: p })),
    ...vacancies
      .filter(v => !morePosts || v.created_at >= oldestPost)
      .map(v => ({ kind: 'vacancy' as const, id: v.id, created_at: v.created_at, vacancy: v })),
  ];
  return items.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

@Component({
    selector: 'app-feed',
    imports: [PlacePickerComponent, PlaceFilterComponent, FormsModule, RouterLink, IconComponent, PostAlertsComponent, InstrumentIconComponent, SignupNudgeComponent],
    templateUrl: './feed.component.html'
})
export class FeedComponent implements OnInit {
  readonly timeAgo = timeAgo;

  private supabase = inject(SupabaseService);
  private vacanciesSvc = inject(VacanciesService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private seo = inject(SeoService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  private router = inject(Router);
  private location = inject(Location);
  private confirm = inject(ConfirmService);
  private features = inject(MediaFeaturesService);
  /** posts.title exists (supabase/2026_10_post_title.sql): new posts must have one. */
  readonly postTitleAvailable = this.features.state('postTitle');
  readonly MAX_TITLE_LENGTH = 60;
  /** posts.gig_date exists (supabase/2026_10_listen_and_gig_date.sql): "Buscamos músico" for one gig. */
  readonly gigDateAvailable = this.features.state('postGigDate');
  get gigMinDate(): string { return localToday(); }
  get gigMaxDate(): string { return addDaysISO(localToday(), GIG_MAX_DAYS_AHEAD); }
  private readonly sectionNav = viewChild<ElementRef<HTMLElement>>('sectionNav');

  /** Visitors get one "crea tu perfil" block after the 6th ad of a longer list. */
  nudgeAfter(index: number, total: number): boolean {
    return signupNudgeAt(index, total, this.auth.isLoggedIn());
  }

  posts = signal<Post[]>([]);
  loading = signal(true);
  loadingMore = signal(false);
  hasMore = signal(true);
  submitting = signal(false);
  showForm = signal(false);
  formOnly = signal(false);
  error = signal('');
  private readonly PAGE_SIZE = 20;
  readonly MAX_POST_LENGTH = 500;

  filterCity = signal(defaultPlace());
  filterInstrument = signal('');
  /** "Publicado" window in days; never more than SE_BUSCA_MAX_DAYS. */
  filterDays = signal(SE_BUSCA_MAX_DAYS);
  readonly periods = SE_BUSCA_PERIODS;
  /** Which "Se busca" section is shown (URL: ?ver=bandas|musicos|otros). */
  section = signal<SeBuscaSection>('todo');
  readonly sections = SE_BUSCA_SECTIONS;
  /** Open band vacancies, merged into "Todo" and "Bandas buscan". */
  vacancies = signal<OpenVacancy[]>([]);
  readonly showVacancies = computed(() => this.section() === 'todo' || this.section() === 'bandas');
  /** The single merged list rendered by the page. */
  readonly items = computed(() => mergeSeBusca(this.posts(), this.vacancies(), this.hasMore()));
  private initialised = false;

  currentUser = signal<User | null>(null);
  /** The first list has arrived: later reloads keep it on screen instead of showing the skeleton. */
  readonly loadedOnce = signal(false);
  userProfile = signal<{ id: string; name: string; city: string; avatar_url: string | null; type: string } | null>(null);

  newPost = {
    type: 'musician_seeking_band' as PostType,
    title: '',
    text: '',
    city: 'Madrid',
    instrument: '',
    genre: '',
    /** "Es para un bolo con fecha" (band_seeking_musician only). */
    forGig: false,
    gigDate: '',
  };

  readonly placeLabel = placeLabel;
  readonly instruments = INSTRUMENTS;
  readonly genres = GENRES;

  readonly postTypes = POST_TYPE_OPTIONS;

  /**
   * Help for the text (busco banda / buscamos músico): the free box comes first, as always.
   * "¿No sabes qué poner?" opens a few questions answered with chips that write the text in
   * the box; typing in the box closes them and the text stays as the user's own. The title
   * is suggested from instrument, style and province until the user types their own.
   */
  guided = { answers: {} as GuidedAnswers, extra: '', open: false, titleTouched: false, generated: false };
  /** Fields the user picked themselves: the profile prefill never overrides them. */
  private touchedFields = new Set<'city' | 'instrument' | 'genre'>();
  readonly MAX_EXTRA_LENGTH = 200;

  /** This type has the optional questions ("¿No sabes qué poner?"). */
  canGuide(): boolean {
    return guidedGroups(this.newPost.type).length > 0;
  }

  /** Questions shown right now (only while the help is open). */
  guidedQuestions(): readonly GuidedGroup[] {
    return this.guided.open ? guidedGroups(this.newPost.type) : [];
  }

  /** Opens the questions; whatever the user already wrote is kept as their own last line. */
  openGuide() {
    const typed = this.guided.generated ? '' : this.newPost.text.trim();
    this.guided = { ...this.guided, open: true, answers: {}, extra: typed.slice(0, this.MAX_EXTRA_LENGTH) };
  }

  closeGuide() {
    this.guided = { ...this.guided, open: false, generated: false };
  }

  isPicked(g: GuidedGroup, o: GuidedOption): boolean {
    return !!this.guided.answers[g.id]?.includes(o.id);
  }

  toggleChip(g: GuidedGroup, o: GuidedOption) {
    this.guided = { ...this.guided, answers: toggleAnswer(this.guided.answers, g.id, o.id) };
    this.syncGuided();
  }

  setExtra(value: string) {
    this.guided = { ...this.guided, extra: value };
    this.syncGuided();
  }

  /** Typing in the box makes the text the user's own: the questions close so nothing overwrites it. */
  onTextInput(value: string) {
    this.newPost.text = value;
    if (this.guided.open || this.guided.generated) this.closeGuide();
  }

  /** A new type asks other questions: answers do not carry over, and neither does text the chips wrote. */
  selectType(type: PostType) {
    if (type === this.newPost.type) return;
    this.newPost.type = type;
    if (this.guided.generated) this.newPost.text = '';
    this.guided = { ...this.guided, answers: {}, extra: '', open: false, generated: false };
    this.syncGuided();
  }

  /** Instrument, genre or province changed: the suggested title follows. */
  setField(field: 'city' | 'instrument' | 'genre', value: string) {
    this.touchedFields.add(field);
    this.newPost[field] = value;
    this.syncGuided();
  }

  /** Once the user types in the title, it is theirs (even if they empty it). */
  onTitleInput(value: string) {
    this.newPost.title = value;
    this.guided = { ...this.guided, titleTouched: true };
  }

  /** Keeps the text (while the questions are open) and the untouched title in step. */
  private syncGuided() {
    if (this.guidedQuestions().length) {
      this.newPost.text = composeGuidedText(this.newPost.type, this.guided.answers, this.guided.extra).slice(0, this.MAX_POST_LENGTH);
      this.guided = { ...this.guided, generated: true };
    }
    if (!this.guided.titleTouched) {
      this.newPost.title = suggestTitle(this.newPost.type, this.newPost, this.MAX_TITLE_LENGTH);
    }
  }

  /** Starts the form from the profile: a musician's own instrument and style, a band's style. */
  private async prefillFromProfile(userId: string, type: string) {
    if (type !== 'musician' && type !== 'band') { this.syncGuided(); return; }
    try {
      const table = type === 'musician' ? 'musicians' : 'bands';
      const cols = type === 'musician' ? 'instrument, genre' : 'genre';
      const { data } = await this.supabase.client.from(table).select(cols).eq('user_id', userId).maybeSingle();
      const row = (data ?? {}) as { instrument?: string | null; genre?: string | null };
      // Only fills what the user has not chosen yet; a musician's own instrument fits "Busco banda" only.
      if (type === 'musician' && this.newPost.type === 'musician_seeking_band' && !this.touchedFields.has('instrument')) {
        this.newPost.instrument = firstKnown(row.instrument, INSTRUMENTS);
      }
      if (!this.touchedFields.has('genre')) this.newPost.genre = firstKnown(row.genre, GENRES);
    } catch { /* the form works without it */ }
    this.syncGuided();
  }

  onInstrumentChange(val: string) {
    this.filterInstrument.set(val);
    this.loadPosts();
  }

  hasActiveFilters(): boolean {
    return this.filterCity() !== defaultPlace() || !!this.filterInstrument() || this.filterDays() !== SE_BUSCA_MAX_DAYS;
  }

  /** Only the place narrows the list (no instrument): the empty state offers a wider one. */
  readonly onlyCityFilter = computed(() => ![ALL_PLACES, ANY_PLACE].includes(this.filterCity()) && !this.filterInstrument() && this.filterDays() === SE_BUSCA_MAX_DAYS);

  /** Neighbouring provinces with ads, shown when the chosen province has none. */
  readonly nearby = signal<readonly NearbyCount[]>([]);

  /** From a Spanish province the list widens to all of Spain; from anywhere else, to every country. */
  readonly widensToSpain = computed(() => isSpanishProvince(this.filterCity()));

  onPeriodChange(days: number | string) {
    this.filterDays.set(Number(days) || SE_BUSCA_MAX_DAYS);
    this.loadPosts();
  }

  showProvince(city: string) {
    this.filterCity.set(city);
    this.loadPosts();
  }

  showWider() {
    this.filterCity.set(this.widensToSpain() ? ALL_PLACES : ANY_PLACE);
    this.loadPosts();
  }

  clearFilters() {
    this.filterCity.set(defaultPlace());
    this.filterInstrument.set('');
    this.filterDays.set(SE_BUSCA_MAX_DAYS);
    this.loadPosts();
  }

  /** Bands look for musicians; everyone else looks for a band. */
  private defaultPostType(): PostType {
    return this.userProfile()?.type === 'band' ? 'band_seeking_musician' : 'musician_seeking_band';
  }

  /** Keeps the active section tab visible when the tab strip is scrolled. */
  private revealActiveSection() {
    setTimeout(() => {
      const nav = this.sectionNav()?.nativeElement;
      const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
      // Scroll the strip itself: scrollIntoView would move the sequential-focus start point past the skip link.
      if (nav && el) nav.scrollLeft += el.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - el.offsetWidth) / 2;
    }, 0);
  }

  /** Switches section through the URL so it is shareable and survives reloads. */
  setSection(id: SeBuscaSection) {
    this.router.navigate([], { queryParams: { ver: id === 'todo' ? null : id }, queryParamsHandling: 'merge' });
  }

  async ngOnInit() {
    this.seo.set({ title: 'Se busca: busco banda o músicos', description: 'Anuncios de bandas que buscan músico y de músicos que buscan banda o colaboraciones en toda España. Publica gratis tu anuncio en BandYou.' });
    try {
      const { data: { user } } = await this.supabase.auth.getUser();
      this.currentUser.set(user);

      // React to ?new=1 on every navigation, not only on first load: the "Publicar"
      // links target /feed?new=1 and are often clicked while already on /feed.
      this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
        const ver = params.get('ver');
        const next: SeBuscaSection = SE_BUSCA_SECTIONS.some(s => s.id === ver) ? ver as SeBuscaSection : 'todo';
        if (next !== this.section()) {
          this.section.set(next);
          if (this.initialised) this.loadPosts();
          this.revealActiveSection();
        }
        if (params.get('new') !== '1') return;
        if (!this.currentUser()) { this.router.navigate(['/auth/login']); return; }
        this.showForm.set(true);
        this.formOnly.set(true);
        // Drop the flag so a refresh after posting does not reopen the form.
        this.router.navigate([], { queryParams: { new: null }, queryParamsHandling: 'merge', replaceUrl: true });
      });

      if (user) {
        void this.features.has('postTitle');
        void this.features.has('postGigDate');
        await this.auth.loadUserProfile(user.id);
        const profile = this.auth.userProfileData();
        if (profile) {
          this.userProfile.set({ ...profile, type: this.auth.userProfileType() });
          this.newPost.type = this.defaultPostType();
        }
        // Open on the user's own city, not all of Spain.
        let cached: string | null = null;
        try { cached = localStorage.getItem('bandyou_city'); } catch {}
        const city = preferredFeedCity(profile?.city, cached);
        if (city) {
          this.filterCity.set(city);
          this.newPost.city = city;
        } else {
          // "Otra" or no place yet: the profile has just been cached, so the default is now right.
          this.filterCity.set(defaultPlace());
        }
        void this.prefillFromProfile(user.id, this.auth.userProfileType());
      }
    } catch {
      // Auth errors are non-fatal — continue to load posts for anonymous view
    }

    this.initialised = true;
    if (!this.formOnly()) await this.loadPosts();
    this.revealActiveSection();
  }

  /** Post types of the current section, or null for every type. */
  private sectionTypes(): PostType[] | null {
    return SE_BUSCA_SECTIONS.find(s => s.id === this.section())?.types ?? null;
  }

  /** Bumped on every new list request: a slower, older response must not overwrite a newer one. */
  private listSeq = 0;
  /** Lower bound used by the current list, reused by "load more" so the window does not drift. */
  private listSince = '';

  private async loadVacancies(seq: number) {
    if (!this.showVacancies()) { this.vacancies.set([]); return; }
    try {
      const rows = await this.vacanciesSvc.listOpen({
        city: this.filterCity(),
        instrument: this.filterInstrument() || null,
        since: this.listSince,
        limit: VACANCY_LIMIT,
      });
      if (seq === this.listSeq) this.vacancies.set(rows);
    } catch {
      if (seq === this.listSeq) this.vacancies.set([]); // non-critical: the posts still load
    }
  }

  private static readonly POST_COLS = 'id,user_id,type,text,city,instrument,genre,author_name,author_profile_type,author_profile_id,created_at';

  /** Post columns, plus `title` once the column exists. */
  private async postCols(): Promise<string> {
    const [title, gig] = await Promise.all([this.features.has('postTitle'), this.features.has('postGigDate')]);
    return FeedComponent.POST_COLS + (title ? ',title' : '') + (gig ? ',gig_date' : '');
  }

  async loadPosts() {
    const seq = ++this.listSeq;
    this.listSince = sinceISO(this.filterDays());
    this.loading.set(true);
    this.loadingMore.set(false);
    this.hasMore.set(true);
    const vacanciesDone = this.loadVacancies(seq);
    try {
      let q = this.supabase.client.from('posts').select(await this.postCols())
        .gte('created_at', this.listSince)
        .order('created_at', { ascending: false });
      if (await this.features.has('postGigDate')) q = q.or(`gig_date.is.null,gig_date.gte.${localToday()}`);
      q = whereCity(q, this.filterCity());
      const types = this.sectionTypes();
      if (types) q = q.in('type', types);
      if (this.filterInstrument()) q = q.ilike('instrument', `%${this.filterInstrument()}%`);
      const { data, error } = await q.limit(this.PAGE_SIZE);
      if (seq !== this.listSeq) return; // filters changed meanwhile
      if (error) { this.error.set('No se pudieron cargar los anuncios. Inténtalo de nuevo.'); }
      else {
        this.posts.set((data || []) as unknown as Post[]);
        this.hasMore.set((data?.length ?? 0) === this.PAGE_SIZE);
      }
      this.nearby.set([]);
      await vacanciesDone;
      if (!error && !data?.length && !this.vacancies().length && this.onlyCityFilter()) void this.loadNearby(seq);
    } finally {
      if (seq === this.listSeq) { this.loading.set(false); this.loadedOnce.set(true); }
    }
  }

  /** Nothing in this province: count the recent ads of the provinces next to it (one small query). */
  private async loadNearby(seq: number) {
    const near = nearbyProvinces(this.filterCity());
    if (!near.length) return;
    let q = this.supabase.client.from('posts').select('city').gte('created_at', this.listSince).in('city', near);
    const types = this.sectionTypes();
    if (types) q = q.in('type', types);
    const { data } = await q.limit(NEARBY_ROWS);
    if (seq === this.listSeq) this.nearby.set(countNearby(data ?? [], near));
  }

  async loadMore() {
    if (this.loadingMore() || !this.hasMore()) return;
    this.loadingMore.set(true);
    const seq = this.listSeq;
    try {
      const last = this.posts().at(-1);
      let q = this.supabase.client.from('posts').select(await this.postCols())
        .order('created_at', { ascending: false })
        .lt('created_at', last?.created_at ?? new Date().toISOString())
        .gte('created_at', this.listSince || sinceISO(this.filterDays()));
      if (await this.features.has('postGigDate')) q = q.or(`gig_date.is.null,gig_date.gte.${localToday()}`);
      q = whereCity(q, this.filterCity());
      const types = this.sectionTypes();
      if (types) q = q.in('type', types);
      if (this.filterInstrument()) q = q.ilike('instrument', `%${this.filterInstrument()}%`);
      const { data, error } = await q.limit(this.PAGE_SIZE);
      if (seq !== this.listSeq) return; // a new list replaced this one
      if (error) { this.toast.error('No se pudieron cargar más anuncios.'); return; }
      this.posts.update(p => [...p, ...((data || []) as unknown as Post[])]);
      this.hasMore.set((data?.length ?? 0) === this.PAGE_SIZE);
    } finally {
      if (seq === this.listSeq) this.loadingMore.set(false);
    }
  }

  async submitPost() {
    if (!this.canPublish()) return;
    const user = this.currentUser();
    if (!user) { this.router.navigate(['/auth/login']); return; }

    this.submitting.set(true);
    this.error.set('');

    try {
      // Re-check now: the form may have opened before the title probe answered, and a
      // post must never go out untitled once titles exist.
      const [hasTitle, hasGigDate] = await Promise.all([this.features.has('postTitle'), this.features.has('postGigDate')]);
      if (hasTitle && !this.canPublish()) {
        this.toast.error('Ponle un título al anuncio.');
        return;
      }
      const profile = this.userProfile();
      // Never fall back to the email: listeners have their name in profiles (via RPC).
      const authorName = profile?.name
        ?? ((await this.supabase.client.rpc('get_profile_name', { p_user_id: user.id })).data as string | null);
      if (!authorName?.trim()) {
        // Every account needs a profile: without one the post would read "Usuario".
        this.toast.error('Crea tu perfil para publicar en Se busca.');
        this.router.navigate(['/onboarding']);
        return;
      }
      const { error } = await this.supabase.client.from('posts').insert({
        user_id: user.id,
        type: this.newPost.type,
        ...(hasTitle ? { title: this.newPost.title.trim() } : {}),
        ...(hasGigDate && this.isGigPost() ? { gig_date: this.newPost.gigDate } : {}),
        text: this.newPost.text.trim(),
        city: this.newPost.city,
        instrument: this.newPost.instrument,
        genre: this.newPost.genre,
        author_name: authorName,
        author_profile_type: profile?.type ?? null,
        author_profile_id: profile?.id ?? null,
      });

      if (error) {
        this.toast.error(publishErrorMessage(error, 'No se pudo publicar. Intenta de nuevo.'));
        return;
      }
      const keep = { city: this.newPost.city, instrument: this.newPost.instrument, genre: this.newPost.genre };
      this.newPost = { type: this.defaultPostType(), title: '', text: '', ...keep, forGig: false, gigDate: '' };
      this.guided = { answers: {}, extra: '', open: false, titleTouched: false, generated: false };
      this.syncGuided();
      this.showForm.set(false);
      this.formOnly.set(false);
      this.toast.success('Anuncio publicado.');
      await this.loadPosts();
    } finally {
      this.submitting.set(false);
    }
  }

  cancelOrToggleForm() {
    if (this.formOnly()) {
      this.location.back();
    } else {
      this.showForm.set(!this.showForm());
    }
  }

  async deletePost(id: string) {
    const user = this.currentUser();
    if (!user) { this.router.navigate(['/auth/login']); return; }
    const ok = await this.confirm.ask({
      title: '¿Eliminar este anuncio?',
      message: 'Dejará de aparecer en Se busca.',
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    try {
      const { error } = await this.supabase.client.from('posts').delete().eq('id', id).eq('user_id', user.id);
      if (error) { this.toast.error('No se pudo eliminar.'); return; }
      this.posts.update(list => list.filter(p => p.id !== id));
      this.toast.success('Anuncio eliminado.');
    } catch {
      this.toast.error('No se pudo eliminar el anuncio.');
    }
  }

  /** What the row asks for ("Busca banda", "Busca guitarra"…) and its stamp: yellow = busca, ink = ofrece. */
  askLabel(item: SeBuscaItem): string {
    return item.kind === 'vacancy' ? askLabel('vacancy', item.vacancy.instrument) : askLabel(item.post.type, item.post.instrument);
  }

  askStamp(item: SeBuscaItem): string {
    return askStampClass(item.kind === 'vacancy' ? 'vacancy' : item.post.type);
  }

  instrumentOf(item: SeBuscaItem): string | null {
    return item.kind === 'vacancy' ? item.vacancy.instrument : item.post.instrument;
  }

  /** Text, and a title when titles exist, within their limits. */
  canPublish(): boolean {
    const text = this.newPost.text.trim();
    if (!text || text.length > this.MAX_POST_LENGTH) return false;
    if (!this.newPost.city) return false;
    if (this.isGigPost() && !isValidGigDate(this.newPost.gigDate)) return false;
    if (!this.postTitleAvailable()) return true;
    const title = this.newPost.title.trim();
    return !!title && title.length <= this.MAX_TITLE_LENGTH;
  }

  /** The form is asking for one gig: "Buscamos músico" with "Es para un bolo con fecha" ticked. */
  isGigPost(): boolean {
    return this.gigDateAvailable() && this.newPost.type === 'band_seeking_musician' && this.newPost.forGig;
  }

  /** The gig date in the form is usable (always true when the form is not asking for one). */
  gigDateOk(): boolean {
    return !this.isGigPost() || isValidGigDate(this.newPost.gigDate);
  }

  /** "Bolo el sáb 14 oct" for posts asking for one gig; '' otherwise. */
  gigFor(item: SeBuscaItem): string {
    return item.kind === 'post' ? gigLabel(item.post.gig_date) : '';
  }

  /** Who is asking: the band, or the post's author. */
  whoLabel(item: SeBuscaItem): string {
    return item.kind === 'vacancy' ? item.vacancy.bands.name : (item.post.author_name || 'Usuario');
  }

  /** Card headline: the post's title, or (older posts, vacancies) who is asking. */
  headline(item: SeBuscaItem): string {
    return item.kind === 'post' && item.post.title?.trim() ? item.post.title.trim() : this.whoLabel(item);
  }

  /** One quiet line: instrument (when not already in the stamp) · genre · city. */
  metaLine(item: SeBuscaItem): string {
    if (item.kind === 'vacancy') {
      const v = item.vacancy;
      return [v.genre || v.bands.genre, v.bands.city].filter(Boolean).join(' · ');
    }
    const p = item.post;
    const instrumentInStamp = p.type === 'band_seeking_musician' && !!p.instrument;
    // With a title as headline, the author moves to this line.
    const author = p.title?.trim() ? (p.author_name || 'Usuario') : null;
    return [author, instrumentInStamp ? null : p.instrument, p.genre, p.city].filter(Boolean).join(' · ');
  }

  detailText(item: SeBuscaItem): string | null {
    return item.kind === 'vacancy' ? item.vacancy.description : item.post.text;
  }

  profileRoute(p: Post): string[] | null {
    if (!p.author_profile_id || !p.author_profile_type) return null;
    const map: Record<string, string> = {
      musician: 'musicians', band: 'bands', venue: 'venues', teacher: 'teachers', rehearsal: 'rehearsal',
    };
    const seg = map[p.author_profile_type];
    return seg ? [`/${seg}`, p.author_profile_id] : null;
  }
}

