import type { Answer, EchoRequest } from './gate';

/**
 * A made-up Echo360 for tests, in the shape that its list had on 2027-01-01.
 * Every number, name and time is invented.
 */

export const SECTION = '0a1b2c3d-0000-4000-8000-00000000000a';
export const OTHER_SECTION = '0a1b2c3d-0000-4000-8000-00000000000b';
export const ECHO_HOME = `https://echo360.net.au/section/${SECTION}/home`;

/** Where the picture of every made-up lecture lies. */
export const PICTURE_PATH =
  '/0000.0a1b2c3d-0000-4000-8000-0000000000cc/0a1b2c3d-0000-4000-8000-0000000000dd/1/poster1.jpg';

/** As Echo360 writes the number of a lecture that was planned ahead. */
export const lectureId = (day: string) =>
  `G_0a1b2c3d-0000-4000-8000-0000000000aa_0a1b2c3d-0000-4000-8000-0000000000bb_${day}T09:00:00.000_${day}T10:00:00.000`;

export const lectureEntry = (
  day: string,
  name: string | null,
  more: Record<string, unknown> = {},
) => ({
  lesson: {
    lesson: {
      id: lectureId(day),
      institutionId: '0a1b2c3d-0000-4000-8000-0000000000cc',
      sectionId: SECTION,
      name,
      displayName: name ?? 'Recording',
      timing: { start: `${day}T09:00:00.000`, end: `${day}T10:00:00.000` },
    },
    medias: [
      {
        id: '0a1b2c3d-0000-4000-8000-0000000000dd',
        mediaType: 'Video',
        title: name,
        isRead: true,
        thumbnailUri: `https://store.example.com${PICTURE_PATH}`,
      },
    ],
    userSectionRole: 'Student',
    hasContent: true,
    hasVideo: true,
    isLive: false,
    startTimeUTC: `${day}T00:00:00.000Z`,
    endTimeUTC: `${day}T01:00:00.000Z`,
    ...more,
  },
  type: 'SyllabusLessonType',
});

export const listOf = (...data: unknown[]): Answer => ({
  kind: 'text',
  status: 200,
  text: JSON.stringify({ status: 'ok', message: '', data }),
});

/** Answers as `signedIn` says at the moment of each request. */
export function madeUpEcho(
  signedIn: () => boolean,
  answer: (section: string) => Answer = () =>
    listOf(
      lectureEntry('2026-10-05', 'Boats'),
      lectureEntry('2026-10-12', 'Tides'),
    ),
) {
  const requests: EchoRequest[] = [];
  const gate = async (request: EchoRequest): Promise<Answer> => {
    requests.push(request);
    return signedIn() ? answer(request.section) : { kind: 'redirect' };
  };
  return { gate, requests };
}
