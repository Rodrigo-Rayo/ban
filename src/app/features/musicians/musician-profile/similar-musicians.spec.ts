import { loadSimilarMusicians } from './similar-musicians';

/** Chainable PostgREST builder mock; each awaited query yields the next queued result. */
function mockClient(results: { data: unknown; error: unknown }[]) {
  const builders: any[] = [];
  const from = jasmine.createSpy('from').and.callFake(() => {
    const result = results[builders.length] ?? { data: [], error: null };
    const b: any = { then: (ok: any, ko: any) => Promise.resolve(result).then(ok, ko) };
    ['select', 'eq', 'neq', 'ilike', 'order', 'limit'].forEach(m => { b[m] = jasmine.createSpy(m).and.returnValue(b); });
    builders.push(b);
    return b;
  });
  return { client: { from } as any, builders };
}

const self = { id: 'm-1', city: 'Madrid', instrument: 'Guitarra, Bajo' };
const row = { id: 'm-2', name: 'Lola', instrument: 'Guitarra', city: 'Madrid', avatar_url: null };

describe('loadSimilarMusicians', () => {
  it('asks for three musicians in the same city with the first instrument, excluding this one', async () => {
    const { client, builders } = mockClient([{ data: [row], error: null }]);

    const out = await loadSimilarMusicians(client, self);

    expect(out).toEqual([row]);
    expect(client.from).toHaveBeenCalledOnceWith('musicians');
    const b = builders[0];
    expect(b.eq).toHaveBeenCalledWith('city', 'Madrid');
    expect(b.neq).toHaveBeenCalledWith('id', 'm-1');
    expect(b.ilike).toHaveBeenCalledWith('instrument', '%Guitarra%');
    expect(b.limit).toHaveBeenCalledWith(3);
  });

  it('never selects contact columns', async () => {
    const { client, builders } = mockClient([{ data: [row], error: null }]);
    await loadSimilarMusicians(client, self);
    const cols: string = builders[0].select.calls.mostRecent().args[0];
    expect(cols).toBe('id, name, instrument, city, avatar_url');
    expect(cols).not.toMatch(/contact_email|phone/);
  });

  it('falls back to the same city when nobody shares the instrument', async () => {
    const { client, builders } = mockClient([{ data: [], error: null }, { data: [row], error: null }]);

    const out = await loadSimilarMusicians(client, self);

    expect(out).toEqual([row]);
    expect(builders.length).toBe(2);
    expect(builders[1].ilike).not.toHaveBeenCalled();
    expect(builders[1].eq).toHaveBeenCalledWith('city', 'Madrid');
    expect(builders[1].neq).toHaveBeenCalledWith('id', 'm-1');
  });

  it('goes straight to the city query when there is no instrument', async () => {
    const { client, builders } = mockClient([{ data: [row], error: null }]);
    await loadSimilarMusicians(client, { ...self, instrument: null });
    expect(builders.length).toBe(1);
    expect(builders[0].ilike).not.toHaveBeenCalled();
  });

  it('does not query without a city', async () => {
    const { client } = mockClient([]);
    expect(await loadSimilarMusicians(client, { ...self, city: '  ' })).toEqual([]);
    expect(client.from).not.toHaveBeenCalled();
  });

  it('strips ilike wildcards from the instrument', async () => {
    const { client, builders } = mockClient([{ data: [row], error: null }]);
    await loadSimilarMusicians(client, { ...self, instrument: 'Gui%tar_ra' });
    expect(builders[0].ilike).toHaveBeenCalledWith('instrument', '%Guitarra%');
  });

  it('throws on a query error', async () => {
    const { client } = mockClient([{ data: null, error: { message: 'boom' } }]);
    await expectAsync(loadSimilarMusicians(client, self)).toBeRejected();
  });
});
