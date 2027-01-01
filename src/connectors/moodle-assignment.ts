import { load } from 'cheerio/slim';
import { type Read, read, unread } from '../core/reading';
import type { PointInTime } from '../core/time';
import { readPageDate } from './moodle-lists';

const words = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * When an assignment was graded, from its own page (D-12). Nothing else of the
 * page is given back: neither who graded it nor what the student handed in.
 *
 * Empty when the page names no time, or none that can be read: no time is made
 * up (P-13).
 */
export function readGradedAt(
  html: string,
  cmid: number,
  zone: string | undefined,
): Read<{ at?: PointInTime }> {
  try {
    const $ = load(html);
    const body = $('body');
    if (!body.hasClass('path-mod-assign') || !body.hasClass(`cmid-${cmid}`))
      return unread('changed');
    const row = $('.feedback .feedbacktable tr')
      .toArray()
      // What the teacher wrote stands in the same table and can hold one too.
      .filter((one) => $(one).parents('table').length === 1)
      .find(
        (one) => words($(one).children('th').first().text()) === 'Graded on',
      );
    const written = row && words($(row).children('td').first().text());
    const at = written && zone ? readPageDate(written, zone) : undefined;
    return read(at === undefined ? {} : { at });
  } catch {
    // A page nested so deeply that the parser gives up.
    return unread('changed');
  }
}
