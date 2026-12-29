import { describe, expect, test } from 'vitest';
import { DEFAULTS, zonesOf } from '../core/settings';
import { pointInTime } from '../core/time';
import { dateWriter } from './dates';

const at = (iso: string) => pointInTime(Date.parse(iso));
/** Wednesday 14 October 2026, 09:41 in Melbourne. */
const NOW = at('2026-10-13T22:41:00Z');
const MELBOURNE = { timeZone: 'Australia/Melbourne', named: false };
const en = dateWriter('en', MELBOURNE, NOW);
const zh = dateWriter('zh-CN', MELBOURNE, NOW);
/** A clock in Melbourne, in summer time. */
const melbourne = (time: string) => at(`${time}:00+11:00`);

test('a time names its zone when asked to, and daylight saving is followed', () => {
  const named = { timeZone: 'Australia/Melbourne', named: true };
  const write = dateWriter('en', named, NOW);
  // Clocks go forward on Sunday 4 October 2026.
  expect(write.full(at('2026-10-02T13:55:00Z'))).toBe(
    'Fri 2 Oct, 23:55 (Melbourne time)',
  );
  expect(write.full(at('2026-10-05T12:55:00Z'))).toBe(
    'Mon 5 Oct, 23:55 (Melbourne time)',
  );
  expect(
    dateWriter(
      'zh-CN',
      { timeZone: 'Asia/Kuala_Lumpur', named: true },
      NOW,
    ).full(at('2026-10-05T12:55:00Z')),
  ).toBe('10月5日 周一，20:55（马来西亚时间）');
});

test('times follow the choice, and name the zone only when one differs', () => {
  const shown = (
    moodle: string | undefined,
    computer: string,
    zone = DEFAULTS.zone,
    time = '2026-11-06T12:55:00Z',
  ) => {
    const { shown, named } = zonesOf(
      { ...DEFAULTS, zone },
      moodle,
      computer,
      NOW,
    );
    return dateWriter('en', { timeZone: shown, named }, NOW).full(at(time));
  };
  // The case of P-16: 23:55 in Melbourne, on both sides of its clocks going
  // forward on 4 October 2026.
  const MALAYSIA = 'Asia/Kuala_Lumpur';
  for (const [time, inMelbourne, inMalaysia] of [
    ['2026-10-02T13:55:00Z', 'Fri 2 Oct, 23:55', 'Fri 2 Oct, 21:55'],
    ['2026-10-05T12:55:00Z', 'Mon 5 Oct, 23:55', 'Mon 5 Oct, 20:55'],
    // One that falls on another day.
    ['2026-10-19T13:30:00Z', 'Tue 20 Oct, 00:30', 'Mon 19 Oct, 21:30'],
  ] as const) {
    expect(shown('Australia/Melbourne', MALAYSIA, undefined, time)).toBe(
      `${inMelbourne} (Melbourne time)`,
    );
    expect(shown('Australia/Melbourne', MALAYSIA, MALAYSIA, time)).toBe(
      `${inMalaysia} (Malaysia time)`,
    );
  }
  expect(shown('Australia/Melbourne', 'Australia/Melbourne')).toMatch(/23:55$/);
  expect(shown('Australia/Melbourne', 'Asia/Kuala_Lumpur')).toMatch(
    /23:55 \(Melbourne time\)$/,
  );
  expect(shown('Asia/Kuala_Lumpur', 'Asia/Singapore')).toMatch(/20:55$/);
  // Moodle's is not known: the computer's, by name.
  expect(shown(undefined, 'Asia/Kuala_Lumpur')).toMatch(
    /20:55 \(Malaysia time\)$/,
  );
});

describe('a date is as short as it can be without doubt', () => {
  test.each([
    ['2026-10-14T23:55', 'Today', '今天'],
    ['2026-10-15T00:00', 'Tomorrow', '明天'],
    ['2026-10-16T17:00', 'Fri 16', '周五 16日'],
  ])('on the timeline: %s', (time, inEnglish, inChinese) => {
    expect(en.near(melbourne(time))).toBe(inEnglish);
    expect(zh.near(melbourne(time))).toBe(inChinese);
  });

  test.each([
    // Sunday of next week, and the Monday after it.
    ['2026-10-25T23:55', 'Sun 25', '周日 25日'],
    ['2026-10-26T00:05', '26 Oct', '10月26日'],
    ['2027-03-01T12:00', '1 Mar 2027', '2027年3月1日'],
  ])('in a list: %s', (time, inEnglish, inChinese) => {
    expect(en.day(melbourne(time))).toBe(inEnglish);
    expect(zh.day(melbourne(time))).toBe(inChinese);
  });

  test.each([
    ['2026-10-13T23:55', 'Tue 23:55'],
    ['2026-10-14T08:00', 'Today 08:00'],
    // A week ago the weekday alone would be today's.
    ['2026-10-07T23:55', '7 Oct 23:55'],
    ['2025-10-13T23:55', '13 Oct 2025 23:55'],
  ])('when overdue: %s', (time, words) => {
    expect(en.dayAndTime(melbourne(time))).toBe(words);
  });

  test.each([
    ['2026-10-14T09:41', '09:41', 'just now'],
    ['2026-10-14T09:38', '09:38', '3 min'],
    ['2026-10-13T21:14', 'yesterday 21:14', '12 h'],
    ['2026-10-09T21:14', 'Fri 9 Oct 21:14', '4 day'],
  ])('when last updated: %s', (time, words, ago) => {
    expect(en.since(melbourne(time))).toBe(words);
    expect(en.ago(melbourne(time))).toContain(ago);
  });
});

test.each([
  ['2026-10-14T09:41', '1 minute left', '还剩 1 分钟'],
  ['2026-10-14T10:40', '59 minutes left', '还剩 59 分钟'],
  ['2026-10-14T10:41', '1 hour left', '还剩 1 小时'],
  ['2026-10-14T23:55', '14 hours left', '还剩 14 小时'],
  ['2026-10-16T09:40', '47 hours left', '还剩 47 小时'],
  ['2026-10-16T09:41', '2 days left', '还剩 2 天'],
])('the time left until %s', (time, inEnglish, inChinese) => {
  expect(en.left(melbourne(time))).toBe(inEnglish);
  expect(zh.left(melbourne(time))).toBe(inChinese);
});
