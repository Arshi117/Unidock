import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Answer, MoodleRequest } from '../connectors/gate';
import { createMoodle } from '../connectors/moodle';
import {
  COURSES,
  callFailure,
  essay,
  type MadeUpForum,
  type MadeUpMoodle,
  type MadeUpPost,
  madeUpGate,
} from '../connectors/moodle.fixture';
import { isDue } from '../core/schedule';
import { pointInTime } from '../core/time';
import { readAnnouncements } from '../store/announcements';
import { type Database, openDatabase } from '../store/database';
import { moveAnyUnit } from '../store/ed';
import { readOverview, readSyncState } from '../store/moodle';
import { sync as runSync } from './run';

const START = Date.UTC(2026, 10, 15);
const DAY = 24 * 60 * 60_000;
const NONE: Answer = { kind: 'none' };
const HTML = (text: string): Answer => ({ kind: 'text', status: 200, text });

let database: Database;
let clock = START;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
  clock = START;
});
afterEach(() => database.close());

const post = (
  id: number,
  days: number,
  unread = false,
  more: Partial<MadeUpPost> = {},
): MadeUpPost => ({
  id,
  created: (START - days * DAY) / 1000,
  unread,
  ...more,
});
const news = (posts: MadeUpPost[], more: Partial<MadeUpForum> = {}) => ({
  unitId: 101,
  id: 51,
  cmid: 501,
  posts,
  ...more,
});
const talk: MadeUpForum = {
  unitId: 101,
  id: 52,
  cmid: 502,
  name: 'Student talk',
  kind: 'general',
  forced: false,
  posts: [post(90, 1, true, { message: 'Words of a student' })],
};

async function sync(
  forums: MadeUpForum[],
  more: Partial<MadeUpMoodle> = {},
  during?: (request: MoodleRequest) => unknown,
) {
  clock += 60_000;
  const { gate, requests } = madeUpGate({
    userId: 7,
    courses: Object.values(COURSES),
    events: [essay],
    forums,
    ...more,
  });
  const outcome = await runSync({
    moodle: createMoodle(async (request) => {
      const answer = await gate(request);
      await during?.(request);
      return answer;
    }),
    database,
    now: () => new Date(clock),
    online: () => true,
  });
  const opened = requests.flatMap((r) => ('forumId' in r ? r.forumId : []));
  const texts = requests.flatMap((r) =>
    'call' in r && r.call === 'mod_forum_get_discussion_posts'
      ? Number(r.args.discussionid)
      : [],
  );
  return { outcome, opened, texts, requests };
}
const shown = async () => {
  const { rows } = (await readAnnouncements(database)) ?? { rows: [] };
  return rows.map(
    ({ id, read, gone }) =>
      `${id.slice(7)} ${read ? 'read' : 'unread'}${gone ? ' gone' : ''}`,
  );
};
const everything = async () => {
  let all = '';
  for (const table of database.tables)
    all += JSON.stringify(await table.toArray());
  return all;
};
const isDueNow = async () =>
  isDue(await readSyncState(database), pointInTime(clock + 1000));

test('the announcements of a unit are saved, and nothing of any other forum', async () => {
  const { outcome, opened, texts } = await sync([
    talk,
    news([post(1, 3), post(2, 2, true)]),
  ]);
  expect([outcome, opened, texts]).toEqual(['done', [51], [1, 2]]);
  expect(await shown()).toEqual(['2 unread', '1 read']);
  expect(await everything()).not.toMatch(/of a student|Teacher/);
  expect(await isDueNow()).toBe(false);
});

test('a text is read again only when its line changed', async () => {
  const both = [post(1, 3), post(2, 2, true)];
  await sync([news(both)]);
  expect((await sync([news(both)])).texts).toEqual([]);
  const edited = post(1, 3, false, {
    modified: START / 1000,
    message: 'New words',
  });
  const { texts } = await sync([news([edited, post(2, 2, true)])]);
  expect(texts).toEqual([1]);
  const { rows } = (await readAnnouncements(database)) ?? { rows: [] };
  expect(rows.map(({ html }) => html)).toEqual([
    '<p>Made up.</p>',
    'New words',
  ]);
});

describe('read and unread (P-06, D-10)', () => {
  test('the first sync takes the last 7 days as they are, older ones as read', async () => {
    const forums = [news([post(1, 3), post(2, 3, true), post(3, 8, true)])];
    await sync(forums);
    const first = ['1 read', '2 unread', '3 read'];
    expect(await shown()).toEqual(first);
    await sync(forums);
    expect(await shown()).toEqual(first);
  });

  test('one opened on Moodle is read here after the next sync', async () => {
    await sync([news([post(1, 3, true)])]);
    await sync([news([post(1, 3)])]);
    expect(await shown()).toEqual(['1 read']);
  });

  test('one that only grew old there stays unread, also past 7 days', async () => {
    await sync([news([post(1, 2, true)])]);
    clock += 6 * DAY;
    await sync([news([post(1, 2, true)])]);
    expect(await shown()).toEqual(['1 unread']);
    // Unread at 8 days. At 15 days Moodle says "read", which proves nothing.
    clock += 7 * DAY;
    await sync([news([post(1, 2)])]);
    expect(await shown()).toEqual(['1 unread']);
    // Nor does it later, when the line is the same as before.
    await sync([news([post(1, 2)])]);
    expect(await shown()).toEqual(['1 unread']);
  });

  test('what another unit proves about the age holds here too', async () => {
    await sync([news([post(1, 2, true)])]);
    clock += 3 * DAY;
    // Read there at 5 days. Without a proof beyond 3 days it is not believed.
    await sync([news([post(1, 2)])]);
    expect(await shown()).toEqual(['1 unread']);
    const other = news([post(5, 6, true)], { unitId: 102, id: 61, cmid: 601 });
    await sync([news([post(1, 2)]), other]);
    await sync([news([post(1, 2)]), other]);
    expect(await shown()).toEqual(['1 read', '5 unread']);
  });

  test('where Moodle keeps no state, none is made up', async () => {
    const forum = (tracked: boolean) =>
      news([post(1, 3, tracked), post(2, 9)], { tracked });
    await sync([forum(false)]);
    expect(await shown()).toEqual(['1 unread', '2 read']);
    await sync([news([post(1, 3), post(2, 9)], { tracked: true })]);
    await sync([forum(false)]);
    expect(await shown()).toHaveLength(2);
  });
});

describe('a forum that is not opened', () => {
  const link = async () => (await readAnnouncements(database))?.elsewhere;

  test('because Moodle would tick it: its name and link stand there', async () => {
    const { opened } = await sync([news([post(1, 1)], { completion: 0 })]);
    expect(opened).toEqual([]);
    expect(await link()).toEqual([
      {
        unit: 'ABC1234',
        name: 'Announcements',
        path: '/mod/forum/view.php?id=501',
      },
    ]);
    expect((await readAnnouncements(database))?.notRead).toEqual([]);
    expect(await isDueNow()).toBe(false);
  });

  test('because it turned out to be of another kind: once, then never', async () => {
    const wrong = { ...talk, forced: true };
    const first = await sync([wrong]);
    expect([first.opened, first.texts]).toEqual([[52], []]);
    expect(await everything()).not.toContain('Words of a student');
    expect((await sync([wrong])).opened).toEqual([]);
    expect(await link()).toEqual([
      { unit: 'ABC1234', path: '/mod/forum/index.php?id=101' },
    ]);
    expect(await shown()).toEqual([]);
  });

  test('is read once it is clear which one it is', async () => {
    const posts = [post(1, 1, true)];
    await sync([news(posts), news([], { id: 53, cmid: 503, name: 'Twin' })]);
    expect(await link()).toHaveLength(1);
    await sync([news(posts)]);
    expect(await link()).toEqual([]);
    expect(await shown()).toEqual(['1 unread']);
  });
});

describe('trouble with the announcements leaves the deadlines alone', () => {
  const forums = [news([post(1, 1, true)])];
  const altered = {
    instead: (r: MoodleRequest) =>
      'forumId' in r
        ? HTML(
            '<html><head><script>M.cfg = {"sesskey":"madeUpKey1","userId":7};</script></head><body>New look</body></html>',
          )
        : undefined,
  };

  test('an altered page: one more try, a line on top, and nothing removed', async () => {
    await sync(forums);
    const { outcome, opened } = await sync(forums, altered);
    expect([outcome, opened]).toEqual(['done', [51, 51]]);
    const now = await readOverview(database);
    expect(now.lastTry?.outcome).toBe('done');
    expect(now.lists?.dated).toHaveLength(2);
    expect(now.newsFailed).toEqual({ since: START + 60_000 });
    expect(await shown()).toEqual(['1 unread']);

    await sync(forums);
    expect(await readOverview(database)).not.toHaveProperty('newsFailed');
  });

  test('never read is not "none"', async () => {
    await sync(forums, altered);
    expect(await readAnnouncements(database)).toMatchObject({
      rows: [],
      notRead: [],
      failed: [{ unit: 'ABC1234', path: '/course/view.php?id=101' }],
    });
    expect((await readOverview(database)).newsFailed).toEqual({});
  });

  test('a list that is suddenly empty is doubted for a day', async () => {
    await sync(forums);
    await sync([news([])]);
    expect(await shown()).toEqual(['1 unread']);
    expect((await readOverview(database)).newsFailed).toBeDefined();
    clock += DAY;
    await sync([news([])]);
    expect(await shown()).toEqual(['1 unread gone']);
    expect(await readOverview(database)).not.toHaveProperty('newsFailed');
  });

  test('one text that cannot be read hides no other', async () => {
    const two = [news([post(1, 1, true), post(2, 2, true)])];
    await sync(two, {
      instead: (r) =>
        'call' in r && r.args.discussionid === 1
          ? callFailure('nopermissions')
          : undefined,
    });
    expect(await shown()).toEqual(['2 unread']);
    expect((await readOverview(database)).newsFailed).toBeDefined();
    await sync(two);
    expect(await shown()).toEqual(['1 unread', '2 unread']);
  });

  test('too many requests end it at once', async () => {
    const { outcome, opened } = await sync(forums, {
      instead: (r) =>
        'forumId' in r ? { kind: 'text', status: 429, text: '' } : undefined,
    });
    expect([outcome, opened]).toEqual(['done', [51]]);
    expect((await readOverview(database)).newsFailed).toBeDefined();
  });

  test('a sign-out in the middle is said for all of Moodle', async () => {
    const { outcome } = await sync(
      forums,
      {
        instead: (r) =>
          'forumId' in r
            ? { kind: 'redirect' }
            : 'call' in r && r.call === 'core_courseformat_get_state' && isLate
              ? callFailure('servicerequireslogin')
              : undefined,
      },
      (r) => {
        if ('list' in r && r.list === 'forum') isLate = true;
      },
    );
    expect(outcome).toBe('signedOut');
    const now = await readOverview(database);
    expect(now.lastTry?.outcome).toBe('signedOut');
    expect(now.lists?.dated).toHaveLength(2);
  });
  let isLate = false;

  test('no answer at all is noted too', async () => {
    const { outcome } = await sync(forums, {
      instead: (r) => ('forumId' in r ? NONE : undefined),
    });
    expect(outcome).toBe('done');
    expect((await readOverview(database)).newsFailed).toBeDefined();
  });
});

test('a long list is read to its end', async () => {
  const many = Array.from({ length: 205 }, (_, n) => post(n + 1, 1 + n / 100));
  const { opened } = await sync([news(many)]);
  expect(opened).toHaveLength(3);
  expect(await shown()).toHaveLength(205);
  expect((await sync([news(many)])).texts).toEqual([]);
});

test('a sync that the browser stops goes on with the texts that are left', async () => {
  const many = Array.from({ length: 30 }, (_, n) => post(n + 1, 1));
  let n = 0;
  const stop = () => {
    n += 1;
    throw new Error('stopped');
  };
  await expect(
    sync([news(many)], {}, (r) =>
      'call' in r && r.args.discussionid === 25 && n === 0 ? stop() : undefined,
    ),
  ).rejects.toThrow('stopped');
  // The deadlines are there, and the sync still counts as under way.
  const now = await readOverview(database);
  expect(now.lists?.dated).toHaveLength(2);
  expect(now.running).toBeDefined();
  expect(await shown()).toHaveLength(20);

  const { outcome, texts, requests } = await sync([news(many)]);
  expect(outcome).toBe('done');
  expect(texts).toHaveLength(10);
  expect(requests.some((r) => 'call' in r && r.args.year)).toBe(false);
  expect(await shown()).toHaveLength(30);
  expect((await readOverview(database)).running).toBeUndefined();
});

test('a long first read pauses before the browser ends it, and then goes on', async () => {
  const many = Array.from({ length: 30 }, (_, n) => post(n + 1, 1));
  const slow = () => {
    clock += 15_000;
  };
  const isText = (r: MoodleRequest) => 'call' in r && 'discussionid' in r.args;
  const outcomes: string[] = [];
  for (let n = 0; n < 4 && outcomes.at(-1) !== 'done'; n += 1) {
    const { outcome } = await sync([news(many)], {}, (r) =>
      isText(r) ? slow() : undefined,
    );
    outcomes.push(outcome);
  }
  expect(outcomes).toEqual(['paused', 'done']);
  expect(await shown()).toHaveLength(30);
});

test('another account sees nothing of it, and adds nothing', async () => {
  await sync([news([post(1, 1, true)])]);
  const theirs = [news([post(9, 1, true, { title: 'Theirs' })])];
  const { outcome, opened } = await sync(theirs, { userId: 8 });
  expect([outcome, opened]).toEqual(['otherAccount', []]);
  expect(await readAnnouncements(database)).toBeUndefined();
  expect(await everything()).not.toContain('Theirs');
});

test('a completed unit is not asked for; moved back, it is due and named', async () => {
  const forums = [news([post(1, 1, true)])];
  await sync(forums);
  const move = (to: 'completed' | 'semester') =>
    moveAnyUnit(database, 'moodle:101', to, pointInTime(clock));
  await move('completed');
  expect((await sync(forums)).opened).toEqual([]);
  expect(await shown()).toEqual([]);
  clock += 1000;
  await move('semester');
  expect((await readAnnouncements(database))?.notRead).toEqual(['ABC1234']);
  expect(await isDueNow()).toBe(true);
  expect((await sync(forums)).opened).toEqual([51]);
  expect((await readAnnouncements(database))?.notRead).toEqual([]);
});
