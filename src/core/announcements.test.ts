import { describe, expect, test } from 'vitest';
import {
  type Announcement,
  type Feed,
  isFeedWaiting,
  listAnnouncements,
  type SavedAnnouncement,
  toKeep,
} from './announcements';
import { coursesToRead } from './jobs';
import { pointInTime } from './time';
import { byUnit, type EdCourse, type Move } from './units';

const DAY = 24 * 60 * 60 * 1000;
const NOW = pointInTime(Date.UTC(2026, 10, 15));
const ago = (days: number) => pointInTime(NOW - days * DAY);

const news = (more: Partial<Announcement> = {}): Announcement => ({
  id: 'ed:1',
  unit: 'ed:9001',
  title: 'Boats',
  html: '<p>Made up.</p>',
  postedAt: ago(1),
  link: 'https://edstem.org/au/courses/9001/discussion/1',
  read: false,
  ...more,
});
const saved = (more: Partial<SavedAnnouncement> = {}): SavedAnnouncement => ({
  ...news(),
  seenAt: NOW,
  ...more,
});

describe('read and unread (P-06)', () => {
  const first = { firstAt: NOW };
  const later = { firstAt: ago(30), readAt: ago(1) };

  test('at the first sync the last seven days are as the site has them', () => {
    for (const read of [true, false])
      expect(
        toKeep(news({ postedAt: ago(3), read }), undefined, first, NOW),
      ).toEqual({ ...news({ postedAt: ago(3), read }), seenAt: NOW });
  });

  test('at the first sync an older one starts as read, with a note', () => {
    const kept = toKeep(news({ postedAt: ago(8) }), undefined, first, NOW);
    expect(kept).toMatchObject({ read: true, byAge: true });
    // The site said so itself: no note.
    const old = news({ postedAt: ago(8), read: true });
    expect(toKeep(old, undefined, first, NOW)).not.toHaveProperty('byAge');
  });

  test('the first sync lasts until the list was read once, counted from its start', () => {
    const goesOn = { firstAt: ago(2) };
    const kept = (days: number) =>
      toKeep(news({ postedAt: ago(days) }), undefined, goesOn, NOW).read;
    expect([kept(8), kept(10)]).toEqual([false, true]);
  });

  test('later, one that was unread stays unread however old it gets', () => {
    const old = news({ postedAt: ago(20) });
    expect(toKeep(old, saved({ postedAt: ago(20) }), later, NOW).read).toBe(
      false,
    );
    expect(toKeep(old, undefined, later, NOW).read).toBe(false);
  });

  test('a later sync does not turn an old one back to unread', () => {
    const old = saved({ postedAt: ago(20), read: true, byAge: true });
    expect(toKeep(news({ postedAt: ago(20) }), old, later, NOW)).toMatchObject({
      read: true,
      byAge: true,
    });
  });

  test('read there is read here, and marked unread there is unread again', () => {
    const read = toKeep(news({ read: true }), saved(), later, NOW);
    expect(read.read).toBe(true);
    expect(toKeep(news(), read, later, NOW).read).toBe(false);
    // Once the student read an old one there, the site's word counts for it.
    const old = saved({ read: true, byAge: true });
    const seen = toKeep(news({ read: true }), old, later, NOW);
    expect(seen).not.toHaveProperty('byAge');
    expect(toKeep(news(), seen, later, NOW).read).toBe(false);
  });
});

const course = (id: number, code: string): EdCourse => ({
  id,
  written: code,
  code,
  name: `Unit ${id}`,
  session: 'Semester 2',
  year: '2026',
});
const COURSES = [course(9001, 'ABC1234'), course(9002, 'ABC5678')];
const feed = (id: Feed['id'], readAt?: Feed['readAt']): Feed => ({
  id,
  firstAt: ago(9),
  ...(readAt ? { readAt } : {}),
});
const moved = (id: Move['id'], to: Move['to'], at = NOW) => ({ id, to, at });

describe('the list', () => {
  const FEEDS = [feed('ed:9001', NOW), feed('ed:9002', NOW)];
  const list = (more: Partial<Parameters<typeof listAnnouncements>[0]> = {}) =>
    listAnnouncements({
      announcements: [
        saved({ id: 'ed:1', postedAt: ago(5) }),
        saved({ id: 'ed:2', postedAt: ago(1), unit: 'ed:9002' }),
        saved({ id: 'ed:3', postedAt: ago(3) }),
      ],
      feeds: FEEDS,
      units: [],
      courses: COURSES,
      moves: new Map(),
      ...more,
    });
  const ids = (found: ReturnType<typeof list>) =>
    found.rows.map(({ id }) => id);

  test('is one for all units, the newest first', () => {
    expect(ids(list())).toEqual(['ed:2', 'ed:3', 'ed:1']);
    expect(list().rows[0]).toMatchObject({ unit: 'ABC5678', site: 'ed' });
    expect(list().notRead).toEqual([]);
  });

  test('is without completed units', () => {
    const moves = byUnit([moved('ed:9001', 'completed')]);
    expect(ids(list({ moves }))).toEqual(['ed:2']);
  });

  test('calls a unit that is on both sites by its name on Moodle', () => {
    const units = [
      { id: 7, code: 'ABC1234', name: 'ABC1234 Boats and Tides - S2 2026' },
    ];
    const [, row] = list({ units }).rows;
    expect(row?.unitName).toBe('Boats and Tides - S2 2026');
    const moves = byUnit([
      moved('moodle:7', 'completed'),
      moved('ed:9001', 'completed'),
    ]);
    expect(ids(list({ units, moves }))).toEqual(['ed:2']);
  });

  test('keeps what is gone from the site, and says so', () => {
    const announcements = [saved(), saved({ id: 'ed:2', seenAt: ago(1) })];
    expect(list({ announcements }).rows.map(({ gone }) => gone)).toEqual([
      false,
      true,
    ]);
    // Not when the last list was not read to its end.
    const feeds = [feed('ed:9001', ago(1)), feed('ed:9002', NOW)];
    expect(list({ announcements, feeds }).rows.some(({ gone }) => gone)).toBe(
      false,
    );
  });

  test('names the units that were not read yet', () => {
    expect(list({ feeds: [feed('ed:9001', NOW)] }).notRead).toEqual([
      'ABC5678',
    ]);
    const back = byUnit([moved('ed:9001', 'semester')]);
    const feeds = [feed('ed:9001', ago(1)), feed('ed:9002', NOW)];
    expect(list({ feeds, moves: back }).notRead).toEqual(['ABC1234']);
  });
});

test('a sync starts with what waited longest and leaves completed courses out', () => {
  const courses = [
    ...COURSES,
    course(9003, 'ABC1111'),
    course(9004, 'ABC2222'),
  ];
  const feeds = [
    feed('ed:9001', NOW),
    feed('ed:9002', ago(1)),
    feed('ed:9004', ago(2)),
  ];
  const moves = byUnit([moved('ed:9004', 'completed')]);
  expect(coursesToRead(courses, feeds, moves).map(({ id }) => id)).toEqual([
    9003, 9002, 9001,
  ]);
  expect(isFeedWaiting(course(9004, 'ABC2222'), undefined, moves)).toBe(false);
  const left = courses.map((one) =>
    one.id === 9003 ? { ...one, unlisted: true as const } : one,
  );
  expect(coursesToRead(left, feeds, moves).map(({ id }) => id)).toEqual([
    9002, 9001,
  ]);
});
