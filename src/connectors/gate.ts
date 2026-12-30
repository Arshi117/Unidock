import { isEdToken } from '../core/commands';
import { ED_ORIGIN, MOODLE_ORIGIN } from '../university/monash';

/**
 * The one place that makes requests (D-06; invariants 1 and 5). It knows every
 * address Unidock may ask and refuses the rest. Everything listed here only
 * reads. scripts/check_layers.py refuses requests made in any other file.
 */

const PAGES = {
  dashboard: '/my/',
  myCourses: '/my/courses.php',
} as const;

/**
 * The lists of one unit. They open no single activity (P-15 rule 4), and the
 * one of the forums shows nothing of what was written in them. The one of the
 * grades is the student's own.
 */
const LISTS = {
  assign: '/mod/assign/index.php',
  quiz: '/mod/quiz/index.php',
  forum: '/mod/forum/index.php',
  grades: '/grade/report/user/index.php',
} as const;

/** Items whose content Unidock shows. */
const TEXTS = {
  page: '/mod/page/view.php',
  folder: '/mod/folder/view.php',
} as const;

const CALLS = [
  'core_course_get_enrolled_courses_by_timeline_classification',
  'core_calendar_get_calendar_monthly_view',
  'core_courseformat_get_state',
  // Gives the text of an announcement and marks nothing read (E7).
  'mod_forum_get_discussion_posts',
] as const;

export type MoodlePage = keyof typeof PAGES;
export type MoodleCall = (typeof CALLS)[number];

export type MoodleRequest =
  | { readonly page: MoodlePage }
  | { readonly list: keyof typeof LISTS; readonly unitId: number }
  /** The page of one week in a unit. 0 is the one without a number. */
  | { readonly weekOf: number; readonly week: number }
  /**
   * The page of one item, which may tick it as viewed. material.ts says when
   * that may be asked for (P-15 rule 4).
   */
  | { readonly text: keyof typeof TEXTS; readonly cmid: number }
  /**
   * One page of the list in the announcement forum. moodle-announcements.ts
   * says which forum that is; no other one is asked for (N-05).
   */
  | { readonly forumId: number; readonly pageNumber: number }
  | {
      readonly call: MoodleCall;
      readonly args: Readonly<Record<string, string | number | boolean>>;
      readonly sesskey: string;
    };

/**
 * What may be asked of Ed: the account with its courses, and the threads that
 * staff wrote in one course. Ed has no list of announcements alone (E7).
 * Reading this list marks nothing as read.
 */
export type EdRequest =
  /** `token` is the student's sign-in. It goes to Ed only, into no message. */
  | Readonly<{ ed: 'account'; token: string }>
  | Readonly<{
      ed: 'staffThreads';
      token: string;
      courseId: number;
      /** How many to leave out, for the next part of a long list. */
      offset: number;
      /** What Ed gave with the first part, so that the parts fit together. */
      sortKey?: string;
    }>;

/** Ed gives at most so many threads at once. */
export const THREADS_AT_ONCE = 100;

export type Answer =
  | { readonly kind: 'text'; readonly status: number; readonly text: string }
  /** The site sent us elsewhere. The gate does not follow. */
  | { readonly kind: 'redirect' }
  | { readonly kind: 'none' };

export type Gate<Request = MoodleRequest> = (
  request: Request,
) => Promise<Answer>;

/** A request without an answer ends after this time (D-08). */
const TIMEOUT = 25_000;
/** Ed gets one request at a time, with this pause in between (D-08). */
const ED_PAUSE = 500;

function edAddress(request: EdRequest): URL {
  if (request.ed === 'account') return new URL('/api/user', ED_ORIGIN);
  if (request.ed !== 'staffThreads')
    throw refused((request as { ed: string }).ed);
  const { courseId, offset, sortKey } = request;
  if (!Number.isSafeInteger(courseId) || courseId < 1) throw refused('course');
  if (!Number.isSafeInteger(offset) || offset < 0) throw refused('offset');
  const url = new URL(`/api/courses/${courseId}/threads`, ED_ORIGIN);
  url.searchParams.set('filter', 'staff');
  url.searchParams.set('sort', 'new');
  url.searchParams.set('limit', String(THREADS_AT_ONCE));
  url.searchParams.set('offset', String(offset));
  if (sortKey) url.searchParams.set('sort_key', sortKey);
  return url;
}

function build(request: MoodleRequest | EdRequest): [URL, RequestInit] {
  if ('ed' in request) {
    if (!isEdToken(request.token)) throw refused('a sign-in of another form');
    return [
      edAddress(request),
      {
        method: 'GET',
        headers: { 'X-Token': request.token },
        // The sign-in is in the header. Cookies would only say more.
        credentials: 'omit',
      },
    ];
  }
  if ('page' in request) {
    if (!Object.hasOwn(PAGES, request.page)) throw refused(request.page);
    return [new URL(PAGES[request.page], MOODLE_ORIGIN), { method: 'GET' }];
  }
  if ('list' in request) {
    if (!Object.hasOwn(LISTS, request.list)) throw refused(request.list);
    if (!Number.isSafeInteger(request.unitId)) throw refused('unit');
    const url = new URL(LISTS[request.list], MOODLE_ORIGIN);
    url.searchParams.set('id', String(request.unitId));
    return [url, { method: 'GET' }];
  }
  if ('weekOf' in request) {
    const { weekOf, week } = request;
    if (!Number.isSafeInteger(weekOf) || weekOf < 1) throw refused('unit');
    if (!Number.isSafeInteger(week) || week < 0) throw refused('week');
    const url = new URL('/course/view.php', MOODLE_ORIGIN);
    url.searchParams.set('id', String(weekOf));
    if (week > 0) url.searchParams.set('section', String(week));
    return [url, { method: 'GET' }];
  }
  if ('text' in request) {
    const { text, cmid } = request;
    if (!Object.hasOwn(TEXTS, text)) throw refused(text);
    if (!Number.isSafeInteger(cmid) || cmid < 1) throw refused('item');
    const url = new URL(TEXTS[text], MOODLE_ORIGIN);
    url.searchParams.set('id', String(cmid));
    return [url, { method: 'GET' }];
  }
  if ('forumId' in request) {
    const { forumId, pageNumber } = request;
    if (!Number.isSafeInteger(forumId) || forumId < 1) throw refused('forum');
    if (!Number.isSafeInteger(pageNumber) || pageNumber < 0)
      throw refused('page');
    const url = new URL('/mod/forum/view.php', MOODLE_ORIGIN);
    url.searchParams.set('f', String(forumId));
    if (pageNumber > 0) url.searchParams.set('p', String(pageNumber));
    return [url, { method: 'GET' }];
  }
  if (!CALLS.includes(request.call)) throw refused(request.call);
  const url = new URL('/lib/ajax/service.php', MOODLE_ORIGIN);
  url.searchParams.set('sesskey', request.sesskey);
  url.searchParams.set('info', request.call);
  return [
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([
        { index: 0, methodname: request.call, args: request.args },
      ]),
    },
  ];
}

const refused = (what: string) =>
  new Error(`The gate does not know this request: ${what}`);

/**
 * `stillHere` makes one small call to the browser before each request. Without
 * it the browser stops the background program after 30 seconds (D-08).
 */
export function createGate(
  send: typeof fetch,
  stillHere: () => void,
  wait = (time: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, time)),
): Gate<MoodleRequest | EdRequest> {
  const ask = async (url: URL, init: RequestInit): Promise<Answer> => {
    stillHere();
    try {
      const response = await send(url, {
        credentials: 'include',
        ...init,
        cache: 'no-store',
        // Following would be a request that is not on the list. Signed out,
        // Moodle sends the browser on to Monash's sign-in page (B4).
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT),
      });
      if (response.type === 'opaqueredirect') return { kind: 'redirect' };
      const text = await response.text();
      return { kind: 'text', status: response.status, text };
    } catch {
      return { kind: 'none' };
    }
  };
  let edIsFree: Promise<void> = Promise.resolve();
  return async (request) => {
    const [url, init] = build(request);
    if (!('ed' in request)) return ask(url, init);
    const answer = edIsFree.then(() => ask(url, init));
    edIsFree = answer.then(() => wait(ED_PAUSE));
    return answer;
  };
}
