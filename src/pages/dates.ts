import type { Language } from '../core/settings';
import { clockTime, daysFrom, type PointInTime, weeksFrom } from '../core/time';
import { fill, type Texts, texts } from './texts';

/** Day before month, as students in Australia and Malaysia write. */
const LOCALE: Record<Language, string> = { en: 'en-AU', 'zh-CN': 'zh-CN' };

type Words = Readonly<{ weekday: string; month: string; day: number }>;

/** How each language puts a date together from its words. */
const FORM: Record<
  Language,
  Readonly<{
    day: (words: Words) => string;
    weekday: (words: Words) => string;
    both: (words: Words) => string;
    year: (date: string, year: number) => string;
  }>
> = {
  en: {
    day: ({ day, month }) => `${day} ${month}`,
    weekday: ({ weekday, day }) => `${weekday} ${day}`,
    both: ({ weekday, day, month }) => `${weekday} ${day} ${month}`,
    year: (date, year) => `${date} ${year}`,
  },
  'zh-CN': {
    day: ({ day, month }) => `${month}${day}日`,
    weekday: ({ weekday, day }) => `${weekday} ${day}日`,
    both: ({ weekday, day, month }) => `${month}${day}日 ${weekday}`,
    year: (date, year) => `${year}年${date}`,
  },
};

/**
 * Chrome and Edge have no Chinese names for cities and leave them in English:
 * these are the ones a student of Monash is likely to meet.
 */
const CITIES: Readonly<Record<string, string>> = {
  Melbourne: '墨尔本',
  Sydney: '悉尼',
  Brisbane: '布里斯班',
  Adelaide: '阿德莱德',
  Perth: '珀斯',
  Jakarta: '雅加达',
};

/** What people call the zone, such as "Melbourne time". */
export function zoneName(
  language: Language,
  timeZone: string,
  now: PointInTime,
) {
  // Only plain English names zones by their city; "en-AU" says "AEDT".
  const name = new Intl.DateTimeFormat(language, {
    timeZone,
    timeZoneName: 'shortGeneric',
  })
    .formatToParts(now)
    .find(({ type }) => type === 'timeZoneName')?.value;
  return (name ?? timeZone)
    .replace(/ Time$/, ' time')
    .replace(/^([\w ]+)时间$/, (_, city) =>
      Object.hasOwn(CITIES, city) ? `${CITIES[city]}时间` : `${city} 时间`,
    );
}

/** Writes points in time in one zone. The only place that applies a zone. */
export function dateWriter(
  language: Language,
  { timeZone, named }: { timeZone: string; named: boolean },
  now: PointInTime,
) {
  const t: Texts = texts[language];
  const form = FORM[language];
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(LOCALE[language], { ...options, timeZone });
  const weekday = format({ weekday: 'short' });
  const month = format({ month: 'short' });
  const title = format({ weekday: 'long', day: 'numeric', month: 'long' });
  const wholeMonth = format({ month: 'long', year: 'numeric' });
  const ago = new Intl.RelativeTimeFormat(LOCALE[language], { style: 'short' });

  const zone = zoneName(language, timeZone, now);
  const tail = named ? fill(t.inZone, { zone }) : '';
  const thisYear = clockTime(now, timeZone).year;
  const days = (at: PointInTime) => daysFrom(now, at, timeZone);
  const words = (at: PointInTime): Words => ({
    weekday: weekday.format(at),
    month: month.format(at),
    day: clockTime(at, timeZone).day,
  });
  /** The year only when it is another one. */
  const withYear = (at: PointInTime, date: string) => {
    const { year } = clockTime(at, timeZone);
    return year === thisYear ? date : form.year(date, year);
  };
  const clock = (at: PointInTime) => {
    const { hour, minute } = clockTime(at, timeZone);
    return [hour, minute].map((n) => String(n).padStart(2, '0')).join(':');
  };
  const nearWord = (at: PointInTime) =>
    ({ '-1': t.yesterday, 0: t.today, 1: t.tomorrow })[days(at)];

  const shortDay = (at: PointInTime) => {
    const away = days(at);
    if (Math.abs(away) >= 7) return withYear(at, form.day(words(at)));
    return away < 0
      ? words(at).weekday
      : away === 0
        ? t.today
        : form.weekday(words(at));
  };

  return {
    /** The name of the zone. */
    zone,
    /** Whether each time says its zone. */
    named,
    clock,
    /** "Wednesday 14 October" */
    title: (at: PointInTime) => title.format(at),
    /** "October 2026" */
    month: (at: PointInTime) => wholeMonth.format(at),
    /** "Today", "Tomorrow", "Fri 16" */
    near: (at: PointInTime) => nearWord(at) ?? form.weekday(words(at)),
    /** "Wed 21" within this week and the next, then "26 Oct" */
    day: (at: PointInTime) => {
      const week = weeksFrom(now, at, timeZone);
      return week === 0 || week === 1
        ? form.weekday(words(at))
        : withYear(at, form.day(words(at)));
    },
    /** The date of `dayAndTime` alone: "Tue", "26 Sept" */
    shortDay,
    /** "Tue 23:55" for the days around now, then "26 Sept 23:55" */
    dayAndTime: (at: PointInTime) => `${shortDay(at)} ${clock(at)}${tail}`,
    /** "Fri 23 Oct" */
    date: (at: PointInTime) => withYear(at, form.both(words(at))),
    /** "Wed 14 Oct, 23:55", for a clock beside the one shown */
    plain: (at: PointInTime) =>
      `${withYear(at, form.both(words(at)))}${t.comma}${clock(at)}`,
    /** "Today, Wed 14 Oct, 23:55" */
    full: (at: PointInTime) => {
      const word = days(at) >= 0 ? nearWord(at) : undefined;
      const date = withYear(at, form.both(words(at)));
      return `${word ? `${word}${t.comma}` : ''}${date}${t.comma}${clock(at)}${tail}`;
    },
    /** "09:38", "yesterday 21:14", "Fri 9 Oct 21:14" */
    since: (at: PointInTime) => {
      const date = withYear(at, form.both(words(at)));
      const day =
        days(at) === 0
          ? ''
          : `${days(at) === -1 ? t.yesterday.toLowerCase() : date} `;
      return `${day}${clock(at)}${tail}`;
    },
    /** "3 min. ago", which is right on every clock (P-16) */
    ago: (at: PointInTime) => {
      const minutes = Math.max(0, Math.floor((now - at) / 60_000));
      if (minutes === 0) return t.justNow;
      if (minutes < 60) return ago.format(-minutes, 'minute');
      if (minutes < 48 * 60)
        return ago.format(-Math.floor(minutes / 60), 'hour');
      return ago.format(-Math.floor(minutes / 60 / 24), 'day');
    },
    /** "14 hours left" */
    left: (at: PointInTime) => {
      const minutes = Math.max(1, Math.floor((at - now) / 60_000));
      const hours = Math.floor(minutes / 60);
      if (minutes < 60)
        return minutes === 1
          ? t.minuteLeft
          : fill(t.minutesLeft, { n: minutes });
      if (hours < 48)
        return hours === 1 ? t.hourLeft : fill(t.hoursLeft, { n: hours });
      return fill(t.daysLeft, { n: days(at) });
    },
  };
}

export type DateWriter = ReturnType<typeof dateWriter>;
