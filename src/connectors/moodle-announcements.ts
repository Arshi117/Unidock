import { load } from 'cheerio/slim';
import * as v from 'valibot';
import type { Forum, Found, NewsLine } from '../core/announcements';
import { type Read, read, unread } from '../core/reading';
import { fromUnixSeconds } from '../core/time';
import { moodleUnit } from '../core/units';
import { MOODLE_ORIGIN } from '../university/monash';

/**
 * Finds the announcement forum of a unit and reads it. Other forums hold what
 * students write, which is never read (N-05). What always holds:
 * - A forum is opened only when it is the one forum of the unit that has every
 *   sign of the announcement forum, and when Moodle keeps no completion of it,
 *   because opening could tick it (P-15 rule 4).
 * - The opened page says of which kind the forum is. Nothing else is taken from
 *   the page of another kind (owner, 2026-12-27: "打开后再核对").
 */

/** A forum as it stands in the contents of a unit, open to the student. */
export type ForumEntry = Readonly<{
  cmid: number;
  name: string;
  /** 0 is the part on top of the unit. Missing when Moodle does not say. */
  section?: number;
  /** Moodle keeps its completion, so opening it may tick it. */
  isTracked: boolean;
}>;

const words = (text: string) => text.replace(/\s+/g, ' ').trim();

/** A parser that gives up on a page is a page we do not know. */
function careful<T>(parse: () => Read<T>): Read<T> {
  try {
    return parse();
  } catch {
    return unread('changed');
  }
}

const number = (text: string | null | undefined) =>
  /^[1-9]\d{0,14}$/.test(text ?? '') ? Number(text) : undefined;

/** The number in "view.php?f=12", the way this page links to a forum. */
function forumNumber(link: string | undefined): number | undefined {
  const base = `${MOODLE_ORIGIN}/mod/forum/index.php`;
  const url =
    link && URL.canParse(link, base) ? new URL(link, base) : undefined;
  return url?.origin === MOODLE_ORIGIN && url.pathname === '/mod/forum/view.php'
    ? number(url.searchParams.get('f'))
    : undefined;
}

/**
 * Which forum of a unit holds the announcements, from the page that lists its
 * forums and opens none. In Moodle's source the table "General forums" has the
 * announcement forum, wherever it stands, and every other forum of the part on
 * top. There a second sign is needed: nobody can end the subscription to it.
 */
export const findForum = (
  html: string,
  unitId: number,
  entries: readonly ForumEntry[],
): Read<Forum> =>
  careful<Forum>(() => {
    const $ = load(html);
    if ($('body').attr('id') !== 'page-mod-forum-index')
      return unread('changed');
    const unsure: Forum = {
      at: 'elsewhere',
      path: `/mod/forum/index.php?id=${unitId}`,
    };
    // A description can hold a table of its own.
    const tables = $('table.generaltable')
      .toArray()
      .filter((table) => $(table).parents('table').length === 0)
      .map((table) => ({
        titles: $(table)
          .children('thead')
          .find('th')
          .toArray()
          .map((title) => words($(title).text())),
        rows: $(table).children('tbody').children('tr').toArray(),
      }));
    // Moodle lists none, although the unit has some: they are not for us.
    if (tables.length === 0) return read(unsure);
    if (tables.some(({ titles }) => !titles.includes('Forum')))
      return unread('changed');
    // The table of the other forums begins with the part they stand in.
    const [general, ...others] = tables.filter(
      ({ titles }) => titles[0] === 'Forum',
    );
    if (!general) return read({ at: 'nowhere' });
    if (others.length > 0) return read(unsure);

    const subscribedAt = general.titles.indexOf('Subscribed');
    const unreadAt = general.titles.indexOf('Unread posts');
    const rows = [];
    for (const row of general.rows) {
      const cells = $(row).children('td').toArray();
      if (cells.length !== general.titles.length) return unread('changed');
      const id = forumNumber($(cells[0]).find('a').attr('href'));
      const name = words($(cells[0]).text());
      const same = entries.filter((entry) => words(entry.name) === name);
      if (!id) return unread('changed');
      const subscribed = $(cells[subscribedAt]);
      rows.push({
        id,
        name,
        same,
        isBelow:
          same.length > 0 && same.every(({ section = 0 }) => section > 0),
        isForced:
          subscribedAt > 0 &&
          words(subscribed.text()) === 'Yes' &&
          subscribed.find('form, a, button, input').length === 0,
        tracked: unreadAt > 0 && /^\d+$/.test(words($(cells[unreadAt]).text())),
      });
    }
    if (rows.length > 0 && rows.every(({ same }) => same.length === 0))
      return unread('changed');
    const below = rows.filter((row) => row.isBelow);
    const [only, ...more] =
      below.length > 0 ? below : rows.filter((row) => row.isForced);
    if (!only || more.length > 0) return read(unsure);
    const [entry] = only.same;
    // Not named in the unit, so nobody knows what opening it does.
    if (!entry) return read(unsure);
    if (only.same.some((one) => one.isTracked))
      return read({
        at: 'elsewhere',
        name: only.name,
        path:
          only.same.length === 1
            ? `/mod/forum/view.php?id=${entry.cmid}`
            : unsure.path,
      });
    return read({ at: 'forum', id: only.id, tracked: only.tracked });
  });

export type ForumPage = Readonly<{ lines: NewsLine[]; more: boolean }>;

/** One page of the list, or `otherKind` when it is no announcement forum. */
export const readForumPage = (
  html: string,
  forum: Readonly<{ id: number; tracked: boolean }>,
  pageNumber: number,
): Read<ForumPage | 'otherKind'> =>
  careful<ForumPage | 'otherKind'>(() => {
    const $ = load(html);
    const kinds = ($('body').attr('class') ?? '')
      .split(/\s+/)
      .filter((name) => name.startsWith('forumtype-'));
    if (kinds.length !== 1) return unread('changed');
    if (kinds[0] !== 'forumtype-news') return read('otherKind');

    const lines: NewsLine[] = [];
    for (const row of $('tr[data-discussionid]').toArray()) {
      const line = $(row);
      const id = number(line.attr('data-discussionid'));
      const link = line.find('a[href*="/mod/forum/discuss.php"]').first();
      // Moodle leaves it empty (4.5, seen 2026-12-27). Another one is not ours.
      const itsForum = line.attr('data-forumid') || String(forum.id);
      const times = line
        .find('time[data-timestamp]')
        .toArray()
        .map((time) => $(time).attr('data-timestamp'));
      if (
        !id ||
        number(itsForum) !== forum.id ||
        link.length === 0 ||
        times.length === 0
      )
        return unread('changed');
      lines.push({
        id,
        line: JSON.stringify([
          link.attr('title') || words(link.text()),
          ...times,
          line.hasClass('hasunread'),
          forum.tracked,
        ]),
      });
    }
    // Moodle says in a box of its own that there are none.
    if (lines.length === 0 && $('.forumnodiscuss').length === 0)
      return unread('changed');
    const more = $('.pagination a[href], .paging a[href]')
      .toArray()
      .some((link) => {
        const href = $(link).attr('href') ?? '';
        const url = URL.canParse(href, MOODLE_ORIGIN)
          ? new URL(href, MOODLE_ORIGIN)
          : undefined;
        return Number(url?.searchParams.get('p') ?? 0) > pageNumber;
      });
    return read({ lines, more });
  });

const Id = v.pipe(v.number(), v.integer(), v.minValue(1));
const Seconds = v.pipe(
  v.number(),
  v.transform((seconds) => fromUnixSeconds(seconds)),
  v.custom<NonNullable<ReturnType<typeof fromUnixSeconds>>>(
    (at) => at !== undefined,
  ),
);
const Posts = v.object({
  posts: v.array(v.looseObject({ id: Id, hasparent: v.boolean() })),
});
/** Only the announcement itself. Who wrote it is not taken over. */
const Post = v.object({
  discussionid: Id,
  subject: v.string(),
  message: v.string(),
  timecreated: Seconds,
  timemodified: Seconds,
  unread: v.nullish(v.boolean()),
  isdeleted: v.literal(false),
  attachments: v.array(v.object({ filename: v.string() })),
});

const escaped = (text: string) =>
  text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
/** The page writes a line for it, with the way to Moodle (P-14). */
const part = (kind: string, name = '') =>
  `<object type="${kind}" title="${escaped(name)}"></object>`;

/** The text of an announcement, from the call that marks nothing read (E7). */
export function readPost(
  answer: Read<unknown>,
  unitId: number,
  { id, line }: NewsLine,
  tracked: boolean,
): Read<Found> {
  if (!answer.ok) return answer;
  const parsed = v.safeParse(Posts, answer.value);
  if (!parsed.success) return unread('changed');
  const firsts = parsed.output.posts.filter((post) => !post.hasparent);
  const first = v.safeParse(Post, firsts[0]);
  if (firsts.length !== 1 || !first.success) return unread('changed');
  const post = first.output;
  if (post.discussionid !== id) return unread('changed');
  const html = [
    post.message,
    ...post.attachments.map(({ filename }) => part('file', filename)),
    // Replies are not read, but nothing vanishes.
    ...(parsed.output.posts.length > 1 ? [part('other')] : []),
  ].join('');
  return read({
    id: `moodle:${id}`,
    unit: moodleUnit(unitId),
    title: words(load(post.subject).text()),
    html,
    postedAt: post.timecreated,
    changedAt: post.timemodified,
    link: `${MOODLE_ORIGIN}/mod/forum/discuss.php?d=${id}`,
    line,
    ...(tracked && typeof post.unread === 'boolean'
      ? { read: !post.unread }
      : {}),
  });
}
