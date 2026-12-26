import { expect, test } from 'vitest';
import { pointInTime } from '../core/time';
import { byMonth, dateWriter } from './dates';

const at = (iso: string) => pointInTime(Date.parse(iso));

test('a time names its zone, and daylight saving is followed', () => {
  const write = dateWriter('en', 'Australia/Melbourne');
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
    dateWriter('zh-CN', 'Asia/Kuala_Lumpur').full(at('2026-10-05T12:55:00Z')),
  ).toMatch(/马来西亚.*20:55/);
});

test('a deadline stands in the month it has in the zone shown', () => {
  const row = (id: string, iso: string) => ({
    id,
    unit: '',
    name: '',
    at: at(iso),
    gone: false,
  });
  const rows = [
    row('1', '2026-10-31T10:00:00Z'),
    row('2', '2026-10-31T14:00:00Z'),
  ];
  const names = (zone: string) =>
    byMonth(rows, dateWriter('en', zone)).map((m) => [m.name, m.rows.length]);
  expect(names('Australia/Melbourne')).toEqual([
    ['October 2026', 1],
    ['November 2026', 1],
  ]);
  expect(names('UTC')).toEqual([['October 2026', 2]]);
});
