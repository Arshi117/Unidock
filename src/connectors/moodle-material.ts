import { load } from 'cheerio/slim';
import type { FolderFile, Part, Way, WeekFound } from '../core/material';
import { type Read, read, unread } from '../core/reading';
import { MOODLE_FILES, MOODLE_ORIGIN } from '../university/monash';

/**
 * Reads the page of a week, a text page and a folder. The structure of the
 * first two was seen at Monash on 2026-12-30; completion and folders are as in
 * Moodle's public source (4.5). What always holds:
 * - A page without the marks that must be there is `changed`, never empty.
 * - What a teacher wrote is taken over as it is and cleaned where it is shown.
 *   It is never searched for signs of Moodle, which it could imitate.
 * - A way of completion that is not surely known is `unknown`.
 */

/** Everything inside was written by a teacher. */
const WRITTEN = '.activity-altcontent, .summarytext';

type Page = ReturnType<typeof load>;

/** A parser that gives up on a page is a page we do not know. */
function careful<T>(html: string, parse: ($: Page) => Read<T>): Read<T> {
  try {
    return parse(load(html));
  } catch {
    return unread('changed');
  }
}

const number = (text: string | undefined) =>
  /^\d{1,15}$/.test(text ?? '') ? Number(text) : undefined;
const words = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The text as it stands there; empty when there is nothing in it to see. */
function textIn($: Page, place: ReturnType<Page>): string {
  const isSeen =
    words(place.clone().find('style, script').remove().end().text()) !== '' ||
    place.find('img, iframe, video, audio, object, embed, form, svg, canvas')
      .length > 0;
  return isSeen ? ($(place).html()?.trim() ?? '') : '';
}

/** Whether Moodle shows the item with nothing at all in it, not even a name. */
function isBlank($: Page, item: ReturnType<Page>): boolean {
  const grid = item.find('.activity-grid');
  return grid.length === 1 && grid.children().length === 0 && !textIn($, grid);
}

/** The files of a folder, by the addresses that Moodle gives them. */
function filesIn($: Page, tree: ReturnType<Page>): FolderFile[] {
  const files = new Map<string, FolderFile>();
  for (const way of tree.find('a[href]').toArray()) {
    const href = $(way).attr('href') ?? '';
    if (!URL.canParse(href, MOODLE_ORIGIN)) continue;
    const { href: link, pathname } = new URL(href, MOODLE_ORIGIN);
    // …/pluginfile.php/{place}/mod_folder/content/{n}/{folders…}/{file}
    const [, path] = /\/mod_folder\/content\/\d+\/(.+)$/.exec(pathname) ?? [];
    if (!path || !link.startsWith(MOODLE_FILES)) continue;
    const name = path
      .split('/')
      .map((one) => decodeURIComponent(one))
      .join(' / ');
    files.set(name, { name, link });
  }
  return [...files.values()];
}
const TREE = '[id^="folder_tree"]';

const ANY_COMPLETION =
  '[data-region="completion-info"], [data-region="completionrequirements"], [data-action="toggle-manual-completion"], .completion-dialog, .automatic-completion-conditions';

function wayOf($: Page, item: ReturnType<Page>): Way {
  const own = (selector: string) =>
    item
      .find(selector)
      .toArray()
      .filter((one) => $(one).closest(WRITTEN).length === 0);
  if (own(ANY_COMPLETION).length === 0) return 'none';
  const conditions = own('[role="listitem"]').map((one) =>
    words($(one).find('span').last().text()),
  );
  if (conditions.includes('View')) return 'viewing';
  return conditions.length === 0 &&
    own('button[data-action="toggle-manual-completion"]').length === 1
    ? 'manual'
    : 'unknown';
}

/** What stands on the page of one week, by the item it belongs to. */
export const readWeek = (html: string, week: number): Read<WeekFound> =>
  careful(html, ($) => {
    if (!$('body').hasClass('path-course-view')) return unread('changed');
    const isOwn = (one: Parameters<typeof $>[0]) =>
      $(one as never).closest(WRITTEN).length === 0;
    const sections = $('[data-for="section"][data-number]')
      .toArray()
      .filter(isOwn);
    if (!sections.some((one) => number($(one).attr('data-number')) === week))
      return unread('changed');

    const parts: Record<`moodle:${number}`, Part> = {};
    for (const one of $('[data-for="cmitem"][data-id]').toArray()) {
      const item = $(one);
      const id = number(item.attr('data-id'));
      if (!isOwn(one)) continue;
      if (!id) return unread('changed');
      const place = item.find('.activity-altcontent').first();
      const tree = place.find(TREE).first();
      const isFolder = item.hasClass('modtype_folder') && tree.length > 0;
      const text =
        place.length > 0 && !isFolder
          ? textIn($, place)
          : isBlank($, item)
            ? ''
            : undefined;
      parts[`moodle:${id}`] = {
        way: wayOf($, item),
        ...(text === undefined ? {} : { html: text }),
        ...(isFolder ? { files: filesIn($, tree) } : {}),
      };
    }

    const texts: Record<number, string> = {};
    for (const one of $('.summarytext').toArray()) {
      const place = $(one);
      if (place.parent().closest(WRITTEN).length > 0) continue;
      const at = place.closest('[data-for="section"]').attr('data-number');
      const text = textIn($, place);
      if (at !== undefined && text) texts[Number(at)] = text;
    }
    return read({ parts, texts });
  });

/** Whether this is the page of that item, and not one Moodle put instead. */
const isPageOf = ($: Page, module: string, cmid: number) =>
  $('body').hasClass(`path-mod-${module}`) &&
  $('body').hasClass(`cmid-${cmid}`);

/** The text of a text page. */
export const readTextPage = (
  html: string,
  cmid: number,
): Read<{ html: string }> =>
  careful(html, ($) => {
    const box = $('[role="main"] .generalbox').first();
    if (!isPageOf($, 'page', cmid) || box.length === 0)
      return unread('changed');
    return read({ html: textIn($, box) });
  });

/** The files in a folder, those of folders inside it with their path. */
export const readFolderPage = (
  html: string,
  cmid: number,
): Read<{ files: FolderFile[] }> =>
  careful(html, ($) => {
    const tree = $(`[role="main"] ${TREE}`).first();
    if (!isPageOf($, 'folder', cmid) || tree.length === 0)
      return unread('changed');
    return read({ files: filesIn($, tree) });
  });
