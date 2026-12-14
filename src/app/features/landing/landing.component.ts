import { citySlug } from '../../core/utils/hub-link';
import { ExploreLinksComponent } from '../../shared/components/explore-links/explore-links.component';
import { Component, signal, inject, OnInit, effect } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { IconComponent } from '../../shared/components/icon/icon.component';

import { SupabaseService } from '../../core/services/supabase.service';
import { VacanciesService } from '../../core/services/vacancies.service';
import { SeoService } from '../../core/services/seo.service';
import { AuthService } from '../../core/services/auth.service';
import { avatarColor, imageSrc } from '../../core/utils/display.utils';
import { LEGAL_INFO } from '../legal/legal-info';
import { INSTAGRAM_URL } from '../../core/constants/social';

interface LandingVacancy { id: string; instrument: string; genre: string | null; bands: { id: string; name: string; city: string | null; genre: string | null } | null; }
interface LandingPerson { id: string; name: string; city: string | null; instrument: string | null; avatar_url: string | null; }

const provinceLinks = (cities: string[]) => cities.map(city => ({ city, slug: citySlug(city) }));

@Component({
    selector: 'app-landing',
    imports: [ExploreLinksComponent, RouterLink, IconComponent],
    templateUrl: './landing.component.html'
})
export class LandingComponent implements OnInit {
  readonly imageSrc = imageSrc;
  readonly contactEmail = LEGAL_INFO.legalEmail;
  readonly instagramUrl = INSTAGRAM_URL;
  readonly avatarColor = avatarColor;
  private supabase = inject(SupabaseService);
  private vacanciesSvc = inject(VacanciesService);
  private seo = inject(SeoService);
  private auth = inject(AuthService);
  private router = inject(Router);

  /**
   * Curated teasers, right under the hero. They arrive after first paint, so until
   * `teasersLoaded` each list shows skeleton rows of the exact height of a real row
   * (fixed row height + 4-row min-height in the template): nothing below moves (CLS).
   * After loading, an empty list is hidden.
   */
  vacancies = signal<LandingVacancy[]>([]);
  people = signal<LandingPerson[]>([]);
  teasersLoaded = signal(false);
  readonly skeletonRows = [1, 2, 3, 4];

  /**
   * Plain links to the server-rendered province pages: the home is the page Google trusts most.
   * Only provinces whose page has content (an empty one is noindex); review as the numbers grow.
   */
  readonly bandProvinces = provinceLinks(['Madrid', 'Barcelona', 'Valencia', 'Alicante', 'Islas Baleares', 'Vizcaya', 'Cádiz', 'Lugo']);
  readonly musicianProvinces = provinceLinks(['Madrid', 'Barcelona', 'Valencia', 'Islas Baleares', 'Málaga', 'Sevilla', 'Toledo', 'Guadalajara']);

  catalog: { label: string; desc: string; short: string; link: string; query?: Record<string, string> }[] = [
    { label: 'Se busca',  short: 'Vacantes y músicos', desc: 'Bandas que necesitan gente y músicos que buscan banda', link: '/feed' },
    { label: 'Músicos',   short: 'Guitarras, bajos, voces', desc: 'Guitarras, bajos, voces y más',      link: '/search', query: { tab: 'musicians' } },
    { label: 'Bandas',    short: 'Buscan miembros', desc: 'Buscan miembros o proyectos',        link: '/search', query: { tab: 'bands' } },
    { label: 'Locales',   short: 'Ensayo por horas', desc: 'Locales de ensayo por horas',        link: '/search', query: { tab: 'rehearsal' } },
    { label: 'Clases',    short: 'Profes y talleres', desc: 'Profesores y talleres',              link: '/search', query: { tab: 'teachers' } },
    { label: 'Agenda',    short: 'Bolos y jams', desc: 'Bolos, jams, open stages',           link: '/search', query: { tab: 'events' } },
    { label: 'Salas',     short: 'Música en directo', desc: 'Conciertos y eventos en directo',    link: '/search', query: { tab: 'venues' } },
    { label: 'Tienda',    short: 'Segunda mano', desc: 'Instrumentos y equipo de segunda mano', link: '/shop' },
  ];

  steps = [
    { n: '01', title: 'Crea tu perfil',        desc: 'Instrumento, estilos, zona y disponibilidad. Cinco minutos.' },
    { n: '02', title: 'Explora el directorio', desc: 'Filtra por provincia, género, instrumento y nivel.' },
    { n: '03', title: 'Escribe directamente',  desc: 'Sin matches, sin swipes. Ves un perfil y escribes.' },
    { n: '04', title: 'Toca',                  desc: 'Local de ensayo, estudio, concierto — todo coordinado.' },
  ];

  roles = [
    { id: 'musician',  label: 'Soy músico',       icon: 'music',      desc: 'Busco banda o colaboraciones' },
    { id: 'band',      label: 'Tengo una banda',   icon: 'mic',        desc: 'Buscamos miembros' },
    { id: 'venue',     label: 'Tengo una sala',    icon: 'building',   desc: 'Programo conciertos' },
    { id: 'teacher',   label: 'Doy clases',        icon: 'book-open',  desc: 'Quiero más alumnos' },
    { id: 'rehearsal', label: 'Tengo un local',     icon: 'headphones', desc: 'Alquilo espacio' },
  ];

  constructor() {
    // React to auth state — handles both immediate (cached session) and
    // delayed (async Supabase restore) login detection.
    // setTimeout escapes the reactive context so Angular's router doesn't
    // mount the home component mid-change-detection, which leaves it blank.
    effect(() => {
      if (this.auth.isLoggedIn()) {
        setTimeout(() => this.router.navigate(['/home']));
      }
    });
  }

  async ngOnInit() {
    if (this.auth.isLoggedIn()) {
      return; // effect() will handle the redirect
    }

    this.seo.set({
      description: 'La red musical de España: encuentra banda o músicos para tu banda, locales de ensayo, clases y salas en tu provincia. Gratis.',
      url: 'https://www.bandyou.es/',
    });

    // Organization + WebSite (with SearchAction) are static in index.html, readable without JS.

    try {
      const [vac, ppl] = await Promise.all([
        this.vacanciesSvc.listOpen({ limit: 4 }).then(data => ({ data }), () => ({ data: [] })),
        this.supabase.client.from('musicians')
          .select('id, name, city, instrument, avatar_url')
          .order('created_at', { ascending: false }).limit(4),
      ]);
      const vacancies = (vac.data || []) as unknown as LandingVacancy[];
      this.vacancies.set(vacancies.filter(v => !!v.bands));
      this.people.set((ppl.data || []) as unknown as LandingPerson[]);
    } catch {
      // Teasers are non-critical — the landing renders fine without them
    } finally {
      this.teasersLoaded.set(true);
    }
  }
}
