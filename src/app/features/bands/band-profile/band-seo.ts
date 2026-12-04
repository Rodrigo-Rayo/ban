// What Google reads on a band profile. api/share.js builds the same title, description and
// JSON-LD for crawlers that do not run JavaScript: keep both in sync.
import { Band, Event } from '../../../core/models';
import { eventStartDate, shortEventDate } from '../../../core/utils/event-date';

export type UpcomingEvent = Pick<Event, 'id' | 'title' | 'venue' | 'city' | 'date' | 'time'>;

export interface BandSeo {
  /** "Banda de rock", shown as "Nombre · Banda de rock en Madrid". */
  subtitle: string | undefined;
  description: string;
  jsonLd: Record<string, unknown>;
}

const SITE = 'https://www.bandyou.es';
const SOCIAL_KEYS = ['spotify_url', 'youtube_url', 'soundcloud_url', 'instagram_url', 'website_url'] as const;
const SAFE_URL = /^https:\/\/[^\s"<>]+$/i;

function genres(band: Band): string[] {
  return (band.genre || '').split(',').map(g => g.trim()).filter(Boolean);
}

/** One line: what the event is, when and where. */
export function eventLine(e: UpcomingEvent): string {
  return [shortEventDate(e.date), e.venue, e.city].filter(Boolean).join(', ');
}

export function bandSeo(band: Band, events: readonly UpcomingEvent[]): BandSeo {
  const style = genres(band)[0]?.toLowerCase();
  const next = events[0];
  const description = [
    `${band.genre ? `Banda de ${band.genre.toLowerCase()}` : 'Banda'}${band.city ? ' de ' + band.city : ''}.`,
    next ? `Próximo concierto: ${eventLine(next)}.` : '',
    band.open_to_gigs ? 'Disponible para bolos.' : '',
    (band.description || '').trim() || 'Escúchales y escríbeles en BandYou.',
  ].filter(Boolean).join(' ');

  const sameAs = SOCIAL_KEYS.map(k => String(band[k] || '').trim()).filter(u => SAFE_URL.test(u));
  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'MusicGroup',
    name: band.name,
    ...(band.avatar_url ? { image: band.avatar_url } : {}),
    ...(genres(band).length ? { genre: genres(band) } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(events.length ? {
      event: events.map(e => ({
        '@type': 'Event', name: e.title, startDate: eventStartDate(e.date, e.time, e.city),
        eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        url: `${SITE}/events/${e.id}`,
        location: { '@type': 'Place', name: e.venue || e.city || 'España', address: { '@type': 'PostalAddress', addressLocality: e.city || '', addressCountry: 'ES' } },
      })),
    } : {}),
    ...(band.city ? { address: { '@type': 'PostalAddress', addressLocality: band.city, addressCountry: 'ES' } } : {}),
    url: `${SITE}/bands/${band.id}`,
    ...(band.description ? { description: band.description.slice(0, 300) } : {}),
  };
  return { subtitle: style ? `Banda de ${style}` : undefined, description, jsonLd };
}
