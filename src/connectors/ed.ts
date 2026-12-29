import { load } from 'cheerio/slim';
import * as v from 'valibot';
import type { Announcement } from '../core/announcements';
import { type Read, type Reason, read, unread } from '../core/reading';
import { type PointInTime, pointInTime } from '../core/time';
import { type EdCourse, edUnit } from '../core/units';
import { ED_START, unitCode } from '../university/monash';
import {
  type Answer,
  type EdRequest,
  type Gate,
  THREADS_AT_ONCE,
} from './gate';

/** Who is signed in to Ed, and all courses, archived ones included. */
export type EdAccount = Readonly<{ accountId: number; courses: EdCourse[] }>;

/** The staff announcements of one course. */
export type EdAnnouncements = Readonly<{
  announcements: Announcement[];
  /** False when the list was cut off before its end. */
  complete: boolean;
}>;

export interface Ed {
  account(token: string): Promise<Read<EdAccount>>;
  announcements(
    token: string,
    courseId: number,
  ): Promise<Read<EdAnnouncements>>;
}

const Ends = v.object({ exp: v.pipe(v.number(), v.finite(), v.minValue(1)) });

/**
 * When a sign-in ends, which it says itself in its middle part (E4). Nothing
 * else of it is looked at. Undefined when that cannot be read.
 */
export function signInEnds(token: string): PointInTime | undefined {
  const [, middle = ''] = token.split('.');
  try {
    const written = atob(middle.replaceAll('-', '+').replaceAll('_', '/'));
    const parsed = v.safeParse(Ends, JSON.parse(written));
    return parsed.success ? pointInTime(parsed.output.exp * 1000) : undefined;
  } catch {
    return undefined;
  }
}

/** No list is followed further than this. */
const MOST_PARTS = 20;

export const createEd = (gate: Gate<EdRequest>): Ed => ({
  account: async (token) => readAccount(await gate({ ed: 'account', token })),
  announcements: async (token, courseId) => {
    const found = new Map<string, Announcement>();
    const seen = new Set<number>();
    let sortKey = '';
    for (let part = 0; part < MOST_PARTS; part += 1) {
      const answer = await gate({
        ed: 'staffThreads',
        token,
        courseId,
        offset: part * THREADS_AT_ONCE,
        ...(sortKey ? { sortKey } : {}),
      });
      const threads = readThreads(answer, courseId);
      if (!threads.ok) return threads;
      const { ids, announcements } = threads.value;
      // Threads were added meanwhile, or Ed gave the same part again.
      const moved = sortKey !== '' && threads.value.sortKey !== sortKey;
      if (
        moved ||
        (part > 0 && ids.length > 0 && ids.every((id) => seen.has(id)))
      )
        break;
      for (const id of ids) seen.add(id);
      for (const one of announcements) found.set(one.id, one);
      if (ids.length < THREADS_AT_ONCE)
        return read({ announcements: [...found.values()], complete: true });
      sortKey = threads.value.sortKey;
    }
    return read({ announcements: [...found.values()], complete: false });
  },
});

function refusal(answer: Answer): Reason | undefined {
  if (answer.kind === 'none') return 'unreachable';
  if (answer.kind === 'redirect') return 'changed';
  if (answer.status === 200) return undefined;
  // Without a sign-in, or with one Ed does not take (looked at 2026-12-27).
  // Nothing else counts as signed out (D-09).
  if (answer.status === 401) return 'signedOut';
  if (answer.status === 403) return 'notAllowed';
  if (answer.status === 429) return 'tooMany';
  if (answer.status >= 500) return 'unreachable';
  return 'changed';
}

const Id = v.pipe(v.number(), v.integer(), v.minValue(1));
const Written = v.optional(v.nullable(v.string(), ''), '');
/** Ed sends far more, the student's name and address too. It is not kept. */
const Account = v.object({
  user: v.object({ id: Id }),
  courses: v.array(
    v.object({
      course: v.object({
        id: Id,
        code: v.string(),
        name: v.string(),
        session: Written,
        year: Written,
      }),
    }),
  ),
});

export function readAccount(answer: Answer): Read<EdAccount> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const parsed = v.safeParse(
    Account,
    parseJson(answer.kind === 'text' ? answer.text : ''),
  );
  if (!parsed.success) return unread('changed');
  const { user, courses } = parsed.output;
  return read({
    accountId: user.id,
    courses: courses.map(({ course: { id, code, name, session, year } }) => {
      const found = unitCode(code, name);
      return {
        id,
        written: code.trim(),
        name: name.trim(),
        session,
        year,
        ...(found ? { code: found } : {}),
      };
    }),
  });
}

/** The kinds of all threads; more is looked at only of announcements (N-05). */
const Threads = v.object({
  sort_key: Written,
  threads: v.array(v.looseObject({ id: Id, type: v.string() })),
});
/** Ed writes times with their zone. One without could be any time (D-11). */
const Time = v.pipe(
  v.string(),
  v.regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/),
  v.transform((written) => Date.parse(written)),
  v.number(),
);
const Thread = v.object({
  id: Id,
  title: v.string(),
  content: v.string(),
  created_at: Time,
  is_seen: v.boolean(),
});

/** One part of the list of staff threads. Only announcements leave here. */
export function readThreads(
  answer: Answer,
  courseId: number,
): Read<{ ids: number[]; sortKey: string; announcements: Announcement[] }> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const parsed = v.safeParse(
    Threads,
    parseJson(answer.kind === 'text' ? answer.text : ''),
  );
  if (!parsed.success) return unread('changed');
  const { threads, sort_key: sortKey } = parsed.output;
  const announcements: Announcement[] = [];
  for (const thread of threads) {
    if (thread.type !== 'announcement') continue;
    const known = v.safeParse(Thread, thread);
    if (!known.success) return unread('changed');
    const { id, title, content, created_at, is_seen } = known.output;
    announcements.push({
      id: `ed:${id}`,
      unit: edUnit(courseId),
      title: title.trim(),
      html: toHtml(content),
      postedAt: pointInTime(created_at),
      link: new URL(`courses/${courseId}/discussion/${id}`, ED_START).href,
      read: is_seen,
    });
  }
  return read({ ids: threads.map(({ id }) => id), sortKey, announcements });
}

/** Ed's own names for parts of a text that HTML has too. */
const SAME = {
  paragraph: 'p',
  blockquote: 'blockquote',
  callout: 'blockquote',
  spoiler: 'blockquote',
  pre: 'pre',
  table: 'table',
  'table-row': 'tr',
  figure: 'p',
  bold: 'b',
  italic: 'i',
  underline: 'u',
  strike: 's',
  code: 'code',
  math: 'code',
  sup: 'sup',
  sub: 'sub',
} as const;
/** They only hold text. */
const PLAIN = new Set(['span', 'span-ref', 'label', 'mention']);
/** What cannot be shown here. The page writes a line for it (P-14). */
const PARTS = {
  file: 'file',
  video: 'video',
  'web-snippet': 'web',
  cast: 'recording',
  codecast: 'recording',
  poll: 'poll',
} as const;

const escaped = (text: string) =>
  text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
const has = <T extends object>(
  table: T,
  name: string,
): name is string & keyof T => Object.hasOwn(table, name);

/**
 * Ed's text, which is XML with names of its own, as HTML. The names are those
 * of its web app (looked at 2026-12-27). What is not known keeps its words and
 * gets a line, so that nothing vanishes (P-14).
 */
export function toHtml(content: string): string {
  if (!content.trim()) return '';
  const $ = load(content, { xml: true });
  type Node = ReturnType<typeof $.root>[0]['children'][number];
  const part = (kind: string, name = '') =>
    `<object type="${kind}" title="${escaped(name)}"></object>`;
  const all = (nodes: readonly Node[]) => nodes.map(one).join('');
  const one = (node: Node): string => {
    if (node.type === 'text') return escaped(node.data);
    if (node.type === 'cdata') return all(node.children);
    if (node.type !== 'tag') return '';
    const { name, attribs, children } = node;
    const attribute = (as: string, value: string | undefined) =>
      value ? ` ${as}="${escaped(value)}"` : '';
    const inside = () => all(children);
    if (has(SAME, name)) return `<${SAME[name]}>${inside()}</${SAME[name]}>`;
    if (has(PARTS, name)) return part(PARTS[name], attribs.filename);
    if (PLAIN.has(name)) return inside();
    switch (name) {
      case 'break':
        return '<br>';
      case 'rule':
        return '<hr>';
      case 'heading': {
        // The title of the announcement stands above them.
        const level = Math.min(Math.max(Number(attribs.level) || 1, 1), 4) + 2;
        return `<h${level}>${inside()}</h${level}>`;
      }
      case 'list': {
        const tag = /^(number|ordered)$/.test(attribs.style ?? '')
          ? 'ol'
          : 'ul';
        return `<${tag}${attribute('start', attribs.start)}>${inside()}</${tag}>`;
      }
      case 'list-item':
        return `<li${attribute('value', attribs.value)}>${inside()}</li>`;
      case 'table-cell': {
        const tag = attribs.header === 'true' ? 'th' : 'td';
        const spans =
          attribute('colspan', attribs['col-span']) +
          attribute('rowspan', attribs['row-span']);
        return `<${tag}${spans}>${inside()}</${tag}>`;
      }
      case 'link':
        return `<a${attribute('href', attribs.href)}>${inside()}</a>`;
      case 'image':
        return `<img${attribute('src', attribs.src)}${attribute('alt', attribs.alt)}${attribute('width', attribs.width)}${attribute('height', attribs.height)}>`;
      case 'snippet': {
        const files = children.flatMap((child) =>
          child.type === 'tag' ? [child] : [],
        );
        const code = files.find((file) => file.attribs.id === 'code');
        const more = files.length > (code ? 1 : 0) ? part('other') : '';
        return `<pre>${escaped($(code ?? node).text())}</pre>${more}`;
      }
      default:
        return inside() + part('other');
    }
  };
  const [root, ...others] = $.root().children().toArray();
  return root?.name === 'document' && others.length === 0
    ? all(root.children)
    : part('other');
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
