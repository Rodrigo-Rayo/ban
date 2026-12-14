import { SupabaseClient } from '@supabase/supabase-js';
import { parseList } from '../../../core/utils/list';

/** A row of "Músicos parecidos". Never name contact_email or phone here: anon cannot read them. */
export interface SimilarMusician {
  id: string;
  name: string;
  instrument: string | null;
  city: string | null;
  avatar_url: string | null;
}

export const SIMILAR_LIMIT = 3;
const SIMILAR_COLUMNS = 'id, name, instrument, city, avatar_url';

/** ilike wildcards in user text would widen the match. */
function likeSafe(value: string): string {
  return value.replace(/[%_\\]/g, '');
}

/**
 * Up to three other musicians in the same city sharing the first instrument;
 * the same city alone when none share it. Empty when there is no city.
 * Throws on a query error (the caller hides the section).
 */
export async function loadSimilarMusicians(
  client: SupabaseClient,
  self: { id: string; city: string | null; instrument: string | null },
): Promise<SimilarMusician[]> {
  const city = self.city?.trim();
  if (!city) return [];
  const instrument = likeSafe(parseList(self.instrument)[0] ?? '');
  const query = (withInstrument: boolean) => {
    let q = client.from('musicians').select(SIMILAR_COLUMNS).eq('city', city).neq('id', self.id);
    if (withInstrument) q = q.ilike('instrument', `%${instrument}%`);
    return q.order('created_at', { ascending: false }).limit(SIMILAR_LIMIT);
  };

  if (instrument) {
    const { data, error } = await query(true);
    if (error) throw error;
    if (data?.length) return data as SimilarMusician[];
  }
  const { data, error } = await query(false);
  if (error) throw error;
  return (data ?? []) as SimilarMusician[];
}
