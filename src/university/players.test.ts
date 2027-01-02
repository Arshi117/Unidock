import { expect, test } from 'vitest';
import {
  isLectureId,
  isPicturePath,
  originalOf,
  pictureOf,
  playerOf,
  saysItFailed,
  videoAt,
} from './players';

const ID = 'aB3_-fGh1jK';
const UUID = '0a1b2c3d-0000-4000-8000-00000000000a';
const YOUTUBE = { on: 'youtube', id: ID };

test.each([
  [`https://www.youtube.com/watch?v=${ID}`, {}],
  [`https://www.youtube.com/watch?v=${ID}&feature=youtu.be`, {}],
  [`https://www.youtube.com/watch?v=${ID}&list=PL1&index=2`, {}],
  [`https://www.youtube.com/watch?time_continue=43&v=${ID}`, { start: 43 }],
  [`https://youtube.com/watch?v=${ID}&t=1h2m3s`, { start: 3723 }],
  [`https://m.youtube.com/watch?v=${ID}&t=0`, {}],
  [`https://youtu.be/${ID}?si=Made-Up&t=444`, { start: 444 }],
  [`https://www.youtube.com/embed/${ID}?si=made&start=90`, { start: 90 }],
  [`https://www.youtube-nocookie.com/embed/${ID}?t=soon`, {}],
  [`https://www.youtube.com/shorts/${ID}`, {}],
  [`https://www.youtube.com/live/${ID}`, {}],
  [`http://www.youtube.com/v/${ID}`, {}],
])('%s is a video on YouTube', (address, more) => {
  expect(videoAt(address)).toEqual({ ...YOUTUBE, ...more });
});

test.each([
  ['Viewer', {}],
  ['Embed', { start: 75 }],
])('a %s page of Panopto is a video', (page, more) => {
  const start = 'start' in more ? '&autoplay=false&start=75.5' : '';
  expect(
    videoAt(
      `https://monash.au.panopto.com/Panopto/Pages/${page}.aspx?id=${UUID}${start}`,
    ),
  ).toEqual({ on: 'panopto', id: UUID, ...more });
});

test('a lecture of Echo360 is known by its number', () => {
  const id = 'G_0a1b_2026-10-12T09:00:00.000_2026-10-12T10:00:00.000';
  const video = { on: 'echo360', id } as const;
  expect(playerOf(video)).toBe(
    `https://echo360.net.au/lesson/${encodeURIComponent(id)}/classroom`,
  );
  expect(videoAt(playerOf(video))).toEqual(video);
});

test.each([
  // Lists, a channel and pages that are no video.
  'https://www.youtube.com/playlist?list=PL1',
  'https://www.youtube.com/embed/videoseries?list=PL1',
  'https://www.youtube.com/embed/live_stream?channel=UC1',
  'https://www.youtube.com/@madeup',
  'https://www.youtube.com/watch',
  `https://monash.au.panopto.com/Panopto/Pages/Viewer.aspx?pid=${UUID}`,
  `https://monash.au.panopto.com/Panopto/Pages/Auth/Login.aspx?id=${UUID}`,
  'https://echo360.net.au/section/made/home',
  'https://echo360.net.au/media/made/public',
  // Sites that only look like them.
  `https://www.youtube.com.example.com/watch?v=${ID}`,
  `https://example.com/www.youtube.com/watch?v=${ID}`,
  `https://www.youtube.com@example.com/watch?v=${ID}`,
  `https://www.youtube.com:8443/watch?v=${ID}`,
  `https://other.panopto.com/Panopto/Pages/Viewer.aspx?id=${UUID}`,
  // Numbers with something else in them.
  `https://www.youtube.com/watch?v=${ID}1`,
  'https://www.youtube.com/watch?v=aB3_-fGh1j%22',
  'https://www.youtube.com/embed/..%2F..%2Flogin',
  `https://monash.au.panopto.com/Panopto/Pages/Viewer.aspx?id=${UUID}%26x=1`,
  'https://echo360.net.au/lesson/..%2Flogin/classroom',
  'https://echo360.net.au/lesson/%E0%A4%A/classroom',
  // No address of a page.
  `javascript:alert(1)//www.youtube.com/watch?v=${ID}`,
  `/watch?v=${ID}`,
  '',
])('%s is no video for a player', (address) => {
  expect(videoAt(address)).toBeUndefined();
});

test('the player and the original are made from the number and the start alone', () => {
  const video = { on: 'youtube', id: ID, start: 90 } as const;
  expect(playerOf(video)).toBe(
    `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&enablejsapi=1&rel=0&start=90`,
  );
  expect(originalOf(video)).toBe(`https://www.youtube.com/watch?v=${ID}&t=90s`);
  const other = { on: 'panopto', id: UUID } as const;
  expect(playerOf(other)).toBe(
    `https://monash.au.panopto.com/Panopto/Pages/Embed.aspx?id=${UUID}&autoplay=true`,
  );
  expect(originalOf(other)).toBe(
    `https://monash.au.panopto.com/Panopto/Pages/Viewer.aspx?id=${UUID}`,
  );
});

test('the address of a picture is made from the number, or from a path at Echo360', () => {
  expect(pictureOf({ on: 'youtube', id: ID, start: 90 })).toBe(
    `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`,
  );
  expect(pictureOf({ on: 'panopto', id: UUID })).toBe(
    `https://monash.au.panopto.com/Panopto/PublicAPI/SessionPreviewImage?id=${UUID}`,
  );
  const lecture = { on: 'echo360', id: 'G_1' } as const;
  expect(pictureOf({ ...lecture, picture: '/a.b/c-1/1/poster1.jpg' })).toBe(
    'https://content.echo360.net.au/a.b/c-1/1/poster1.jpg',
  );
  expect(pictureOf(lecture)).toBeUndefined();
});

test.each([
  ['/0000.0a1b/0c2d-3e/1/poster1.jpg', true],
  ['/a/b.PNG', true],
  ['/a:b=1/c+d%20e~f/1/poster1.jpg', true],
  ['/poster1.jpg', false],
  ['//example.com/a.jpg', false],
  ['@example.com/a/b.jpg', false],
  ['/a/../b.jpg', false],
  ['/a/b.jpg?to=1', false],
  ['/a/%2e%2e/b.jpg', false],
  ['/a/b.svg', false],
  ['/a/b', false],
  [`/a/${'b'.repeat(300)}.jpg`, false],
])('%s as the path of a picture: %s', (path, isOne) => {
  expect(isPicturePath(path)).toBe(isOne);
});

test('only the player’s own word for a fault counts as one', () => {
  expect(saysItFailed('{"event":"onError","info":150,"id":1}')).toBe(true);
  for (const other of [
    '{"event":"onReady"}',
    '{"event":"infoDelivery","info":{"error":1}}',
    'onError',
    'null',
    { event: 'onError' },
    undefined,
  ])
    expect(saysItFailed(other)).toBe(false);
});

test.each([
  ['G_1f-2_2026-10-12T09:00:00.000_2026-10-12T10:00:00.000', true],
  ['', false],
  ['../login', false],
  ['a/b', false],
  ['a?b', false],
  ['a b', false],
  ['a%2Fb', false],
  ['a'.repeat(201), false],
  [5, false],
])('%s as the number of a lecture: %s', (id, isOne) => {
  expect(isLectureId(id)).toBe(isOne);
});
