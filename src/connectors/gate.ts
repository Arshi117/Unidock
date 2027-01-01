import { ED_FILES } from '../core/announcements';
import { type FileAsk, isEdToken, type OpenedFile } from '../core/commands';
import {
  ECHO_ORIGIN,
  ED_ORIGIN,
  MOODLE_FILE_STORE,
  MOODLE_FILES,
  MOODLE_ORIGIN,
} from '../university/monash';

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
   * The page of one assignment, for the time of its mark. The same rule says
   * when (D-12).
   */
  | { readonly assignment: number }
  /**
   * The page with which Moodle leads on to a tool, such as that of the lecture
   * recordings. It is only read, never sent on, and counts no view (D-09).
   */
  | { readonly tool: number }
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
 * What may be asked of Ed: the account with its courses, the threads that
 * staff wrote in one course, and its lessons. Ed has no list of announcements
 * alone (E7). None of these marks anything as read: the address of a lesson
 * never gets the sign with which Ed counts it as viewed (`view`).
 */
export type EdRequest =
  /** `token` is the student's sign-in. It goes to Ed only, into no message. */
  | Readonly<{ ed: 'account'; token: string }>
  | Readonly<{ ed: 'lessons'; token: string; courseId: number }>
  /** ed.ts takes only a lesson that is not timed. */
  | Readonly<{ ed: 'lesson'; token: string; lessonId: number }>
  /**
   * The questions of one quiz, and the student's own answers to them. ed.ts
   * takes only one in a lesson without a limit to the attempts.
   */
  | Readonly<{ ed: 'questions' | 'answers'; token: string; slideId: number }>
  /**
   * What one account handed in for a code task. ed.ts puts in the number of
   * the account that the sign-in belongs to, and lets nobody choose another.
   */
  | Readonly<{
      ed: 'submissions';
      token: string;
      accountId: number;
      taskId: number;
    }>
  /** The settings of a code task, without the sign that counts as viewing. */
  | Readonly<{ ed: 'task'; token: string; taskId: number }>
  | Readonly<{
      ed: 'staffThreads';
      token: string;
      courseId: number;
      /** How many to leave out, for the next part of a long list. */
      offset: number;
      /** What Ed gave with the first part, so that the parts fit together. */
      sortKey?: string;
    }>;

/** What may be asked of Echo360: the list of lectures of one unit, by number. */
export type EchoRequest = Readonly<{ echo: 'lectures'; section: string }>;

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
  if (request.ed === 'lesson') {
    const { lessonId } = request;
    if (!Number.isSafeInteger(lessonId) || lessonId < 1)
      throw refused('lesson');
    return new URL(`/api/lessons/${lessonId}`, ED_ORIGIN);
  }
  if (request.ed === 'questions' || request.ed === 'answers') {
    const { slideId } = request;
    if (!Number.isSafeInteger(slideId) || slideId < 1) throw refused('slide');
    const end = request.ed === 'answers' ? '/responses' : '';
    return new URL(`/api/lessons/slides/${slideId}/questions${end}`, ED_ORIGIN);
  }
  if (request.ed === 'submissions' || request.ed === 'task') {
    const { taskId } = request;
    if (!Number.isSafeInteger(taskId) || taskId < 1) throw refused('task');
    const task = `challenges/${taskId}`;
    if (request.ed === 'task') return new URL(`/api/${task}`, ED_ORIGIN);
    const { accountId } = request;
    if (!Number.isSafeInteger(accountId) || accountId < 1)
      throw refused('account');
    return new URL(`/api/users/${accountId}/${task}/submissions`, ED_ORIGIN);
  }
  if (request.ed !== 'staffThreads' && request.ed !== 'lessons')
    throw refused((request as { ed: string }).ed);
  const { courseId } = request;
  if (!Number.isSafeInteger(courseId) || courseId < 1) throw refused('course');
  if (request.ed === 'lessons')
    return new URL(`/api/courses/${courseId}/lessons`, ED_ORIGIN);
  const { offset, sortKey } = request;
  if (!Number.isSafeInteger(offset) || offset < 0) throw refused('offset');
  const url = new URL(`/api/courses/${courseId}/threads`, ED_ORIGIN);
  url.searchParams.set('filter', 'staff');
  url.searchParams.set('sort', 'new');
  url.searchParams.set('limit', String(THREADS_AT_ONCE));
  url.searchParams.set('offset', String(offset));
  if (sortKey) url.searchParams.set('sort_key', sortKey);
  return url;
}

/**
 * The way to a tool, which a tab behind takes too. By Moodle's public source
 * the sign at the end keeps it from counting a view.
 */
export function toolAddress(cmid: number): string {
  if (!Number.isSafeInteger(cmid) || cmid < 1) throw refused('tool');
  const url = new URL('/mod/lti/launch.php', MOODLE_ORIGIN);
  url.searchParams.set('id', String(cmid));
  url.searchParams.set('triggerview', '0');
  return url.href;
}

export const isSection = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(value);

function build(
  request: MoodleRequest | EdRequest | EchoRequest,
): [URL, RequestInit] {
  if ('echo' in request) {
    const { echo, section } = request;
    if (echo !== 'lectures' || !isSection(section)) throw refused('lectures');
    const url = new URL(`/section/${section}/syllabus`, ECHO_ORIGIN);
    return [url, { method: 'GET' }];
  }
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
  if ('tool' in request)
    return [new URL(toolAddress(request.tool)), { method: 'GET' }];
  if ('assignment' in request) {
    const { assignment } = request;
    if (!Number.isSafeInteger(assignment) || assignment < 1)
      throw refused('assignment');
    const url = new URL('/mod/assign/view.php', MOODLE_ORIGIN);
    url.searchParams.set('id', String(assignment));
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
): Gate<MoodleRequest | EdRequest | EchoRequest> {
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

/** A larger PDF is not opened here: it would fill the memory of the page. */
export const LARGEST_FILE = 200 * 1024 * 1024;
const LIMITS = {
  largest: LARGEST_FILE,
  /** A file that sends nothing for this long is given up. */
  silence: TIMEOUT,
  /** The browser stops the background program after five minutes at one task. */
  whole: 4 * 60_000,
};

/** Undefined when a slide names a file that is not on Ed's file host. */
function fileAddress(ask: FileAsk): string | undefined {
  if (ask.file === 'slide') {
    if (!URL.canParse(ask.link)) throw refused('file');
    const { origin, href } = new URL(ask.link);
    return origin === ED_FILES ? href : undefined;
  }
  if (ask.file === 'resource') {
    if (!Number.isSafeInteger(ask.cmid) || ask.cmid < 1) throw refused('item');
    const url = new URL('/mod/resource/view.php', MOODLE_ORIGIN);
    url.searchParams.set('id', String(ask.cmid));
    // Without it Moodle may answer with a page that has the file inside.
    url.searchParams.set('redirect', '1');
    return url.href;
  }
  if (ask.file !== 'folder' || !URL.canParse(ask.link)) throw refused('file');
  const { origin, pathname } = new URL(ask.link);
  const address = origin + pathname;
  if (
    !address.startsWith(MOODLE_FILES) ||
    !/^\/pluginfile\.php\/\d+\/mod_folder\/content\/\d+\/./.test(pathname)
  )
    throw refused('file');
  return address;
}

/** Why an answer from `address` holds no file, or undefined when it may. */
function noFile(
  { origin, pathname, href }: URL,
  status: number,
  from: FileAsk['file'],
): 'signedOut' | 'refused' | 'elsewhere' | 'unreachable' | undefined {
  if (from === 'slide') {
    if (origin !== ED_FILES) return 'elsewhere';
  } else if (origin === MOODLE_ORIGIN) {
    if (pathname.startsWith('/login/')) return 'signedOut';
    // One of Moodle's pages instead, such as that of the unit.
    if (!href.startsWith(MOODLE_FILES) && status < 400) return 'refused';
  } else if (origin !== MOODLE_FILE_STORE) return 'elsewhere';
  if (status === 429 || status >= 500) return 'unreachable';
  return status === 200 ? undefined : 'refused';
}

function decode(text: string): string | undefined {
  try {
    return decodeURIComponent(text);
  } catch {
    return undefined;
  }
}

/** The name the site gives a file. Of an address in the store it says nothing. */
function nameOf(header: string | null, address: URL): string | undefined {
  const [, exact] = /filename\*\s*=\s*utf-8''([^;]+)/i.exec(header ?? '') ?? [];
  if (exact) return decode(exact.trim());
  const [, quoted, bare] =
    /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(header ?? '') ?? [];
  const said = quoted ?? bare?.trim();
  if (said) {
    // Its bytes come as one letter each, but Moodle writes UTF-8.
    const bytes = Uint8Array.from(said, (letter) => letter.charCodeAt(0));
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return said;
    }
  }
  if (address.origin !== MOODLE_ORIGIN) return undefined;
  return decode(address.pathname.split('/').at(-1) ?? '') || undefined;
}

/** A PDF says so at its very beginning. */
const PDF = '%PDF-';
const BEGINNING = 1024;

/**
 * Fetches one file that the student opened. Moodle may send the request on, so
 * unlike everywhere else it is followed; the browser lets it reach only the
 * addresses in the content policy, and what came from any other is refused
 * here once more (D-22).
 *
 * `wasRefused` says whether the browser kept a request for this address back
 * because of that policy. The browser does not say where it would have led.
 */
export function createFileGate(
  send: typeof fetch,
  stillHere: () => void,
  wasRefused: (address: string) => Promise<boolean>,
  limits: Partial<typeof LIMITS> = {},
): (ask: FileAsk) => Promise<OpenedFile> {
  const { largest, silence, whole } = { ...LIMITS, ...limits };
  return async (ask) => {
    const url = fileAddress(ask);
    if (!url) return { kind: 'elsewhere' };
    const stop = new AbortController();
    let timer = setTimeout(() => stop.abort(), silence);
    const end = setTimeout(() => stop.abort(), whole);
    const goesOn = () => {
      stillHere();
      clearTimeout(timer);
      timer = setTimeout(() => stop.abort(), silence);
    };
    try {
      stillHere();
      const response = await send(url, {
        method: 'GET',
        // Ed's file host knows no sign-in.
        credentials: ask.file === 'slide' ? 'omit' : 'include',
        cache: 'no-store',
        redirect: 'follow',
        signal: stop.signal,
      }).catch(() => undefined);
      if (!response)
        return {
          kind: (await wasRefused(url)) ? 'elsewhere' : 'unreachable',
        };
      return await take(response, ask.file, goesOn, stop.signal, largest);
    } catch {
      return { kind: 'unreachable' };
    } finally {
      clearTimeout(timer);
      clearTimeout(end);
    }
  };
}

async function take(
  { url, status, headers, body }: Response,
  from: FileAsk['file'],
  goesOn: () => void,
  stop: AbortSignal,
  largest: number,
): Promise<OpenedFile> {
  const reader = body?.getReader();
  const leave = () => void reader?.cancel().catch(() => {});
  stop.addEventListener('abort', leave);

  const address = new URL(url);
  const why = noFile(address, status, from);
  if (why) {
    leave();
    return { kind: why };
  }
  const name = nameOf(headers.get('content-disposition'), address);
  const length = headers.get('content-length');
  // Of a packed file it is the size of the package.
  const size =
    length && !headers.has('content-encoding') ? Number(length) : undefined;
  const known = { ...(name && { name }), ...(size && { size }) };

  const parts: Uint8Array<ArrayBuffer>[] = [];
  let held = 0;
  let isPdf = false;
  for (;;) {
    const { done, value } = (await reader?.read()) ?? { done: true };
    // One that is left ends like one that is whole.
    if (stop.aborted) throw new Error('No more of the file came');
    if (value) {
      goesOn();
      parts.push(value);
      held += value.length;
    }
    if (!isPdf && (done || held >= BEGINNING)) {
      const beginning = await new Blob(parts).slice(0, BEGINNING).text();
      isPdf = beginning.includes(PDF);
      if (!isPdf) {
        leave();
        return { kind: 'other', ...known };
      }
    }
    if (isPdf && (held > largest || (size ?? 0) > largest)) {
      leave();
      return { kind: 'tooLarge', ...known };
    }
    if (done) break;
  }
  // Typed here, not by the site: as anything else the browser would open it as
  // a page of the extension itself.
  const blob = new Blob(parts, { type: 'application/pdf' });
  return { kind: 'pdf', ...(name && { name }), blob };
}
