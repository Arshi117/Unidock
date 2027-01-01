import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createEd } from '../connectors/ed';
import {
  type MadeUpEd,
  madeUpEdGate,
  TOKEN,
  tokenUntil,
} from '../connectors/ed.fixture';
import { createMoodle } from '../connectors/moodle';
import { COURSES, madeUpGate } from '../connectors/moodle.fixture';
import { type Database, openDatabase } from '../store/database';
import { readEdState } from '../store/ed';
import { readOverview } from '../store/moodle';
import { sync, syncEd } from './run';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const START = Date.UTC(2026, 10, 15);
/** Each sign-in ends at another time, so each is another one. */
const lasting = (days: number) => tokenUntil(clock + days * DAY);

let database: Database;
let clock: number;
/** The sign-in as the background program keeps it. */
let token: string | undefined;
/** Everything that was done to the browser, in order. */
let done: string[];
/** What Ed's page hands over, and how long after it was opened. */
let page: { after: number; token: string | undefined }[];
let hasWindow: boolean;
let online: boolean;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
  clock = START;
  token = undefined;
  done = [];
  page = [];
  hasWindow = true;
  online = true;
});
afterEach(() => database.close());

const parts = (moodleUser = 7) => {
  let openedAt = 0;
  return {
    moodle: createMoodle(
      madeUpGate({
        userId: moodleUser,
        courses: Object.values(COURSES),
        events: [],
      }).gate,
    ),
    database,
    now: () => new Date(clock),
    online: () => online,
    openBehind: async (address: string) => {
      if (!hasWindow) return undefined;
      done.push(`open ${address}`);
      openedAt = clock;
      return {
        address: async () => address,
        close: async () => {
          done.push(`close after ${(clock - openedAt) / 1000} s`);
        },
      };
    },
    pause: async (milliseconds: number) => {
      const before = clock - openedAt;
      clock += milliseconds;
      for (const { after, token: next } of page)
        if (after > before && after <= clock - openedAt) token = next;
    },
  };
};
/** Reads Ed, and says how often Ed was asked who is signed in. */
async function readEd(made: MadeUpEd = {}, opened = false) {
  const { gate, requests } = madeUpEdGate({ takes: () => true, ...made });
  const outcome = await syncEd({
    ...parts(),
    opened,
    ed: createEd(gate),
    signIn: {
      read: async () => token,
      forget: async (refused) => {
        if (token === refused) token = undefined;
      },
    },
  });
  return {
    outcome,
    asked: requests.filter(({ ed }) => ed === 'account').length,
  };
}
const OPEN = 'open https://edstem.org/au/';

test('without a sign-in Ed is opened once behind, and read as soon as its page hands one over', async () => {
  page = [{ after: 1500, token: lasting(14) }];
  expect(await readEd()).toEqual({ outcome: 'done', asked: 1 });
  expect(done).toEqual([OPEN, 'close after 1.5 s']);
});

test.each([
  ['1 day', 1, true],
  ['3 days', 3, false],
])('with %s left', async (_, days, renews) => {
  token = lasting(days);
  const old = token;
  // Ed's page first shows the one it has, and renews it a moment later.
  page = [
    { after: 500, token: old },
    { after: 2500, token: lasting(14) },
  ];
  expect((await readEd()).outcome).toBe('done');
  expect(done).toEqual(renews ? [OPEN, 'close after 2.5 s'] : []);
  expect(token === old).toBe(!renews);
});

test('one whose end cannot be read is used as it is', async () => {
  token = TOKEN;
  expect(await readEd()).toEqual({ outcome: 'done', asked: 1 });
  expect(done).toEqual([]);
});

test('signed out of Ed: the tab is gone after 20 seconds, only then the page asks, and no second tab comes by itself', async () => {
  let duringTry: unknown;
  const { pause, ...rest } = parts();
  const outcome = await syncEd({
    ...rest,
    pause: async (milliseconds) => {
      await pause(milliseconds);
      duringTry = (await readEdState(database)).lastTry;
    },
    ed: createEd(madeUpEdGate({}).gate),
    signIn: { read: async () => token, forget: async () => {} },
  });
  expect(outcome).toBe('signedOut');
  expect(duringTry).toBeUndefined();
  expect((await readOverview(database)).ed.lastTry?.outcome).toBe('signedOut');
  expect(done).toEqual([OPEN, 'close after 20 s']);

  clock += 30 * DAY;
  await readEd();
  expect(done).toHaveLength(2);
  // The student opens Unidock: once more.
  await readEd({}, true);
  expect(done).toHaveLength(4);
});

test('one that has little time left is still used when Ed does not renew it', async () => {
  token = lasting(1);
  expect((await readEd()).outcome).toBe('done');
  expect(done).toEqual([OPEN, 'close after 20 s']);
  // The read went well, but the try did not: none comes again by itself.
  clock += 5 * HOUR;
  expect((await readEd()).outcome).toBe('done');
  expect(done).toHaveLength(2);
});

test('after the student signed in, a later need opens Ed again', async () => {
  await readEd();
  token = lasting(14);
  await readEd();
  clock += 13 * DAY;
  page = [{ after: 500, token: lasting(14) }];
  await readEd();
  expect(done).toEqual([OPEN, 'close after 20 s', OPEN, 'close after 0.5 s']);
});

test('at most one tab in 4 hours, also when each one brought a sign-in', async () => {
  page = [{ after: 500, token: lasting(14) }];
  await readEd();
  for (const [hours, tabs] of [
    [3, 1],
    [1.5, 2],
  ] as const) {
    clock += hours * HOUR;
    token = undefined;
    page = [{ after: 500, token: lasting(14) }];
    await readEd();
    expect(done.filter((one) => one === OPEN)).toHaveLength(tabs);
  }
});

describe('a sign-in that Ed refuses', () => {
  test('is deleted, and a new one from Ed’s page is used at once', async () => {
    const refused = lasting(9);
    const fresh = lasting(14);
    token = refused;
    page = [
      { after: 500, token: refused },
      { after: 3000, token: fresh },
    ];
    const takes = (one: string) => one === fresh;
    expect(await readEd({ takes })).toEqual({ outcome: 'done', asked: 2 });
    expect(done).toEqual([OPEN, 'close after 3 s']);
    expect(token).toBe(fresh);
  });

  test('is not used again when Ed’s page has only that one', async () => {
    token = lasting(9);
    page = [{ after: 500, token }];
    expect(await readEd({ takes: () => false })).toEqual({
      outcome: 'signedOut',
      asked: 1,
    });
    expect(done).toEqual([OPEN, 'close after 20 s']);
    expect(token).toBeUndefined();
  });

  test('and that came from the tab opens no second one', async () => {
    page = [{ after: 500, token: lasting(14) }];
    const read = await readEd({ takes: () => false }, true);
    expect(read).toEqual({ outcome: 'signedOut', asked: 1 });
    expect(done).toEqual([OPEN, 'close after 0.5 s']);
    expect(token).toBeUndefined();
  });
});

test.each([
  ['without a window', () => (hasWindow = false)],
  ['without a network', () => (online = false)],
])('%s nothing opens, and it does not count as a try', async (_, lose) => {
  lose();
  await readEd();
  expect(done).toEqual([]);
  hasWindow = true;
  online = true;
  page = [{ after: 500, token: lasting(14) }];
  expect((await readEd()).outcome).toBe('done');
  expect(done).toEqual([OPEN, 'close after 0.5 s']);
});

test('the try is saved before the tab opens, for a browser that stops the program meanwhile', async () => {
  await expect(
    syncEd({
      ...parts(),
      pause: async () => {
        throw new Error('stopped');
      },
      ed: createEd(madeUpEdGate({}).gate),
      signIn: { read: async () => undefined, forget: async () => {} },
    }),
  ).rejects.toThrow('stopped');
  expect(done).toEqual([OPEN, 'close after 0 s']);
  clock += HOUR;
  await readEd();
  expect(done).toHaveLength(2);
});

test('another account in Ed’s page is not taken for the student’s', async () => {
  token = lasting(3);
  await readEd();
  token = undefined;
  page = [{ after: 500, token: lasting(14) }];
  expect((await readEd({ userId: 71 }, true)).outcome).toBe('otherAccount');
  expect(await readOverview(database)).toMatchObject({
    hidden: true,
    hiddenBy: 'ed',
  });
});

test('Moodle signed out neither opens a tab nor holds Ed up', async () => {
  page = [{ after: 500, token: lasting(14) }];
  const [moodle, ed] = await Promise.all([sync(parts(0)), readEd()]);
  expect([moodle, ed.outcome]).toEqual(['signedOut', 'done']);
  expect(done).toEqual([OPEN, 'close after 0.5 s']);
});

test('no sign-in is saved with the rest or told in a fault', async () => {
  const tokens = [lasting(1), lasting(14)];
  token = tokens[0];
  page = [{ after: 500, token: tokens[1] }];
  await readEd();
  let all = JSON.stringify(await readOverview(database));
  for (const table of database.tables)
    all += JSON.stringify(await table.toArray());
  expect(all).toContain('"renewal"');
  for (const one of tokens) {
    const [, middle = 'none'] = one.split('.');
    expect(all).not.toContain(middle);
  }
});
