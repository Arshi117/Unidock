import { MOODLE_ORIGIN } from '../university/monash';

/**
 * The one place that makes requests (D-06; invariants 1 and 5). It knows every
 * address Unidock may ask and refuses the rest. Everything listed here only
 * reads. scripts/check_layers.py refuses requests made in any other file.
 */

const PAGES = {
  dashboard: '/my/',
  myCourses: '/my/courses.php',
} as const;

/** The lists of one unit. They open no single activity (P-15 rule 4). */
const LISTS = {
  assign: '/mod/assign/index.php',
  quiz: '/mod/quiz/index.php',
} as const;

const CALLS = [
  'core_course_get_enrolled_courses_by_timeline_classification',
  'core_calendar_get_calendar_monthly_view',
  'core_courseformat_get_state',
] as const;

export type MoodlePage = keyof typeof PAGES;
export type MoodleCall = (typeof CALLS)[number];

export type MoodleRequest =
  | { readonly page: MoodlePage }
  | { readonly list: keyof typeof LISTS; readonly unitId: number }
  | {
      readonly call: MoodleCall;
      readonly args: Readonly<Record<string, string | number | boolean>>;
      readonly sesskey: string;
    };

export type Answer =
  | { readonly kind: 'text'; readonly status: number; readonly text: string }
  /** The site sent us elsewhere. The gate does not follow. */
  | { readonly kind: 'redirect' }
  | { readonly kind: 'none' };

export type Gate = (request: MoodleRequest) => Promise<Answer>;

/** A request without an answer ends after this time (D-08). */
const TIMEOUT = 25_000;

function build(request: MoodleRequest): [URL, RequestInit] {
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
export function createGate(send: typeof fetch, stillHere: () => void): Gate {
  return async (request) => {
    const [url, init] = build(request);
    stillHere();
    try {
      const response = await send(url, {
        ...init,
        credentials: 'include',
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
}
