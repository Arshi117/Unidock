import type { Row } from '../core/deadlines';
import type { PointInTime } from '../core/time';
import type { Language } from './texts';

/** Day before month and "am/pm", as students in Australia and Malaysia write. */
const LOCALE: Record<Language, string> = { en: 'en-AU', 'zh-CN': 'zh-CN' };

/** Writes points in time in one zone. The only place that applies a zone. */
export function dateWriter(language: Language, timeZone: string) {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(LOCALE[language], { ...options, timeZone });
  const full = format({
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'longGeneric',
  });
  const month = format({ month: 'long', year: 'numeric' });
  return {
    /** Date, time and the name of the zone (P-16). */
    full: (at: PointInTime) => full.format(at),
    month: (at: PointInTime) => month.format(at),
  };
}

export type DateWriter = ReturnType<typeof dateWriter>;

/** The rows under the month they fall in, in the order they came. */
export function byMonth(rows: readonly Row[], write: DateWriter) {
  const months = new Map<string, Row[]>();
  for (const row of rows) {
    const name = write.month(row.at);
    const there = months.get(name);
    if (there) there.push(row);
    else months.set(name, [row]);
  }
  return [...months].map(([name, inMonth]) => ({ name, rows: inMonth }));
}
