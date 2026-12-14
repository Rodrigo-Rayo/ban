import { HubLinkComponent } from '../../../shared/components/hub-link/hub-link.component';
import { ProfileContactComponent } from '../../../shared/components/profile-contact/profile-contact.component';
import { ReportLinkComponent } from '../../../shared/components/report-link/report-link.component';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, computed, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { skip } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SupabaseService } from '../../../core/services/supabase.service';
import { MessagesService } from '../../../core/services/messages.service';
import { FavoritesService } from '../../../core/services/favorites.service';
import { SeoService } from '../../../core/services/seo.service';
import { ToastService } from '../../../core/services/toast.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { AvatarUploadComponent } from '../../../shared/components/avatar-upload/avatar-upload.component';
import { avatarColor, avatarSrc, imageSrc } from '../../../core/utils/display.utils';
import { parseList } from '../../../core/utils/list';
import { joinWeekdays } from '../../../core/utils/weekdays';

export { joinWeekdays };
import { Musician } from '../../../core/models';
import { MediaFeaturesService } from '../../../core/services/media-features.service';
import { posterNameSize } from '../../../core/utils/poster-name';
import { ListenPlayerComponent } from '../../../shared/components/listen-player/listen-player.component';
import { firstEmbed } from '../../../core/utils/media-embed';
import { StoryButtonComponent } from '../../../shared/components/story-button/story-button.component';
import { ShareCard, slugFile } from '../../../core/utils/share-card';
import { BandInvitesService, MemberBand } from '../../../core/services/band-invites.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { SimilarMusician, loadSimilarMusicians } from './similar-musicians';

/** Columns rendered by the profile page (avoid select('*')). */
const MUSICIAN_COLUMNS = 'id, user_id, name, instrument, genre, city, description, avatar_url, experience, influences, availability_days, availability_slots, instagram_url, soundcloud_url, spotify_url, website_url, youtube_url';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'app-musician-profile',
    imports: [HubLinkComponent, StoryButtonComponent, ListenPlayerComponent, ReportLinkComponent, RouterLink, IconComponent, AvatarUploadComponent, ProfileContactComponent],
    templateUrl: './musician-profile.component.html'
})
export class MusicianProfileComponent implements OnInit {
  readonly imageSrc = imageSrc;
  readonly avatarSrc = avatarSrc;
  /** Long names get smaller type so they do not cover the photo. */
  readonly posterNameSize = posterNameSize;
  readonly avatarColor = avatarColor;

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private supabase = inject(SupabaseService);
  private messagesService = inject(MessagesService);
  private favSvc = inject(FavoritesService);
  private seo = inject(SeoService);
  private toast = inject(ToastService);
  private features = inject(MediaFeaturesService);
  /** Started at construction so it runs alongside the route setup, not before the profile query. */
  private readonly lessonsProbe = this.features.has('giveLessons');
  private readonly demoProbe = this.features.has('demoUrl');
  private readonly invitesProbe = this.features.has('bandInvites');
  private invites = inject(BandInvitesService);
  private confirm = inject(ConfirmService);
  private destroyRef = inject(DestroyRef);
  /** Bumped on every load so a slow earlier profile never overwrites a newer one. */
  private loadRun = 0;
  /** Bands this musician joined through an invite ("Toca en"). */
  readonly memberBands = signal<MemberBand[]>([]);
  readonly leaving = signal<string | null>(null);
  /** "Músicos parecidos": same city and first instrument; empty (hidden) until loaded or on error. */
  readonly similar = signal<SimilarMusician[]>([]);

  musician = signal<Musician | null>(null);
  availabilityDays = computed(() => parseList(this.musician()?.availability_days));
  availabilitySlots = computed(() => parseList(this.musician()?.availability_slots));
  /** "Lunes y jueves": only the listed weekdays, in week order, as plain text. */
  availableDaysText = computed(() => joinWeekdays(this.availabilityDays()));
  /** Story image of this profile ("Tu cartel para historias"). */
  readonly storyCard = computed((): ShareCard | null => {
    const p = this.musician();
    if (!p) return null;
    return {
      kicker: ['Músico', p.city].filter(Boolean).join(' · '),
      title: p.name,
      lines: [p.instrument, p.genre],
    };
  });
  readonly storyFile = computed(() => slugFile(this.musician()?.name ?? 'bandyou'));
  readonly storyUrl = computed(() => {
    const id = this.musician()?.id;
    return id ? `https://www.bandyou.es/musicians/${id}` : 'https://www.bandyou.es';
  });

  posterLine = computed(() => [this.musician()?.instrument, this.musician()?.city].filter(Boolean).join(' · '));
  /** "Tu mejor tema" can be added (its column exists). */
  readonly canAddDemo = this.features.state('demoUrl');
  /** Some link plays inside the page. */
  readonly canListen = computed(() => firstEmbed(this.listenLinks()) !== null);
  /** Links that may play inside the page, best first ("Escuchar"). */
  readonly listenLinks = computed(() => {
    const p = this.musician();
    return p ? [p.demo_url, p.spotify_url, p.soundcloud_url, p.youtube_url] : [];
  });

  hasLinks = computed(() => {
    const m = this.musician();
    return !!(m && (m.demo_url || m.spotify_url || m.youtube_url || m.soundcloud_url || m.instagram_url || m.website_url));
  });
  loading = signal(true);
  isFav = signal(false);
  avatarError = signal(false);
  currentUserId = signal<string | null>(null);
  favLoading = signal(false);
  sending = signal(false);
  msgError = signal<string | null>(null);
  linkShared = signal(false);

  /** Signed-in user owns this profile. */
  readonly isOwner = computed(() => {
    const uid = this.currentUserId();
    const owner = this.musician()?.user_id;
    return !!uid && !!owner && uid === owner;
  });
  /** Can write to the owner: someone else's profile that has an account behind it. */
  readonly canMessage = computed(() => !this.isOwner() && !!this.musician()?.user_id);

  onPhotoUploaded(url: string) {
    this.musician.update(v => (v ? { ...v, avatar_url: url } : v));
    this.avatarError.set(false);
  }

  /** Logged-out visitors go to login and come back to this profile afterwards. */
  goToLogin() {
    try { sessionStorage.setItem('bandyou_return_url', window.location.pathname); } catch { /* storage blocked */ }
    this.router.navigate(['/auth/login']);
  }

  async ngOnInit() {
    // Same route, other id (a "Músicos parecidos" link): Angular reuses this component.
    this.route.paramMap?.pipe(skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe(p => void this.load(p.get('id')));
    await this.load(this.route.snapshot.paramMap.get('id'));
  }

  private resetForNewProfile() {
    this.loading.set(true);
    this.musician.set(null);
    this.memberBands.set([]);
    this.similar.set([]);
    this.isFav.set(false);
    this.avatarError.set(false);
    this.msgError.set(null);
    this.linkShared.set(false);
  }

  private async load(id: string | null) {
    const run = ++this.loadRun;
    if (run > 1) this.resetForNewProfile();
    if (!id) { this.loading.set(false); return; }
    try {
      // gives_lessons is only named once the column exists (cached per session).
      const [lessons, demo] = await Promise.all([this.lessonsProbe, this.demoProbe]);
      const columns = MUSICIAN_COLUMNS + (lessons ? ', gives_lessons' : '') + (demo ? ', demo_url' : '');
      const [{ data }, { data: { session } }] = await Promise.all([
        this.supabase.client.from('musicians').select(columns).eq('id', id).maybeSingle<Musician>(),
        this.supabase.auth.getSession(),
      ]);
      if (run !== this.loadRun) return;
      this.musician.set(data as Musician | null);
      if (data?.user_id) void this.loadBands(data.user_id);
      if (data) void this.loadSimilar(data);
      if (data) {
        this.seo.setProfile(data.name, 'musician', data.city, data.description, data.avatar_url ?? undefined, undefined, data.instrument);
        this.seo.injectJsonLd({
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: data.name,
          description: data.description || '',
          image: data.avatar_url || '',
          url: `https://www.bandyou.es/musicians/${data.id}`,
          address: { '@type': 'PostalAddress', addressLocality: data.city || '', addressCountry: 'ES' },
        });
      } else {
        this.seo.setNotFound();
      }
      if (session) {
        this.currentUserId.set(session.user.id);
        // isFav runs in background — doesn't block UI
        this.favSvc.isFavorite(session.user.id, 'musician', id).then(v => this.isFav.set(v)).catch(() => { /* non-critical background check */ });
      }
    } catch {
      // Profile not found: musician() stays null and the template shows the empty state.
      // If it was a real network error, inform the user.
      if (run === this.loadRun) this.toast.error('No se pudo cargar el perfil. Recarga la página.');
    } finally {
      if (run === this.loadRun) this.loading.set(false);
    }
  }

  private async loadBands(userId: string) {
    if (!(await this.invitesProbe)) return;
    const bands = await this.invites.bandsOf(userId).catch(() => []);
    if (this.musician()?.user_id !== userId) return; // another profile is on screen now
    this.memberBands.set(bands.filter(b => !!b.bands));
  }

  /** Runs after the profile is shown; any failure just leaves the section hidden. */
  async loadSimilar(m: Pick<Musician, 'id' | 'city' | 'instrument'>): Promise<void> {
    try {
      const rows = await loadSimilarMusicians(this.supabase.client, m);
      // The visitor may have moved on to another profile meanwhile.
      if (this.musician()?.id === m.id) this.similar.set(rows);
    } catch {
      this.similar.set([]);
    }
  }

  similarLine(s: SimilarMusician): string {
    // Long instrument lists would wrap the row: the first two say enough.
    return [parseList(s.instrument).slice(0, 2).join(', '), s.city].filter(Boolean).join(' · ');
  }

  bandLine(b: MemberBand): string {
    return [b.instrument, b.bands?.city].filter(Boolean).join(' · ');
  }

  /** The musician leaves a band's line-up (their name stays there, unlinked). */
  async leaveBand(b: MemberBand) {
    const ok = await this.confirm.ask({
      title: `¿Salir de ${b.bands?.name ?? 'la banda'}?`,
      message: 'Dejarás de salir con tu perfil en su formación. La banda podrá volver a invitarte.',
      confirmLabel: 'Salir',
      danger: true,
    });
    if (!ok) return;
    this.leaving.set(b.band_id);
    try {
      if (await this.invites.leave(b.band_id)) this.memberBands.update(list => list.filter(x => x.band_id !== b.band_id));
      else this.toast.error('No se pudo salir de la banda. Inténtalo de nuevo.');
    } finally {
      this.leaving.set(null);
    }
  }

  async toggleFav() {
    if (!this.currentUserId()) { this.goToLogin(); return; }
    this.favLoading.set(true);
    try {
      const musician = this.musician();
      if (!musician) return;
      const result = await this.favSvc.toggle(this.currentUserId()!, 'musician', musician.id);
      this.isFav.set(result);
    } catch {
      this.toast.error('No se pudo actualizar favoritos. Inténtalo de nuevo.');
    } finally {
      this.favLoading.set(false);
    }
  }

  async sendMessage() {
    const uid = this.currentUserId();
    const musician = this.musician();
    if (!uid) { this.goToLogin(); return; }
    if (!musician) return;
    if (uid === musician.user_id) { this.router.navigate(['/inbox']); return; }
    this.sending.set(true);
    this.msgError.set(null);
    try {
      const result = await this.messagesService.getOrCreateConversation(musician.user_id, musician.name);
      if (!result) return;
      if ('error' in result) { this.msgError.set(result.error); return; }
      this.router.navigate(['/inbox', result.id], { state: { name: musician.name } });
    } catch {
      this.msgError.set('No se pudo abrir la conversación.');
    } finally {
      this.sending.set(false);
    }
  }

  async shareLink() {
    const musician = this.musician();
    if (!musician) return;
    const url = `${window.location.origin}/musicians/${musician.id}`;
    if (navigator.share) {
      await navigator.share({ title: musician.name, url }).catch(() => {});
    } else {
      try {
        await navigator.clipboard.writeText(url);
        this.linkShared.set(true);
        setTimeout(() => this.linkShared.set(false), 2000);
      } catch {
        this.toast.error('No se pudo copiar el enlace.');
      }
    }
  }

}
