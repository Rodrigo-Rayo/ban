import { eventStartDate, shortEventDate } from './event-date';

describe('event-date', () => {
  it('writes the short Spanish date', () => {
    expect(shortEventDate('2027-04-03')).toBe('3 abr 2027');
    expect(shortEventDate('')).toBe('');
  });

  it('adds summer and winter offsets for peninsular Spain', () => {
    expect(eventStartDate('2027-07-03', '22:00:00', 'Madrid')).toBe('2027-07-03T22:00:00+02:00');
    expect(eventStartDate('2027-01-10', '21:30', 'Sevilla')).toBe('2027-01-10T21:30:00+01:00');
  });

  it('is one hour less in the Canaries', () => {
    expect(eventStartDate('2027-01-10', '21:30:00', 'Las Palmas')).toBe('2027-01-10T21:30:00+00:00');
    expect(eventStartDate('2027-07-10', '21:30:00', 'San Cristóbal de La Laguna')).toBe('2027-07-10T21:30:00+01:00');
  });

  it('leaves the bare date without a time', () => {
    expect(eventStartDate('2027-01-10', null, 'Madrid')).toBe('2027-01-10');
  });
});
