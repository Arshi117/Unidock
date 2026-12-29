import { type Answer, type EdRequest, THREADS_AT_ONCE } from './gate';

/**
 * A made-up Ed for tests: invented courses, in the forms seen on 2026-12-27.
 * No real answer was copied.
 */

/** In the form of a sign-in, and nobody's. Its end cannot be read. */
export const TOKEN = 'made-up.sign-in.nobody';

/** Another one of the same nobody, which says when it ends. */
export const tokenUntil = (end: number) => {
  const middle = btoa(JSON.stringify({ exp: end / 1000, of: 'nobody??>>' }));
  const written = middle.replaceAll('+', '-').replaceAll('/', '_');
  return `made-up.${written.replaceAll('=', '')}.nobody`;
};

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

export type MadeUpThread = Readonly<{
  id: number;
  type?: string;
  title?: string;
  content?: string;
  created_at?: string;
  is_seen?: boolean;
  pinned_at?: string | null;
}>;

/** One part of a list of staff threads. Ed sends the writer's name too. */
export const threadsAnswer = (
  threads: readonly MadeUpThread[],
  sortKey = 'made-up',
) =>
  text(200, {
    sort_key: sortKey,
    threads: threads.map((thread) => ({
      type: 'announcement',
      title: `Made-up news ${thread.id}`,
      content:
        '<document version="2.0"><paragraph>Made up.</paragraph></document>',
      created_at: '2026-11-14T09:30:00.123456+11:00',
      is_seen: false,
      user: { name: 'Teacher Nobody', email: 'teacher@example.com' },
      ...thread,
    })),
    users: [],
  });

export type MadeUpEd = {
  userId?: number;
  /** The sign-ins Ed takes; usually only the one above. */
  takes?: (token: string) => boolean;
  courses?: readonly MadeUpCourse[];
  /** Answers about the account to give instead. The last one stays. */
  instead?: readonly Answer[];
  /** What staff wrote, by course, in Ed's order. */
  threads?: Readonly<Record<number, readonly MadeUpThread[]>>;
  /** Another answer to a request for threads, or undefined for the usual. */
  threadsInstead?: (request: ThreadsRequest, n: number) => Answer | undefined;
};
type ThreadsRequest = Extract<EdRequest, { ed: 'staffThreads' }>;

/** A gate to the made-up Ed that counts its requests. */
export function madeUpEdGate({
  userId = 70,
  courses = Object.values(ED_COURSES),
  takes = (token) => token === TOKEN,
  instead = [],
  threads = {},
  threadsInstead,
}: MadeUpEd) {
  const requests: EdRequest[] = [];
  const gate = async (request: EdRequest) => {
    const n = requests.filter(({ ed }) => ed === request.ed).length;
    requests.push(request);
    const answer =
      request.ed === 'account'
        ? instead[Math.min(n, instead.length - 1)]
        : threadsInstead?.(request, n);
    if (answer) return answer;
    if (!takes(request.token)) return SIGNED_OUT;
    if (request.ed === 'account') return accountAnswer(userId, courses);
    const { courseId, offset } = request;
    return threadsAnswer(
      (threads[courseId] ?? []).slice(offset, offset + THREADS_AT_ONCE),
    );
  };
  return { gate, requests };
}
