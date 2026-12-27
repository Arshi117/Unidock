import { describe, expect, test } from 'vitest';
import type { FoundDate } from './deadlines';
import {
  type Before,
  type DeadlineJob,
  gather,
  type MonthJob,
  openJobs,
  planJobs,
  type UnitJob,
} from './jobs';
import { pointInTime } from './time';

const NOTHING: Before = { asked: 0, units: new Set(), inCalendar: 0 };
const month = (more: Partial<MonthJob> = {}): DeadlineJob => ({
  id: 'month',
  tries: 1,
  month: { year: 2026, month: 11 },
  found: { units: [], items: [], dates: [] },
  ...more,
});
const work = { complete: true, items: [], dates: [], done: new Set<string>() };
const unit = (id: number, more: Partial<UnitJob> = {}): DeadlineJob => ({
  id: `unit:${id}`,
  tries: 1,
  unit: { id, name: `Unit ${id}` },
  found: work,
  ...more,
});
/** The same job, without anything found. */
const without = ({ found: _, ...job }: DeadlineJob) => job as DeadlineJob;
const ids = (jobs: DeadlineJob[], before = NOTHING) =>
  openJobs(jobs, before).map((job) => job.id);

test('deadlines come first: the months in order, then the units', () => {
  const jobs = planJobs(
    [
      { year: 2026, month: 9 },
      { year: 2026, month: 10 },
    ],
    [
      { id: 5, name: 'A' },
      { id: 12, name: 'B' },
    ],
  );
  expect(jobs.map((job) => job.id)).toEqual([
    'month:2026-09',
    'month:2026-10',
    'unit:5',
    'unit:12',
  ]);
  // The store gives them back sorted by this ID.
  expect(jobs.map((job) => job.id).sort()[0]).toBe('month:2026-09');
});

describe('the check after a sync fetches once more', () => {
  test('nothing, when all was read', () => {
    expect(ids([month(), unit(1)])).toEqual([]);
  });

  test('nothing, before every job was tried', () => {
    expect(ids([without(month()), unit(1, { tries: 0 })])).toEqual(['unit:1']);
  });

  test('what failed or is incomplete, and never a third time', () => {
    const partly = { found: { ...work, complete: false } };
    const jobs = (tries: number) => [
      without(month({ tries, reason: 'changed' })),
      unit(1, { tries, ...partly }),
      unit(2, { tries }),
    ];
    expect(ids(jobs(1))).toEqual(['month', 'unit:1']);
    expect(ids(jobs(2))).toEqual([]);
  });

  test('a unit and a calendar that are suddenly empty', () => {
    const before = { asked: 1, units: new Set([1]), inCalendar: 3 };
    expect(ids([month(), unit(1), unit(2)], before)).toEqual([
      'month',
      'unit:1',
    ]);
    const date: FoundDate = {
      id: 'calendar:1',
      itemId: 'a',
      source: 'calendar',
      kind: 'due',
      at: pointInTime(5),
    };
    const full = month({ found: { units: [], items: [], dates: [date] } });
    expect(ids([full, unit(2)], before)).toEqual([]);
    const suggested = { ...date, kind: 'suggested' as const };
    const other = month({
      found: { units: [], items: [], dates: [suggested] },
    });
    expect(ids([other], before)).toEqual(['month']);
  });
});

describe('what was found together', () => {
  const at = pointInTime(Date.UTC(2026, 10, 15));

  test('a month that is missing ends the sync', () => {
    expect(gather([without(month({ reason: 'changed' })), unit(1)], at)).toBe(
      'changed',
    );
  });

  test('one silent unit is marked, a second means Moodle is away', () => {
    const silent = (id: number) => without(unit(id, { reason: 'unreachable' }));
    expect(gather([month(), silent(1), unit(2)], at)).toMatchObject({
      units: [
        { id: 1, lists: { at, complete: false } },
        { id: 2, lists: { at, complete: true } },
      ],
    });
    expect(gather([month(), silent(1), silent(2)], at)).toBe('unreachable');
  });
});
