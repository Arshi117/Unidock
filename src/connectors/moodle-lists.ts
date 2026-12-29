import { load } from 'cheerio/slim';
import { type Read, read, unread } from '../core/reading';
import { atClockTime, type PointInTime } from '../core/time';

/** The two kinds of activity that have a list of their own in each unit. */
export type ListKind = 'assign' | 'quiz';

/** One line of a list. `cmid` is Moodle's number of the activity's page. */
export type Line = Readonly<{
  cmid: number;
  name: string;
  /** A date, none set, or a text that is not understood. */
  date: PointInTime | 'none' | 'unreadable';
  progress?: 'submitted' | 'draft' | 'attempted';
  /** Moodle says in words that nothing was submitted. */
  nothingSubmitted?: boolean;
}>;

/**
 * The headings a list must have, in the words of Moodle in English. In another
 * language they are missing, and the list counts as unreadable (D-07).
 */
const HEADINGS = {
  assign: { name: 'Assignments', date: 'Due date', state: 'Submission' },
  quiz: { name: 'Name', date: 'Quiz closes', state: 'Grade' },
} as const;
const NO_DATE = { assign: '-', quiz: 'No close date' } as const;

const WEEKDAYS =
  'Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split(' ');
const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const DATE =
  /^([A-Z][a-z]+), (\d{1,2}) ([A-Z][a-z]+) (\d{4}), (\d{1,2}):(\d{2}) ([AP]M)$/;

/**
 * A date as Moodle writes it on its pages, "Friday, 6 November 2026, 11:55 PM".
 * It says no zone; it is the one of the account (E8). The weekday must fit, so
 * that another way of writing dates is noticed and not misread.
 */
export function readPageDate(
  text: string,
  zone: string,
): PointInTime | undefined {
  const [, weekday, day, monthName, year, hour, minute, half] =
    DATE.exec(text) ?? [];
  const month = MONTHS.indexOf(monthName ?? '') + 1;
  const hours = Number(hour);
  if (!weekday || month === 0 || hours < 1 || hours > 12) return undefined;
  const date = { year: Number(year), month, day: Number(day) };
  const at = atClockTime(
    {
      ...date,
      hour: (hours % 12) + (half === 'PM' ? 12 : 0),
      minute: Number(minute),
    },
    zone,
  );
  if (at === undefined) return undefined;
  const { dayOfWeek } = Temporal.PlainDate.from(date);
  return WEEKDAYS[dayOfWeek - 1] === weekday ? at : undefined;
}

const ASSIGNMENT_STATES: Record<
  string,
  Pick<Line, 'progress' | 'nothingSubmitted'>
> = {
  'Submitted for grading': { progress: 'submitted' },
  'Draft (not submitted)': { progress: 'draft' },
  'No submission': { nothingSubmitted: true },
};

const words = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * The list of a unit's assignments or quizzes. A page without the table is
 * "changed", also when the unit has none: the caller asks only for lists that
 * must have something in them.
 */
export function readList(
  html: string,
  kind: ListKind,
  zone: string | undefined,
): Read<Line[]> {
  try {
    return readTable(html, kind, zone);
  } catch {
    // A page nested so deeply that the parser gives up.
    return unread('changed');
  }
}

function readTable(
  html: string,
  kind: ListKind,
  zone: string | undefined,
): Read<Line[]> {
  const $ = load(html);
  const wanted = HEADINGS[kind];
  for (const table of $('table.generaltable').toArray()) {
    const headings = $(table)
      .find('thead th')
      .toArray()
      .map((heading) => words($(heading).text()));
    const nameAt = headings.indexOf(wanted.name);
    const dateAt = headings.indexOf(wanted.date);
    const stateAt = headings.indexOf(wanted.state);
    if (nameAt < 0 || dateAt < 0) continue;
    // Quizzes have no marks for somebody who may not attempt them any more.
    if (kind === 'assign' && stateAt < 0) continue;

    const lines: Line[] = [];
    for (const row of $(table).find('tbody tr').toArray()) {
      const cells = $(row).children('td').toArray();
      // The rule between two sections.
      if (cells.length === 1 && $(cells[0]).attr('colspan')) continue;
      if (cells.length !== headings.length) return unread('changed');
      const cell = (i: number) => words($(cells[i]).text());

      const cmid = pageNumber($(cells[nameAt]).find('a').attr('href'), kind);
      if (!cmid) return unread('changed');
      const written = cell(dateAt);
      const state = stateAt < 0 ? '' : cell(stateAt);
      lines.push({
        cmid,
        name: cell(nameAt),
        date:
          written === NO_DATE[kind]
            ? 'none'
            : ((zone ? readPageDate(written, zone) : undefined) ??
              'unreadable'),
        ...(kind === 'assign'
          ? ASSIGNMENT_STATES[state]
          : state !== ''
            ? { progress: 'attempted' as const }
            : {}),
      });
    }
    return read(lines);
  }
  return unread('changed');
}

/** The number in a link to an activity, "/mod/quiz/view.php?id=12" or shorter. */
export function pageNumber(
  link: string | undefined,
  kind: string | undefined,
): number | undefined {
  if (!link || !kind || !/^[a-z][a-z0-9_]*$/.test(kind)) return undefined;
  const base = `https://moodle.invalid/mod/${kind}/index.php`;
  const url = URL.canParse(link, base) ? new URL(link, base) : undefined;
  if (url?.pathname !== `/mod/${kind}/view.php`) return undefined;
  const id = url.searchParams.get('id') ?? '';
  return /^[1-9]\d{0,14}$/.test(id) ? Number(id) : undefined;
}
