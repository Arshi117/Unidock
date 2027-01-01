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

export type MadeUpSlide = Readonly<{
  id: number;
  type?: string;
  title?: string;
  status?: string;
  content?: string;
  file_url?: string;
  video_url?: string;
  is_hidden?: boolean;
  index?: number;
  passage?: string;
  /** Of a quiz. */
  questions?: readonly MadeUpQuestion[];
  /** Of a code task. */
  challenge_id?: unknown;
}>;
export type MadeUpSubmission = Readonly<{
  status?: string;
  created_at?: string;
  user_id?: number;
  testcase_pass_count?: unknown;
  testcase_total_count?: unknown;
  feedback?: unknown;
  feedback_provided?: unknown;
  feedback_comments_count?: unknown;
}>;
/** With `said` the student has answered it. */
export type MadeUpQuestion = Readonly<{
  id: number;
  index?: number;
  type?: string;
  content?: unknown;
  answers?: unknown;
  said?: unknown;
  correct?: boolean | null;
}>;
export type MadeUpLesson = Readonly<{
  id: number;
  title?: string;
  module_id?: number | null;
  index?: number | null;
  state?: string;
  status?: string;
  openable?: boolean;
  is_hidden?: boolean;
  is_unlisted?: boolean;
  is_timed?: unknown;
  timer_duration?: number;
  slide_count?: number;
  first_viewed_at?: string | null;
  last_viewed_slide_id?: number | null;
  updated_at?: string | null;
  due_at?: unknown;
  effective_due_at?: unknown;
  locked_at?: unknown;
  effective_locked_at?: unknown;
  slides?: readonly MadeUpSlide[];
  kind?: unknown;
  attempts?: unknown;
  attempts_remaining?: unknown;
}>;
export type MadeUpModule = Readonly<{ id: number; name: string }>;

const DOCUMENT =
  '<document version="2.0"><paragraph>Made up.</paragraph></document>';
/** In the form of the look on 2026-12-30: names and kinds of fields only. */
const lessonFields = ({ slides = [{ id: 1 }], ...lesson }: MadeUpLesson) => ({
  attempt_id: null,
  attempts: null,
  attempts_remaining: null,
  course_id: 9001,
  created_at: '2026-07-01T09:00:00+10:00',
  due_at: null,
  effective_due_at: null,
  effective_locked_at: null,
  first_viewed_at: null,
  index: null,
  is_hidden: false,
  is_timed: false,
  is_unlisted: false,
  kind: 'content',
  last_viewed_slide_id: null,
  locked_at: null,
  module_id: null,
  openable: true,
  slide_count: slides.length,
  state: 'active',
  status: 'unattempted',
  // A number also where no clock runs.
  timer_duration: 60,
  timer_expiration_access: true,
  title: `Made-up lesson ${lesson.id}`,
  updated_at: null,
  user_id: 3,
  ...lesson,
});
export const lessonsAnswer = (
  lessons: readonly MadeUpLesson[],
  modules: readonly MadeUpModule[] = [],
) =>
  text(200, {
    lessons: lessons.map((lesson) => ({
      ...lessonFields(lesson),
      slides: [],
    })),
    modules: modules.map((module) => ({ course_id: 9001, ...module })),
  });
export const lessonAnswer = (lesson: MadeUpLesson) =>
  text(200, {
    lesson: {
      ...lessonFields(lesson),
      slides: (lesson.slides ?? [{ id: 1 }]).map(
        ({ questions: _, ...slide }, index) => ({
          type: 'document',
          title: `Made-up slide ${slide.id}`,
          index,
          is_hidden: false,
          status: 'unseen',
          content: DOCUMENT,
          file_url: '',
          passage: '',
          response: null,
          ...slide,
        }),
      ),
    },
  });

/** What must never be kept: it stands in every answer about a quiz. */
export const SOLUTION = 'made-up solution';
/** In the form of the look on 2026-12-31: names and kinds of fields only. */
export const questionsAnswer = (questions: readonly MadeUpQuestion[]) =>
  text(200, {
    questions: questions.map(
      ({ said: _, correct: __, id, index, ...data }, n) => ({
        id,
        lesson_slide_id: 1,
        index: index ?? n + 1,
        voided_at: null,
        auto_points: null,
        data: {
          type: 'multiple-choice',
          content: DOCUMENT,
          answers: ['One', 'Two', 'Three'].map(
            (words) =>
              `<document version="2.0"><paragraph>${words}</paragraph></document>`,
          ),
          assessed: true,
          formatted: true,
          multiple_selection: false,
          solution: [SOLUTION],
          explanation: SOLUTION,
          ...data,
        },
      }),
    ),
  });
export const answersAnswer = (questions: readonly MadeUpQuestion[]) =>
  text(200, {
    responses: questions.flatMap(({ id, said, correct = true }) =>
      said === undefined
        ? []
        : [
            {
              question_id: id,
              user_id: 70,
              created_at: '2026-10-01T09:00:00.123456+10:00',
              data: said,
              correct,
              mark_status: 'stale',
              points: null,
              solution: SOLUTION,
            },
          ],
    ),
  });

/** In the form of the look on 2027-01-01: names and kinds of fields only. */
export const submissionsAnswer = (submissions: readonly MadeUpSubmission[]) =>
  text(200, {
    submissions: submissions.map((submission, n) => ({
      id: 800 + n,
      user_id: 70,
      submitter_id: 70,
      course_id: 9001,
      challenge_id: 1,
      workspace_id: 'made-up',
      type: 'code',
      status: 'submitted',
      result: {
        passed: false,
        testcases: [{ name: 'sum', expected: SOLUTION, output: 'made up' }],
      },
      feedback: null,
      created_at: '2026-10-01T09:00:00.123456+10:00',
      marked_at: '2026-10-01T09:00:01.123456+10:00',
      is_completed: null,
      feedback_provided: false,
      testcase_pass_count: null,
      testcase_total_count: null,
      ...submission,
    })),
  });
export const taskAnswer = ({
  isShown = true,
  max_mark = '',
}: {
  isShown?: unknown;
  max_mark?: unknown;
} = {}) =>
  text(200, {
    challenge: {
      id: 1,
      content: DOCUMENT,
      explanation: SOLUTION,
      is_feedback_visible: isShown,
      settings: { max_mark, criteria: [] },
      status: 'completed',
    },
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
  /** By course. A course without any has the lessons feature off. */
  lessons?: Readonly<Record<number, readonly MadeUpLesson[]>>;
  modules?: readonly MadeUpModule[];
  /** What was handed in, by the number of the code task. */
  submissions?: Readonly<Record<number, readonly MadeUpSubmission[]>>;
  /** The same as for threads, for anything about lessons. */
  lessonsInstead?: (request: LessonsRequest, n: number) => Answer | undefined;
};
type LessonsRequest = Extract<
  EdRequest,
  {
    ed: 'lessons' | 'lesson' | 'questions' | 'answers' | 'submissions' | 'task';
  }
>;
type ThreadsRequest = Extract<EdRequest, { ed: 'staffThreads' }>;

/** A gate to the made-up Ed that counts its requests. */
export function madeUpEdGate({
  userId = 70,
  courses = Object.values(ED_COURSES),
  takes = (token) => token === TOKEN,
  instead = [],
  threads = {},
  threadsInstead,
  lessons = {},
  modules = [],
  submissions = {},
  lessonsInstead,
}: MadeUpEd) {
  const requests: EdRequest[] = [];
  const gate = async (request: EdRequest) => {
    const n = requests.filter(({ ed }) => ed === request.ed).length;
    requests.push(request);
    const answer =
      request.ed === 'account'
        ? instead[Math.min(n, instead.length - 1)]
        : request.ed === 'staffThreads'
          ? threadsInstead?.(request, n)
          : lessonsInstead?.(request, n);
    if (answer) return answer;
    if (!takes(request.token)) return SIGNED_OUT;
    if (request.ed === 'account') return accountAnswer(userId, courses);
    if (request.ed === 'lessons')
      return lessonsAnswer(lessons[request.courseId] ?? [], modules);
    if (request.ed === 'lesson') {
      const found = Object.values(lessons)
        .flat()
        .find(({ id }) => id === request.lessonId);
      return found ? lessonAnswer(found) : text(404, {});
    }
    if (request.ed === 'task') return taskAnswer();
    if (request.ed === 'submissions')
      return submissionsAnswer(submissions[request.taskId] ?? []);
    if ('slideId' in request) {
      const found = Object.values(lessons)
        .flat()
        .flatMap(({ slides = [] }) => slides)
        .find(({ id }) => id === request.slideId)?.questions;
      if (!found) return text(404, {});
      return request.ed === 'answers'
        ? answersAnswer(found)
        : questionsAnswer(found);
    }
    const { courseId, offset } = request;
    return threadsAnswer(
      (threads[courseId] ?? []).slice(offset, offset + THREADS_AT_ONCE),
    );
  };
  return { gate, requests };
}
