import { load } from 'cheerio/slim';
import { type Read, read, unread } from '../core/reading';
import { pageNumber } from './moodle-lists';

/**
 * The headings the grade page must have, in the words of Moodle in English. In
 * another language they are missing, and the page counts as unreadable (D-07).
 */
const HEADINGS = { item: 'Grade item', mark: 'Grade' } as const;

/** "7.50", "1,250.00", "85.00 %" or "85.00 (HD)". */
const NUMBER = /^(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?: ?%| \(.*\))?$/;

const words = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * Which activities of a unit have a mark above 0, by the number of their page
 * on Moodle (P-26). The marks themselves go no further than this function. 0,
 * "-" and a mark in letters are none: missing work can be given 0 by itself,
 * and a letter can mean "failed".
 */
export function readMarks(html: string): Read<Set<number>> {
  try {
    return readTable(html);
  } catch {
    // A page nested so deeply that the parser gives up.
    return unread('changed');
  }
}

function readTable(html: string): Read<Set<number>> {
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
  if (!itemColumn || !markColumn) return unread('changed');

  const marked = new Set<number>();
  for (const row of table.find('tbody tr').toArray()) {
    const link = $(row).find(`.${itemColumn} a[href*="/mod/"]`).attr('href');
    const cmid = pageNumber(
      link,
      /\/mod\/([a-z0-9_]+)\//.exec(link ?? '')?.[1],
    );
    if (!cmid) continue;
    const cell = $(row).find(`td.${markColumn}`).first().clone();
    // A menu beside the mark, which some units have.
    cell.find('.action-menu, .dropdown, button').remove();
    const [, mark] = NUMBER.exec(words(cell.text())) ?? [];
    if (Number(mark?.replaceAll(',', '')) > 0) marked.add(cmid);
  }
  return read(marked);
}
