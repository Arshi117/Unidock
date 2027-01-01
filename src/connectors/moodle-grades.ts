import { load } from 'cheerio/slim';
import type { GradeItem } from '../core/grades';
import { type Read, read, unread } from '../core/reading';
import { pageNumber } from './moodle-lists';

/**
 * The headings the grade page must have, in the words of Moodle in English. In
 * another language they are missing, and the page counts as unreadable (D-07).
 */
const HEADINGS = {
  item: 'Grade item',
  mark: 'Grade',
  range: 'Range',
  feedback: 'Feedback',
} as const;

const DIGITS = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?`;
/** "7.50", "1,250.00", "85.00 %" or "85.00 (HD)". */
const NUMBER = new RegExp(String.raw`^(${DIGITS})( ?%| \(.*\))?$`);
/** "0–100", with the lowest mark before the highest one. */
const RANGE = new RegExp(`^(-?(?:${DIGITS}))[–-](${DIGITS})$`);
const toNumber = (written: string | undefined) =>
  written === undefined ? undefined : Number(written.replaceAll(',', ''));

const words = (text: string) => text.replace(/\s+/g, ' ').trim();

/** What the grade page of a unit says. */
export type GradePage = Readonly<{
  /**
   * Which activities have a mark above 0, by the number of their page on Moodle
   * (P-26). 0, "-" and a mark in letters are none: missing work can be given 0
   * by itself, and a letter can mean "failed".
   */
  marked: ReadonlySet<number>;
  /**
   * Every item, in Moodle's order. Missing when the page has the marks, but not
   * the signs that say which item is which: then none of it is shown.
   */
  items?: readonly GradeItem[];
}>;

export function readGrades(html: string): Read<GradePage> {
  try {
    return readTable(html);
  } catch {
    // A page nested so deeply that the parser gives up.
    return unread('changed');
  }
}

function readTable(html: string): Read<GradePage> {
  const $ = load(html);
  const table = $('table.user-grade').first();
  // Cells that span several rows and columns make their position worthless, so
  // the heading gives the name of the column that its cells carry.
  const column = (title: string) =>
    table
      .find('thead th')
      .toArray()
      .filter((heading) => words($(heading).text()) === title)
      .flatMap((heading) => ($(heading).attr('class') ?? '').split(/\s+/))
      .find((name) => /^column-[a-z]+$/.test(name));
  const itemColumn = column(HEADINGS.item);
  const markColumn = column(HEADINGS.mark);
  const rangeColumn = column(HEADINGS.range);
  const feedbackColumn = column(HEADINGS.feedback);
  if (!itemColumn || !markColumn) return unread('changed');

  const marked = new Set<number>();
  const items: GradeItem[] = [];
  /** Every group by the sign that the cells of its items carry. */
  const groups = new Map<string, GradeItem['group']>();
  let isKnown = true;
  for (const row of table.find('tbody tr').toArray()) {
    const title = $(row).find(`.${itemColumn}`).first();
    // The line at the left of a group, or an item that is hidden.
    if (title.length === 0) continue;
    const sign = title.attr('id') ?? '';
    if (title.hasClass('category')) {
      const [, id] = /^cat_(\d+)_\d+$/.exec(sign) ?? [];
      // The outermost one is the unit itself.
      groups.set(
        sign,
        title.hasClass('level1') || !id
          ? undefined
          : { id: Number(id), name: words(title.text()) },
      );
      continue;
    }
    // Moodle's own sums of a group and of the unit (P-23).
    if (title.find('.categoryitem, .courseitem').length > 0) continue;

    const cell = $(row).find(`td.${markColumn}`).first();
    const shown = cell.clone();
    // A menu beside the mark, which some units have.
    shown.find('.action-menu, .dropdown, button').remove();
    const written = words(shown.text());
    const [, digits, more = ''] = NUMBER.exec(written) ?? [];
    const number = toNumber(digits);

    const link = title.find('a[href*="/mod/"]').attr('href');
    const module = /\/mod\/([a-z0-9_]+)\//.exec(link ?? '')?.[1];
    const cmid = pageNumber(link, module);
    if (cmid && number !== undefined && number > 0) marked.add(cmid);

    const [, id] = /^row_(\d+)_\d+$/.exec(sign) ?? [];
    const name = words(title.find('.rowtitle').first().text());
    const group = (cell.attr('headers') ?? '')
      .split(/\s+/)
      .find((one) => groups.has(one));
    if (!id || !name || group === undefined) {
      isKnown = false;
      continue;
    }
    const [, lowest, highest] =
      RANGE.exec(
        words($(row).find(`td.${rangeColumn}`).first().text()).replaceAll(
          ' ',
          '',
        ),
      ) ?? [];
    const max = toNumber(highest);
    const min = toNumber(lowest) ?? 0;
    const points = !more.includes('%')
      ? number
      : number === undefined || max === undefined
        ? undefined
        : min + (number / 100) * (max - min);
    const comment = $(row).find(`td.${feedbackColumn}`).first();
    const hasComment =
      words(comment.text()) !== '' || comment.find('img').length > 0;
    const feedback = hasComment ? comment.html()?.trim() : undefined;
    const inGroup = groups.get(group);
    // Instead of a mark it can show when work was handed in, or an error.
    const isMark =
      written !== '' &&
      written !== '-' &&
      !cell.is('.datesubmitted, .gradingerror');
    items.push({
      id: Number(id),
      name,
      ...(module && cmid ? { module, cmid } : {}),
      ...(inGroup ? { group: inGroup } : {}),
      ...(isMark ? { mark: written } : {}),
      ...(isMark && points !== undefined ? { points } : {}),
      ...(max === undefined ? {} : { max }),
      ...(feedback ? { feedback } : {}),
    });
  }
  return read({ marked, ...(isKnown ? { items } : {}) });
}
