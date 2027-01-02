import { expect, test } from 'vitest';
import { leadsToEcho, readLectures, sectionIn } from './echo360';
import {
  ECHO_HOME,
  lectureEntry,
  lectureId,
  listOf,
  PICTURE_PATH,
  SECTION,
} from './echo360.fixture';
import { toolPage } from './moodle.fixture';

const text = (status: number, text = '') =>
  ({ kind: 'text', status, text }) as const;

test('of a lecture only its number, name, time and the path of its picture are kept', () => {
  expect(
    readLectures(listOf(lectureEntry('2026-10-12', ' Tides and time '))),
  ).toEqual({
    ok: true,
    value: {
      lectures: [
        {
          id: lectureId('2026-10-12'),
          name: 'Tides and time',
          at: Date.UTC(2026, 9, 12),
          picture: PICTURE_PATH,
        },
      ],
      isWhole: true,
    },
  });
});

test('a lecture without a name, a time or a video is still listed', () => {
  const answer = listOf(
    lectureEntry('2026-10-12', null, { startTimeUTC: null }),
    lectureEntry('2026-10-19', 'To come', { hasVideo: false }),
    lectureEntry('2026-10-26', 'Odd time', { startTimeUTC: 'soon' }),
  );
  expect(readLectures(answer)).toEqual({
    ok: true,
    value: {
      lectures: [
        { id: lectureId('2026-10-12'), name: '', picture: PICTURE_PATH },
        {
          id: lectureId('2026-10-19'),
          name: 'To come',
          at: Date.UTC(2026, 9, 19),
          isWaiting: true,
        },
        {
          id: lectureId('2026-10-26'),
          name: 'Odd time',
          picture: PICTURE_PATH,
        },
      ],
      isWhole: true,
    },
  });
});

test('the first picture that is one is taken, and nothing odd there costs the lecture', () => {
  const pictureOf = (medias: unknown) => {
    const found = readLectures(
      listOf(lectureEntry('2026-10-12', 'Tides', { medias })),
    );
    expect(found).toMatchObject({
      value: { lectures: [{ name: 'Tides' }], isWhole: true },
    });
    return found.ok && found.value.lectures[0]?.picture;
  };
  const media = (thumbnailUri: unknown) => ({ thumbnailUri });
  const good = media(`https://store.example.com${PICTURE_PATH}?key=made-up`);
  expect(pictureOf([media(null), {}, good])).toBe(PICTURE_PATH);
  for (const odd of [
    undefined,
    null,
    'text',
    [],
    [null],
    [media('')],
    [media('soon')],
    [media('https://store.example.com/')],
    [media(`https://store.example.com${PICTURE_PATH}/login`)],
  ])
    expect(pictureOf(odd)).toBeUndefined();
});

test('an entry that Unidock does not know is not left out in silence', () => {
  const known = lectureEntry('2026-10-12', 'Tides');
  const strange = { type: 'SyllabusGroupType', group: { lessons: [] } };
  const badId = lectureEntry('2026-10-12', 'Tides');
  badId.lesson.lesson.id = '../login';
  for (const other of [strange, badId, null])
    expect(readLectures(listOf(known, other))).toMatchObject({
      value: { lectures: [{ name: 'Tides' }], isWhole: false },
    });
  expect(readLectures(listOf(strange))).toEqual({
    ok: false,
    reason: 'changed',
  });
});

test('an empty list is a list', () => {
  expect(readLectures(listOf())).toEqual({
    ok: true,
    value: { lectures: [], isWhole: true },
  });
});

test.each([
  [{ kind: 'redirect' }, 'signedOut'],
  [text(401), 'signedOut'],
  [text(403), 'notAllowed'],
  [text(429), 'tooMany'],
  [text(500), 'unreachable'],
  [{ kind: 'none' }, 'unreachable'],
  [text(404), 'changed'],
  [text(200, '<html>'), 'changed'],
  [text(200, '{"data":{}}'), 'changed'],
] as const)('%o means %s', (answer, reason) => {
  expect(readLectures(answer)).toEqual({ ok: false, reason });
});

test('the list is named by the address where the sign-in ends, and by no other', () => {
  expect(sectionIn(ECHO_HOME)).toBe(SECTION);
  for (const other of [
    undefined,
    'about:blank',
    'https://echo360.net.au/lti/5',
    'https://echo360.net.au/section/home',
    `https://echo360.net.au/lesson/${SECTION}/classroom`,
    `https://example.com/section/${SECTION}/home`,
    `http://echo360.net.au/section/${SECTION}/home`,
  ])
    expect(sectionIn(other)).toBeUndefined();
});

test('a tool is Echo360 only when Moodle’s page leads to that site', () => {
  const to = (address: string) => leadsToEcho(toolPage(address));
  expect(to('https://echo360.net.au/lti/5')).toEqual({ ok: true, value: true });
  for (const other of [
    'https://tutors.example.com/connect',
    'https://echo360.net.au.example.com/lti/5',
    'https://example.com/?to=https://echo360.net.au/',
    'http://echo360.net.au/lti/5',
  ])
    expect(to(other)).toEqual({ ok: true, value: false });
  expect(
    leadsToEcho(toolPage('https://echo360.net.au/lti', 'ltiInitiateLoginForm')),
  ).toEqual({ ok: true, value: true });
  for (const strange of [
    '',
    '<p>Sorry</p>',
    '<form action="https://echo360.net.au/lti/5"></form>',
    toolPage('/lti/5'),
    toolPage('https://echo360.net.au/lti/5') + toolPage('https://example.com/'),
  ])
    expect(leadsToEcho(strange)).toEqual({ ok: false, reason: 'changed' });
});
