import type { Answer, EdRequest } from './gate';

/**
 * A made-up Ed for tests: invented courses, in the forms seen on 2026-12-27.
 * No real answer was copied.
 */

/** In the form of a sign-in, and nobody's. */
export const TOKEN = 'made-up.sign-in.nobody';

export type MadeUpCourse = Readonly<{
  id: number;
  code: string;
  name: string;
  session?: string | null;
  year?: string | null;
}>;

export const ED_COURSES = {
  boats: {
    id: 9001,
    code: 'ABC1234',
    name: 'Boats and Tides',
    session: 'Semester 2',
    year: '2026',
  },
  /** On Ed only. */
  sails: {
    id: 9002,
    code: 'ABC77** S2 2026',
    name: 'Sails',
    session: 'Semester 2',
    year: '2026',
  },
} satisfies Record<string, MadeUpCourse>;

const text = (status: number, body: unknown): Answer => ({
  kind: 'text',
  status,
  text: JSON.stringify(body),
});

export const SIGNED_OUT = text(401, {
  code: 'unknown',
  message: 'Invalid token',
});
export const TOO_MANY = text(429, { code: 'rate_limit', message: 'Made up' });

export const accountAnswer = (
  userId: number,
  courses: readonly MadeUpCourse[],
) =>
  text(200, {
    user: { id: userId, name: 'Nobody Real', email: 'nobody@example.com' },
    courses: courses.map((course) => ({
      course: { ...course, status: 'active', features: {} },
      role: { role: 'student' },
    })),
    realms: [],
    time: '2026-11-15T00:00:00Z',
  });

export type MadeUpEd = {
  userId?: number;
  courses?: readonly MadeUpCourse[];
  /** Answers to give instead, one after another. The last one stays. */
  instead?: readonly Answer[];
};

/** A gate to the made-up Ed that counts its requests. */
export function madeUpEdGate({
  userId = 70,
  courses = Object.values(ED_COURSES),
  instead = [],
}: MadeUpEd) {
  const requests: EdRequest[] = [];
  const gate = async (request: EdRequest) => {
    const answer = instead[Math.min(requests.length, instead.length - 1)];
    requests.push(request);
    if (answer) return answer;
    return request.token === TOKEN
      ? accountAnswer(userId, courses)
      : SIGNED_OUT;
  };
  return { gate, requests };
}
