import { Band } from '../../../core/models';
import { bandSeo } from './band-seo';

const band = (over: Partial<Band> = {}): Band => ({
  id: 'b1', user_id: 'u1', name: 'Los Test', genre: 'Rock, Pop', city: 'Madrid', description: '', avatar_url: null,
  members_count: null, looking_for: null, contact_email: null, spotify_url: 'https://open.spotify.com/artist/x',
  youtube_url: '', soundcloud_url: null, instagram_url: 'javascript:alert(1)', website_url: null, created_at: '', ...over,
});

describe('bandSeo', () => {
  it('says style, city, next concert and gigs, like the crawler page', () => {
    const seo = bandSeo(band({ open_to_gigs: true }), [{ id: 'e1', title: 'Bolo', venue: 'Sala X', city: 'Madrid', date: '2027-07-03', time: '22:00:00' }]);
    expect(seo.subtitle).toBe('Banda de rock');
    expect(seo.description).toBe('Banda de rock, pop de Madrid. Próximo concierto: 3 jul 2027, Sala X, Madrid. Disponible para bolos. Escúchales y escríbeles en BandYou.');
    expect(seo.jsonLd['genre']).toEqual(['Rock', 'Pop']);
    expect(seo.jsonLd['sameAs']).toEqual(['https://open.spotify.com/artist/x']);
    expect((seo.jsonLd['event'] as { startDate: string }[])[0].startDate).toBe('2027-07-03T22:00:00+02:00');
  });

  it('keeps it plain without genre, events or links', () => {
    const seo = bandSeo(band({ genre: '', city: '', spotify_url: null, description: 'Somos un trío.' }), []);
    expect(seo.subtitle).toBeUndefined();
    expect(seo.description).toBe('Banda. Somos un trío.');
    expect(seo.jsonLd['event']).toBeUndefined();
    expect(seo.jsonLd['sameAs']).toBeUndefined();
  });
});
