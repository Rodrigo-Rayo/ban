// Event dates as the crawler pages write them (api/share.js keeps the same rules): keep both in sync.

const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const CANARY = /palmas|tenerife|canarias|laguna|arrecife|lanzarote|fuerteventura|puerto del rosario|telde|arona|adeje|maspalomas|orotava|gomera|hierro/i;

/** '2027-04-03' → '3 abr 2027'; '' when the date is not ISO. */
export function shortEventDate(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${+m[3]} ${SHORT_MONTHS[+m[2] - 1]} ${m[1]}` : '';
}

/**
 * '2027-04-03' + '22:00:00' → '2027-04-03T22:00:00+02:00': Spain's time that day (summer or
 * winter), one hour less in the Canaries. Without a time, the bare date.
 */
export function eventStartDate(date: string, time?: string | null, city?: string | null): string {
  const t = /^(\d{2}):(\d{2})/.exec(time || '');
  if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return date;
  const madridHourAtNoonUtc = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' })
    .format(new Date(`${date}T12:00:00Z`));
  const offset = madridHourAtNoonUtc - 12 - (CANARY.test(city || '') ? 1 : 0);
  return `${date}T${t[1]}:${t[2]}:00+0${offset}:00`;
}
