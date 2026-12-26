import { expect, test } from 'vitest';
import { createGate, type MoodleRequest } from './gate';

function recording(response: () => Response | Promise<Response>) {
  const sent: { url: string; init: RequestInit }[] = [];
  const gate = createGate(async (url, init) => {
    sent.push({ url: String(url), init: init ?? {} });
    return response();
  });
  return { gate, sent };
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
