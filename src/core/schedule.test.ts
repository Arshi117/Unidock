import { describe, expect, test } from 'vitest';
import type { AnnouncementRow } from './announcements';
import type { DeadlineLists, Row, UnreadUnit } from './deadlines';
import type { SyncOutcome } from './reading';
import {
  dueSoon,
  isDue,
  isRunning,
  isRunningOut,
  mayRenew,
  onIcon,
} from './schedule';
import { pointInTime } from './time';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const NOW = pointInTime(Date.UTC(2026, 10, 15));
const ago = (ms: number) => pointInTime(NOW - ms);

const read = (ms: number, outcome: SyncOutcome = 'done') => ({
  lastTry: { at: ago(0), outcome },
  lastRead: { at: ago(ms), from: ago(100 * DAY), until: ago(-100 * DAY) },
});

describe('when to sync without a press', () => {
  test.each<[string, Parameters<typeof isDue>[0], boolean]>([
    ['never read', {}, true],
    ['read a minute ago', read(MINUTE), false],
    ['read half an hour ago', read(30 * MINUTE), true],
    ['the last try failed', read(MINUTE, 'signedOut'), true],
    ['one was interrupted', { ...read(MINUTE), running: ago(MINUTE) }, true],
    ['the clock was set back', read(-DAY), true],
    ['a unit was moved back', { ...read(MINUTE), waiting: true }, true],
  ])('%s: %#', (_, state, due) => {
    expect(isDue(state, NOW)).toBe(due);
  });

  test('a sync that began too long ago does not count as under way', () => {
    expect(isRunning({ running: ago(MINUTE) }, NOW)).toBe(true);
    expect(isRunning({ running: ago(31 * MINUTE) }, NOW)).toBe(false);
    expect(isRunning({ running: ago(-MINUTE) }, NOW)).toBe(false);
    expect(isRunning({}, NOW)).toBe(false);
  });
});

describe('a tab behind, to renew a sign-in', () => {
  const HOUR = 60 * MINUTE;
  test.each<[string, Parameters<typeof mayRenew>[0], boolean]>([
    ['never tried', undefined, true],
    [
      'renewed under 4 hours ago',
      { at: ago(4 * HOUR - 1), failed: false },
      false,
    ],
    ['renewed 4 hours ago', { at: ago(4 * HOUR), failed: false }, true],
    ['failed a week ago', { at: ago(7 * DAY), failed: true }, false],
    ['the clock was set back', { at: ago(-DAY), failed: false }, true],
  ])('%s', (_, last, alone) => {
    expect(mayRenew(last, NOW, false)).toBe(alone);
    // Opening Unidock lifts every limit.
    expect(mayRenew(last, NOW, true)).toBe(true);
  });

  test('a sign-in is renewed when less than 2 days are left, not when its end is unknown', () => {
    expect(isRunningOut(ago(-2 * DAY), NOW)).toBe(false);
    expect(isRunningOut(ago(-2 * DAY + 1), NOW)).toBe(true);
    expect(isRunningOut(ago(DAY), NOW)).toBe(true);
    expect(isRunningOut(undefined, NOW)).toBe(false);
  });
});

describe('the number on the icon', () => {
  const row = (...days: number[]): Row => ({
    id: String(days),
    unitKey: 'moodle:0',
    unit: '',
    name: '',
    dates: days.map((n) => pointInTime(NOW + n * DAY)),
    doubtful: false,
    gone: false,
    closed: false,
  });
  const lists = (more: Partial<DeadlineLists> = {}): DeadlineLists => ({
    check: [],
    dated: [],
    noDate: [],
    done: [],
    suggested: [],
    ...more,
  });
  const unread = (complete: boolean): UnreadUnit => ({
    unit: 'ABC1234',
    path: '',
    complete,
    items: [],
  });
  const good = { ...read(MINUTE), lists: lists(), unread: [] };

  test('counts what is open and due in the next seven days', () => {
    const all = lists({
      dated: [row(-1), row(0), row(3), row(7), row(7.01)],
      check: [row(6, 9), row(-2, 3)],
      done: [row(2)],
      suggested: [row(20)],
      noDate: [row()],
    });
    expect(dueSoon({ ...good, lists: all }, NOW)).toBe(4);
    expect(dueSoon(good, NOW)).toBe(0);
  });

  test.each<[string, Parameters<typeof dueSoon>[0]]>([
    ['nothing was read yet', { unread: [] }],
    ['the last sync failed', { ...good, ...read(MINUTE, 'signedOut') }],
    ['the computer is offline', { ...good, ...read(MINUTE, 'offline') }],
    ['the data is over two hours old', { ...good, ...read(121 * MINUTE) }],
    ['a unit was not read in full', { ...good, unread: [unread(false)] }],
    ['a date could not be read', { ...good, lists: lists({ check: [row()] }) }],
  ])('is not known when %s', (_, state) => {
    expect(dueSoon(state, NOW)).toBeUndefined();
  });

  test('is still known at two hours, and when an unread date has another source', () => {
    expect(dueSoon({ ...good, ...read(120 * MINUTE) }, NOW)).toBe(0);
    const state = {
      ...good,
      unread: [unread(true)],
      lists: lists({ check: [row(2)] }),
    };
    expect(dueSoon(state, NOW)).toBe(1);
  });

  describe('with the announcements', () => {
    const one = (id: number, isRead: boolean): AnnouncementRow => ({
      id: `ed:${id}`,
      site: 'ed',
      unit: '',
      unitName: '',
      title: '',
      html: '',
      postedAt: NOW,
      link: '',
      read: isRead,
      gone: false,
    });
    const ed = (ms: number, outcome: SyncOutcome = 'done') => ({
      lastTry: { at: ago(0), outcome },
      lastRead: ago(ms),
    });
    const news = {
      rows: [one(1, false), one(2, true), one(3, false)],
      notRead: [],
      failed: [],
    };
    const both = {
      ...good,
      lists: lists({ dated: [row(1), row(9)] }),
      ed: ed(MINUTE),
    };

    test('adds what is unread to what is due soon', () => {
      expect(onIcon(both, news, NOW)).toEqual({ due: 1, unread: 2 });
    });

    test.each<[string, Partial<typeof both> | object, object | undefined]>([
      ['Moodle is signed out', read(MINUTE, 'signedOut'), news],
      ['Moodle was read long ago', read(121 * MINUTE), news],
      ['Ed is signed out', { ed: ed(MINUTE, 'signedOut') }, news],
      ['Ed has another account', { ed: ed(MINUTE, 'otherAccount') }, news],
      ['Ed was read long ago', { ed: ed(121 * MINUTE) }, news],
      ['Ed was never opened', { ed: {} }, news],
      ['nothing was read', {}, undefined],
      ['a unit was not read yet', {}, { ...news, notRead: ['ABC1234'] }],
      [
        'the announcements of a unit failed',
        {},
        { ...news, failed: [{ unit: 'ABC1234', path: '' }] },
      ],
    ])('is not known when %s', (_, more, saved) => {
      const state = { ...both, ...more } as typeof both;
      expect(onIcon(state, saved as typeof news, NOW)).toBeUndefined();
    });
  });
});
