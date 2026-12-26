import { expect, test } from 'vitest';
import { createGate, type MoodleRequest } from './gate';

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

test('a unit’s list is asked for by the number of the unit', async () => {
  const { gate, sent } = recording(() => new Response(''));
  await gate({ list: 'assign', unitId: 101 });
  await gate({ list: 'quiz', unitId: 102 });
  expect(sent.map(({ url, init }) => [init.method, url])).toEqual([
    ['GET', 'https://learning.monash.edu/mod/assign/index.php?id=101'],
    ['GET', 'https://learning.monash.edu/mod/quiz/index.php?id=102'],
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
  { list: 'forum', unitId: 1 },
  { list: 'assign', unitId: '1&action=grading' },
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
