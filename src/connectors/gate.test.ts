import { describe, expect, test } from 'vitest';
import type { FileAsk } from '../core/commands';
import { TOKEN } from './ed.fixture';
import {
  createFileGate,
  createGate,
  type EdRequest,
  LARGEST_FILE,
  type MoodleRequest,
} from './gate';

const SECTION = '0a1b2c3d-0000-4000-8000-00000000000a';

function recording(response: () => Response | Promise<Response>) {
  const sent: { url: string; init: RequestInit }[] = [];
  const history: string[] = [];
  const gate = createGate(
    async (url, init) => {
      history.push('request');
      sent.push({ url: String(url), init: init ?? {} });
      return response();
    },
    () => history.push('still here'),
  );
  return { gate, sent, history };
}

test('a page is asked from Moodle with the student’s session, and redirects are not followed', async () => {
  const { gate, sent } = recording(() => new Response('hello'));
  expect(await gate({ page: 'dashboard' })).toEqual({
    kind: 'text',
    status: 200,
    text: 'hello',
  });
  expect(sent).toHaveLength(1);
  expect(sent[0]?.url).toBe('https://learning.monash.edu/my/');
  expect(sent[0]?.init).toMatchObject({
    method: 'GET',
    credentials: 'include',
    redirect: 'manual',
  });
});

test('a list is asked for by the number of its unit or forum', async () => {
  const { gate, sent } = recording(() => new Response(''));
  await gate({ list: 'assign', unitId: 101 });
  await gate({ list: 'quiz', unitId: 102 });
  await gate({ list: 'forum', unitId: 101 });
  await gate({ list: 'grades', unitId: 101 });
  await gate({ forumId: 51, pageNumber: 0 });
  await gate({ forumId: 51, pageNumber: 2 });
  expect(sent.map(({ url, init }) => [init.method, url])).toEqual([
    ['GET', 'https://learning.monash.edu/mod/assign/index.php?id=101'],
    ['GET', 'https://learning.monash.edu/mod/quiz/index.php?id=102'],
    ['GET', 'https://learning.monash.edu/mod/forum/index.php?id=101'],
    ['GET', 'https://learning.monash.edu/grade/report/user/index.php?id=101'],
    ['GET', 'https://learning.monash.edu/mod/forum/view.php?f=51'],
    ['GET', 'https://learning.monash.edu/mod/forum/view.php?f=51&p=2'],
  ]);
});

test('a week, a text page and a folder are asked for by their number', async () => {
  const { gate, sent } = recording(() => new Response(''));
  await gate({ weekOf: 101, week: 0 });
  await gate({ weekOf: 101, week: 5 });
  await gate({ text: 'page', cmid: 11 });
  await gate({ text: 'folder', cmid: 12 });
  expect(sent.map(({ url, init }) => [init.method, url])).toEqual([
    ['GET', 'https://learning.monash.edu/course/view.php?id=101'],
    ['GET', 'https://learning.monash.edu/course/view.php?id=101&section=5'],
    ['GET', 'https://learning.monash.edu/mod/page/view.php?id=11'],
    ['GET', 'https://learning.monash.edu/mod/folder/view.php?id=12'],
  ]);
});

test('the way to a tool counts no view, and the lectures are asked by number', async () => {
  const { gate, sent } = recording(() => new Response(''));
  await gate({ tool: 1031 });
  await gate({ echo: 'lectures', section: SECTION });
  expect(sent.map(({ url, init }) => [init.method, url])).toEqual([
    [
      'GET',
      'https://learning.monash.edu/mod/lti/launch.php?id=1031&triggerview=0',
    ],
    ['GET', `https://echo360.net.au/section/${SECTION}/syllabus`],
  ]);
  // Signed out, Echo360 sends the browser on to a sign-in.
  expect(sent.every(({ init }) => init.redirect === 'manual')).toBe(true);
});

test('the browser is called before every request, so it does not stop us', async () => {
  const { gate, history } = recording(() => new Response(''));
  await gate({ page: 'dashboard' });
  await gate({ list: 'quiz', unitId: 102 });
  expect(history).toEqual(['still here', 'request', 'still here', 'request']);
});

test('a data call names one method and carries the key of the session', async () => {
  const { gate, sent } = recording(() => new Response('[]'));
  await gate({
    call: 'core_calendar_get_calendar_monthly_view',
    args: { year: 2026, month: 11 },
    sesskey: 'k&y',
  });
  expect(sent[0]?.url).toBe(
    'https://learning.monash.edu/lib/ajax/service.php?sesskey=k%26y&info=core_calendar_get_calendar_monthly_view',
  );
  expect(JSON.parse(String(sent[0]?.init.body))).toEqual([
    {
      index: 0,
      methodname: 'core_calendar_get_calendar_monthly_view',
      args: { year: 2026, month: 11 },
    },
  ]);
});

test.each([
  { page: 'https://example.com/' },
  { page: 'toString' },
  { list: 'workshop', unitId: 1 },
  { list: 'assign', unitId: '1&action=grading' },
  { forumId: '51&mark=read', pageNumber: 0 },
  { forumId: 51, pageNumber: -1 },
  { weekOf: '101&edit=1', week: 1 },
  { weekOf: 101, week: '1&edit=1' },
  { weekOf: 101, week: -1 },
  { text: 'quiz', cmid: 11 },
  { text: 'toString', cmid: 11 },
  { text: 'page', cmid: '11&forceview=1' },
  { text: 'page', cmid: 0 },
  { assignment: 0 },
  { tool: 0 },
  { tool: '1031&triggerview=1' },
  { echo: 'lectures', section: '../login' },
  { echo: 'lectures', section: `${SECTION}/home?` },
  { echo: 'lecture', section: SECTION },
  { assignment: '11&action=grader' },
  { call: 'mod_forum_set_subscription_state', args: {}, sesskey: 'k' },
  {
    call: 'core_completion_update_activity_completion_status_manually',
    args: {},
    sesskey: 'k',
  },
])(
  'a request that is not on the list is refused and never sent: %o',
  async (request) => {
    const { gate, sent } = recording(() => new Response(''));
    await expect(gate(request as unknown as MoodleRequest)).rejects.toThrow(
      'does not know',
    );
    expect(sent).toEqual([]);
  },
);

test('Ed gets the sign-in in a header, no cookies, and nothing in the address', async () => {
  const { gate, sent } = recording(() => new Response('{}'));
  await gate({ ed: 'account', token: TOKEN });
  expect(sent[0]?.url).toBe('https://edstem.org/api/user');
  expect(sent[0]?.init).toMatchObject({
    method: 'GET',
    headers: { 'X-Token': TOKEN },
    credentials: 'omit',
    redirect: 'manual',
  });
  expect(sent[0]?.init.body).toBeUndefined();
});

test.each([
  { ed: 'renew_token', token: TOKEN },
  { ed: '/api/courses/1/threads', token: TOKEN },
  { ed: 'toString', token: TOKEN },
  { ed: 'account', token: 'two\r\nlines' },
  { ed: 'account', token: '' },
  { ed: 'staffThreads', token: TOKEN, courseId: 1.5, offset: 0 },
  { ed: 'staffThreads', token: TOKEN, courseId: '1/../2', offset: 0 },
  { ed: 'staffThreads', token: TOKEN, courseId: 1, offset: -1 },
  { ed: 'staffThreads', token: TOKEN, courseId: 1 },
  { ed: 'staffThreads', token: '', courseId: 1, offset: 0 },
])('any other request to Ed is refused and never sent: %o', async (request) => {
  const { gate, sent, history } = recording(() => new Response(''));
  const refused = gate(request as unknown as EdRequest);
  await expect(refused).rejects.toThrow('does not know');
  await expect(refused).rejects.not.toThrow(TOKEN);
  expect([sent, history]).toEqual([[], []]);
});

test('of the threads in a course only those of staff are asked for', async () => {
  const { gate, sent } = recording(() => new Response('{}'));
  const ask = { ed: 'staffThreads', token: TOKEN, courseId: 9001 } as const;
  await gate({ ...ask, offset: 0 });
  await gate({ ...ask, offset: 100, sortKey: 'a&filter=all' });
  const urls = sent.map(({ url }) => new URL(url));
  for (const url of urls) {
    expect(url.origin + url.pathname).toBe(
      'https://edstem.org/api/courses/9001/threads',
    );
    expect(url.searchParams.getAll('filter')).toEqual(['staff']);
  }
  expect(Object.fromEntries(urls[1]?.searchParams ?? [])).toEqual({
    filter: 'staff',
    sort: 'new',
    limit: '100',
    offset: '100',
    sort_key: 'a&filter=all',
  });
  expect(sent[1]?.init).toMatchObject({ method: 'GET', credentials: 'omit' });
});

test('lessons are asked for by their number, never with the sign that counts as viewing', async () => {
  const { gate, sent } = recording(() => new Response(''));
  await gate({ ed: 'lessons', token: TOKEN, courseId: 9001 });
  await gate({ ed: 'lesson', token: TOKEN, lessonId: 5 });
  // As if somebody had tried to add it.
  await gate({
    ed: 'lesson',
    token: TOKEN,
    lessonId: 6,
    view: 1,
  } as EdRequest);
  await gate({ ed: 'questions', token: TOKEN, slideId: 7 });
  await gate({ ed: 'answers', token: TOKEN, slideId: 7 });
  await gate({ ed: 'submissions', token: TOKEN, accountId: 70, taskId: 8 });
  await gate({ ed: 'task', token: TOKEN, taskId: 8, view: 1 } as EdRequest);
  expect(sent.map(({ url, init }) => [init.method, url])).toEqual([
    ['GET', 'https://edstem.org/api/courses/9001/lessons'],
    ['GET', 'https://edstem.org/api/lessons/5'],
    ['GET', 'https://edstem.org/api/lessons/6'],
    ['GET', 'https://edstem.org/api/lessons/slides/7/questions'],
    ['GET', 'https://edstem.org/api/lessons/slides/7/questions/responses'],
    ['GET', 'https://edstem.org/api/users/70/challenges/8/submissions'],
    ['GET', 'https://edstem.org/api/challenges/8'],
  ]);
  for (const wrong of [
    { ed: 'lessons', courseId: 0 },
    { ed: 'lesson', lessonId: 1.5 },
    { ed: 'lesson', lessonId: '5?view=1' },
    { ed: 'questions', slideId: 0 },
    { ed: 'answers', slideId: '7?user_id=8' },
    { ed: 'submissions', accountId: 0, taskId: 8 },
    { ed: 'submissions', accountId: '70/../71', taskId: 8 },
    { ed: 'submissions', taskId: 8 },
    { ed: 'submissions', accountId: 70, taskId: '8/x' },
    { ed: 'task', taskId: '8?view=1' },
  ])
    await expect(
      gate({ token: TOKEN, ...wrong } as unknown as EdRequest),
    ).rejects.toThrow('does not know');
  expect(sent).toHaveLength(7);
});

test('Ed gets one request at a time with a pause between, and Moodle does not wait', async () => {
  const history: string[] = [];
  let under = 0;
  const gate = createGate(
    async (url) => {
      const site = new URL(String(url)).host;
      history.push(site);
      if (site !== 'edstem.org') return new Response('');
      under += 1;
      expect(under).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 1));
      under -= 1;
      if (history.filter((one) => one === site).length === 1)
        throw new TypeError('offline');
      return new Response('{}');
    },
    () => {},
    async (time) => void history.push(`pause ${time}`),
  );
  const ask = () => gate({ ed: 'account', token: TOKEN });
  const answers = [ask(), ask(), gate({ page: 'dashboard' })];
  expect(await Promise.all(answers)).toMatchObject([
    { kind: 'none' },
    { kind: 'text' },
    { kind: 'text' },
  ]);
  await ask();
  const ed = history.filter((one) => one !== 'learning.monash.edu');
  expect(ed.slice(0, 5)).toEqual([
    'edstem.org',
    'pause 500',
    'edstem.org',
    'pause 500',
    'edstem.org',
  ]);
  expect(history.indexOf('learning.monash.edu')).toBeLessThan(3);
});

test('no answer from the site is told apart from an answer', async () => {
  const { gate } = recording(() => Promise.reject(new TypeError('offline')));
  expect(await gate({ page: 'dashboard' })).toEqual({ kind: 'none' });
});

test('being sent elsewhere is reported as such', async () => {
  const { gate } = recording(
    () => ({ type: 'opaqueredirect', status: 0 }) as Response,
  );
  expect(await gate({ page: 'dashboard' })).toEqual({ kind: 'redirect' });
});

const FILES = 'https://learning.monash.edu/pluginfile.php/7';
const STORE = 'https://d25zr1xy094zys.cloudfront.net';
const SLIDES: FileAsk = { file: 'resource', cmid: 12 };

/** An answer that came from `url`, in parts as a network gives them. */
function answer(
  url: string,
  parts: readonly string[],
  init: ResponseInit = {},
): Response & { left: () => boolean } {
  let left = false;
  const rest = parts.map((part) => new TextEncoder().encode(part));
  const body = new ReadableStream<Uint8Array>(
    {
      pull: (stream) => {
        const next = rest.shift();
        if (next) stream.enqueue(next);
        else stream.close();
      },
      cancel: () => {
        left = true;
      },
    },
    { highWaterMark: 0 },
  );
  return Object.assign(
    Object.defineProperty(new Response(body, init), 'url', { value: url }),
    { left: () => left },
  );
}

/** A gate for files whose one answer is `response`. */
function files(
  response: () => Response | Promise<Response>,
  { isRefused = false, limits = {} } = {},
) {
  const sent: { url: string; init: RequestInit }[] = [];
  let calls = 0;
  const gate = createFileGate(
    async (url, init) => {
      sent.push({ url: String(url), init: init ?? {} });
      return response();
    },
    () => {
      calls += 1;
    },
    async () => isRefused,
    limits,
  );
  return { gate, sent, calls: () => calls };
}

describe('a file that the student opened', () => {
  test('is asked for by its number, or by its address in a folder', async () => {
    const { gate, sent } = files(() => answer(`${FILES}/a.pdf`, ['%PDF-1.7']));
    await gate(SLIDES);
    await gate({
      file: 'folder',
      link: `${FILES}/mod_folder/content/0/Week%201/a.pdf?forcedownload=1`,
    });
    expect(sent.map(({ url }) => url)).toEqual([
      'https://learning.monash.edu/mod/resource/view.php?id=12&redirect=1',
      `${FILES}/mod_folder/content/0/Week%201/a.pdf`,
    ]);
    expect(sent[0]?.init).toMatchObject({
      method: 'GET',
      credentials: 'include',
      redirect: 'follow',
      cache: 'no-store',
    });
  });

  test.each([
    { file: 'resource', cmid: 0 },
    { file: 'resource', cmid: '12&forceview=1' },
    { file: 'quiz', cmid: 12 },
    { file: 'folder', link: 'https://example.com/a.pdf' },
    {
      file: 'folder',
      link: 'https://example.com/pluginfile.php/7/mod_folder/content/0/a.pdf',
    },
    { file: 'folder', link: `${STORE}/a.pdf` },
    { file: 'folder', link: `${FILES}/mod_assign/submission/0/a.pdf` },
    { file: 'folder', link: `${FILES}/mod_folder/content/0/../../../../my/` },
    { file: 'folder', link: 'no address' },
  ])('is refused and never sent when it is not one: %o', async (ask) => {
    const { gate, sent } = files(() => new Response(''));
    await expect(gate(ask as unknown as FileAsk)).rejects.toThrow(
      'does not know',
    );
    expect(sent).toEqual([]);
  });

  test.each([`${FILES}/mod_resource/content/3/a.pdf`, `${STORE}/x?key=secret`])(
    'is a PDF by its first bytes, whatever the site calls it, from %s',
    async (url) => {
      const { gate, calls } = files(() =>
        answer(url, ['%P', 'DF-1.7 one ', 'two'], {
          headers: {
            'content-type': 'binary/octet-stream',
            'content-disposition': 'inline; filename="Slides 10.pdf"',
          },
        }),
      );
      const got = await gate(SLIDES);
      if (got.kind !== 'pdf') throw new Error(got.kind);
      expect(await got.blob.text()).toBe('%PDF-1.7 one two');
      // Anything else the browser would show as a page of Unidock's own.
      expect(got.blob.type).toBe('application/pdf');
      expect(got.name).toBe('Slides 10.pdf');
      // Before the request, and with every part that comes.
      expect(calls()).toBeGreaterThanOrEqual(4);
      expect(JSON.stringify(got)).not.toContain('secret');
    },
  );

  test('of another kind is not fetched to its end, and its name and size are kept', async () => {
    const page = answer(
      `${FILES}/mod_resource/content/3/Data.html`,
      ['<script>alert(1)</script>'.repeat(100), 'more'],
      {
        headers: {
          'content-type': 'application/pdf',
          'content-length': '2504',
        },
      },
    );
    const { gate } = files(() => page);
    expect(await gate(SLIDES)).toEqual({
      kind: 'other',
      name: 'Data.html',
      size: 2504,
    });
    expect(page.left()).toBe(true);
  });

  test('that says nothing about itself has no name and no size, and the address in the store is not kept', async () => {
    const { gate } = files(() => answer(`${STORE}/ab/cd/ef?key=secret`, ['a']));
    expect(await gate(SLIDES)).toEqual({ kind: 'other' });
    const packed = files(() =>
      answer(`${STORE}/ab`, ['a'], {
        headers: { 'content-encoding': 'gzip', 'content-length': '9' },
      }),
    );
    expect(await packed.gate(SLIDES)).toEqual({ kind: 'other' });
  });

  test.each([
    ['inline; filename="Tides, part 1.pdf"', 'Tides, part 1.pdf'],
    ['attachment; filename=notes.pdf', 'notes.pdf'],
    [
      `attachment; filename="x.pdf"; filename*=UTF-8''%E6%BD%AE%E6%B1%90.pdf`,
      '潮汐.pdf',
    ],
    // Moodle sends the letters as they are; a header is read as Latin-1.
    [
      `inline; filename="${String.fromCharCode(...new TextEncoder().encode('潮汐.pdf'))}"`,
      '潮汐.pdf',
    ],
    ["inline; filename*=UTF-8''%E6%BD", undefined],
    ['inline', undefined],
  ])('gets its name from %s', async (header, name) => {
    const { gate } = files(() =>
      answer(`${STORE}/x`, ['a'], {
        headers: { 'content-disposition': header },
      }),
    );
    expect(await gate(SLIDES)).toEqual({
      kind: 'other',
      ...(name && { name }),
    });
  });

  test('of a slide comes from Ed’s file host alone, without any sign-in', async () => {
    const link = 'https://static.au.edusercontent.com/files/a?x=1';
    const { gate, sent } = files(() => answer(link, ['%PDF-1.7']));
    expect(await gate({ file: 'slide', link })).toMatchObject({ kind: 'pdf' });
    expect(sent).toMatchObject([
      { url: link, init: { method: 'GET', credentials: 'omit' } },
    ]);
    // Any other address is not asked at all.
    for (const other of [
      'https://example.com/files/a',
      'http://static.au.edusercontent.com/files/a',
      `${FILES}/a.pdf`,
    ])
      expect(await gate({ file: 'slide', link: other })).toEqual({
        kind: 'elsewhere',
      });
    await expect(gate({ file: 'slide', link: 'a.pdf' })).rejects.toThrow();
    expect(sent).toHaveLength(1);
  });

  test('of a slide is refused when it was sent on, and one of Moodle when it ends at Ed', async () => {
    const link = 'https://static.au.edusercontent.com/files/a';
    const away = files(() => answer(`${FILES}/a.pdf`, ['%PDF-1.7']));
    expect(await away.gate({ file: 'slide', link })).toEqual({
      kind: 'elsewhere',
    });
    const toEd = files(() => answer(link, ['%PDF-1.7']));
    expect(await toEd.gate(SLIDES)).toEqual({ kind: 'elsewhere' });
    const gone = files(() => answer(link, [''], { status: 404 }));
    expect(await gone.gate({ file: 'slide', link })).toEqual({
      kind: 'refused',
    });
  });

  test('that is too large is left, whether the site says so or not', async () => {
    const begins = '%PDF-1.7'.padEnd(1024);
    const said = answer(`${FILES}/a.pdf`, [begins, 'x'], {
      headers: { 'content-length': String(LARGEST_FILE + 1) },
    });
    expect(await files(() => said).gate(SLIDES)).toEqual({
      kind: 'tooLarge',
      name: 'a.pdf',
      size: LARGEST_FILE + 1,
    });
    expect(said.left()).toBe(true);
    const silent = answer(`${FILES}/a.pdf`, [begins, '12345', '6', '7']);
    const { gate } = files(() => silent, { limits: { largest: 1029 } });
    expect(await gate(SLIDES)).toEqual({ kind: 'tooLarge', name: 'a.pdf' });
    expect(silent.left()).toBe(true);
    const fits = files(() => answer(`${FILES}/a.pdf`, [begins, '12345']), {
      limits: { largest: 1029 },
    });
    expect((await fits.gate(SLIDES)).kind).toBe('pdf');
  });

  test('that the browser kept back from another address says so', async () => {
    const fail = () => Promise.reject(new TypeError('Failed to fetch'));
    const { gate } = files(fail, { isRefused: true });
    expect(await gate(SLIDES)).toEqual({ kind: 'elsewhere' });
    expect(await files(fail).gate(SLIDES)).toEqual({ kind: 'unreachable' });
  });

  test.each([
    'https://example.com/a.pdf',
    'https://edstem.org/a.pdf',
    'https://other.cloudfront.net/a.pdf',
    'http://learning.monash.edu/pluginfile.php/7/a.pdf',
  ])('that came from an address not allowed is not shown: %s', async (url) => {
    const got = answer(url, ['%PDF-1.7']);
    expect(await files(() => got).gate(SLIDES)).toEqual({ kind: 'elsewhere' });
    expect(got.left()).toBe(true);
  });

  test.each([
    ['https://learning.monash.edu/login/index.php', 200, 'signedOut'],
    ['https://learning.monash.edu/course/view.php?id=101', 200, 'refused'],
    [`${FILES}/a.pdf`, 403, 'refused'],
    [`${FILES}/a.pdf`, 404, 'refused'],
    [`${STORE}/a.pdf`, 403, 'refused'],
    [`${FILES}/a.pdf`, 500, 'unreachable'],
    [`${FILES}/a.pdf`, 429, 'unreachable'],
  ])('without a file from %s (%i) says why: %s', async (url, status, kind) => {
    const { gate } = files(() => answer(url, ['%PDF-1.7'], { status }));
    expect(await gate(SLIDES)).toEqual({ kind });
  });

  test('that stops coming ends by itself, and one that comes slowly does not', async () => {
    const stuck = () =>
      Object.defineProperty(
        new Response(
          new ReadableStream({
            start: (stream) =>
              stream.enqueue(new TextEncoder().encode('%PDF-1.7')),
          }),
        ),
        'url',
        { value: `${FILES}/a.pdf` },
      );
    const { gate } = files(stuck, { limits: { silence: 30 } });
    expect(await gate(SLIDES)).toEqual({ kind: 'unreachable' });

    let parts = 6;
    const slow = () =>
      Object.defineProperty(
        new Response(
          new ReadableStream({
            pull: async (stream) => {
              await new Promise((over) => setTimeout(over, 40));
              if (parts-- > 0)
                stream.enqueue(new TextEncoder().encode('%PDF-'));
              else stream.close();
            },
          }),
        ),
        'url',
        { value: `${FILES}/a.pdf` },
      );
    const patient = files(slow, { limits: { silence: 150 } });
    expect((await patient.gate(SLIDES)).kind).toBe('pdf');
    parts = 1000;
    const endless = files(slow, { limits: { silence: 150, whole: 200 } });
    expect(await endless.gate(SLIDES)).toEqual({ kind: 'unreachable' });
  });
});
