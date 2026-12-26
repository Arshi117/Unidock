import type { Row } from '../core/deadlines';
import { clocksDiffer, type PointInTime } from '../core/time';
import type { Language } from './texts';

/** Day before month and "am/pm", as students in Australia and Malaysia write. */
const LOCALE: Record<Language, string> = { en: 'en-AU', 'zh-CN': 'zh-CN' };

/**
 * The zone to write times in: the one of the Moodle account, or the computer's
 * while that is not known. It is named beside each time when the computer shows
 * another time, or when Moodle's zone is not known (P-16).
 */
export function zoneShown(
  moodle: string | undefined,
  computer: string,
  now: PointInTime,
) {
  return {
    timeZone: moodle ?? computer,
    named: moodle === undefined || clocksDiffer(moodle, computer, now),
  };
}

/** Writes points in time in one zone. The only place that applies a zone. */
export function dateWriter(
  language: Language,
  { timeZone, named }: { timeZone: string; named: boolean },
) {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(LOCALE[language], { ...options, timeZone });
  const full = format({
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    ...(named ? { timeZoneName: 'longGeneric' } : {}),
  });
  const month = format({ month: 'long', year: 'numeric' });
  return {
    /** Date and time, with the name of the zone when that is needed. */
    full: (at: PointInTime) => full.format(at),
    month: (at: PointInTime) => month.format(at),
  };
}

export type DateWriter = ReturnType<typeof dateWriter>;

/** Rows with a date under the month they fall in, in the order they came. */
export function byMonth(rows: readonly Row[], write: DateWriter) {
  const months = new Map<string, Row[]>();
  for (const row of rows) {
    const [first] = row.dates;
    if (first === undefined) continue;
    const name = write.month(first);
    const there = months.get(name);
    if (there) there.push(row);
    else months.set(name, [row]);
  }
  return [...months].map(([name, inMonth]) => ({ name, rows: inMonth }));
}

/** What is still to come, soonest first, and what is past, latest first. */
export function aroundNow(rows: readonly Row[], now: PointInTime) {
  const isPast = (row: Row) => (row.dates[0] ?? now) < now;
  return {
    coming: rows.filter((row) => !isPast(row)),
    past: rows.filter(isPast).reverse(),
  };
}
