import { expect, test } from 'vitest';
import type { Row } from '../core/deadlines';
import { pointInTime } from '../core/time';
import { aroundNow, byMonth, dateWriter, zoneShown } from './dates';

const at = (iso: string) => pointInTime(Date.parse(iso));

const row = (id: string, ...dates: string[]): Row => ({
  id,
  unit: '',
  name: '',
  dates: dates.map(at),
  doubtful: false,
  gone: false,
  closed: false,
});
const named = (timeZone: string) => ({ timeZone, named: true });

test('a time names its zone, and daylight saving is followed', () => {
  const write = dateWriter('en', named('Australia/Melbourne'));
  // Clocks go forward on Sunday 4 October 2026.
  expect(write.full(at('2026-10-02T13:55:00Z'))).toMatch(
    /^Fri.*2 Oct.*2026.*11:55.pm/,
  );
  expect(write.full(at('2026-10-05T12:55:00Z'))).toMatch(
    /^Mon.*5 Oct.*2026.*11:55.pm/,
  );
  expect(write.full(at('2026-10-05T12:55:00Z'))).toContain(
    'Australian Eastern Time',
  );
  expect(
    dateWriter('zh-CN', named('Asia/Kuala_Lumpur')).full(
      at('2026-10-05T12:55:00Z'),
    ),
  ).toMatch(/马来西亚.*20:55/);
});

test('a deadline stands in the month it has in the zone shown', () => {
  const rows = [
    row('1', '2026-10-31T10:00:00Z'),
    row('2', '2026-10-31T14:00:00Z'),
  ];
  const names = (zone: string) =>
    byMonth(rows, dateWriter('en', named(zone))).map((m) => [
      m.name,
      m.rows.length,
    ]);
  expect(names('Australia/Melbourne')).toEqual([
    ['October 2026', 1],
    ['November 2026', 1],
  ]);
  expect(names('UTC')).toEqual([['October 2026', 2]]);
});

test('times follow Moodle, and name the zone only when the computer’s differs', () => {
  const now = at('2026-11-15T00:00:00Z');
  const shown = (moodle: string | undefined, computer: string) => {
    const zone = zoneShown(moodle, computer, now);
    return dateWriter('en', zone).full(at('2026-11-06T12:55:00Z'));
  };
  expect(shown('Australia/Melbourne', 'Australia/Melbourne')).toMatch(
    /11:55.pm$/,
  );
  expect(shown('Australia/Melbourne', 'Asia/Kuala_Lumpur')).toMatch(
    /11:55.pm Australian Eastern Time$/,
  );
  expect(shown('Asia/Kuala_Lumpur', 'Asia/Singapore')).toMatch(/8:55.pm$/);
  // Moodle's is not known: the computer's, by name.
  expect(shown(undefined, 'Asia/Kuala_Lumpur')).toMatch(
    /8:55.pm Malaysia Time$/,
  );
});

test('what is to come stands apart from what is past; the earlier date counts', () => {
  const { coming, past } = aroundNow(
    [
      row('1', '2026-11-01T00:00:00Z'),
      row('2', '2026-11-02T00:00:00Z', '2026-12-02T00:00:00Z'),
      row('3', '2026-11-20T00:00:00Z'),
      row('4', '2026-11-21T00:00:00Z'),
    ],
    at('2026-11-15T00:00:00Z'),
  );
  expect(coming.map(({ id }) => id)).toEqual(['3', '4']);
  expect(past.map(({ id }) => id)).toEqual(['2', '1']);
});
