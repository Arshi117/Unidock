import { expect, test } from 'vitest';
import { TOKEN } from './ed.fixture';
import { createGate, type EdRequest, type MoodleRequest } from './gate';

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
