import { load } from 'cheerio/slim';
import * as v from 'valibot';
import type { Announcement } from '../core/announcements';
import type {
  EdModule,
  Lesson,
  LessonDue,
  LessonsFound,
  Question,
  ReadableLesson,
  Slide,
  SlideKind,
  Submission,
  WorkLesson,
} from '../core/material';
import { type Read, type Reason, read, unread } from '../core/reading';
import { type PointInTime, pointInTime } from '../core/time';
import { type EdCourse, edUnit } from '../core/units';
import { ED_START, unitCode } from '../university/monash';
import {
  type Answer,
  type EdRequest,
  type Gate,
  THREADS_AT_ONCE,
} from './gate';

/** Who is signed in to Ed, and all courses, archived ones included. */
export type EdAccount = Readonly<{ accountId: number; courses: EdCourse[] }>;

/** The staff announcements of one course. */
export type EdAnnouncements = Readonly<{
  announcements: Announcement[];
  /** False when the list was cut off before its end. */
  complete: boolean;
}>;

export interface Ed {
  account(token: string): Promise<Read<EdAccount>>;
  announcements(
    token: string,
    courseId: number,
  ): Promise<Read<EdAnnouncements>>;
  /** The lists of one course. Without the lessons feature they are empty. */
  lessons(token: string, courseId: number): Promise<Read<LessonsFound>>;
  /** The slides of one lesson. The type lets no timed one in. */
  slides(token: string, lesson: ReadableLesson): Promise<Read<Slide[]>>;
  /**
   * The questions of the quiz on one slide, with the student's own answers. The
   * type lets no lesson in that limits the attempts.
   */
  quiz(
    token: string,
    lesson: WorkLesson,
    slide: number,
  ): Promise<Read<Question[]>>;
  /**
   * What the student handed in last for a code task, if anything. Of whom is
   * not for the caller to say: it is the account that was read before.
   */
  submission(
    token: string,
    lesson: WorkLesson,
    task: number,
  ): Promise<Read<{ last?: Submission }>>;
}

const Ends = v.object({ exp: v.pipe(v.number(), v.finite(), v.minValue(1)) });

/**
 * When a sign-in ends, which it says itself in its middle part (E4). Nothing
 * else of it is looked at. Undefined when that cannot be read.
 */
export function signInEnds(token: string): PointInTime | undefined {
  const [, middle = ''] = token.split('.');
  try {
    const written = atob(middle.replaceAll('-', '+').replaceAll('_', '/'));
    const parsed = v.safeParse(Ends, JSON.parse(written));
    return parsed.success ? pointInTime(parsed.output.exp * 1000) : undefined;
  } catch {
    return undefined;
  }
}

/** No list is followed further than this. */
const MOST_PARTS = 20;

export function createEd(gate: Gate<EdRequest>): Ed {
  /** Whose sign-in it is, as Ed itself said last. */
  let own: Readonly<{ token: string; accountId: number }> | undefined;
  return {
    account: async (token) => {
      const found = readAccount(await gate({ ed: 'account', token }));
      if (found.ok) own = { token, accountId: found.value.accountId };
      return found;
    },
    announcements: async (token, courseId) => {
      const found = new Map<string, Announcement>();
      const seen = new Set<number>();
      let sortKey = '';
      for (let part = 0; part < MOST_PARTS; part += 1) {
        const answer = await gate({
          ed: 'staffThreads',
          token,
          courseId,
          offset: part * THREADS_AT_ONCE,
          ...(sortKey ? { sortKey } : {}),
        });
        const threads = readThreads(answer, courseId);
        if (!threads.ok) return threads;
        const { ids, announcements } = threads.value;
        // Threads were added meanwhile, or Ed gave the same part again.
        const moved = sortKey !== '' && threads.value.sortKey !== sortKey;
        if (
          moved ||
          (part > 0 && ids.length > 0 && ids.every((id) => seen.has(id)))
        )
          break;
        for (const id of ids) seen.add(id);
        for (const one of announcements) found.set(one.id, one);
        if (ids.length < THREADS_AT_ONCE)
          return read({ announcements: [...found.values()], complete: true });
        sortKey = threads.value.sortKey;
      }
      return read({ announcements: [...found.values()], complete: false });
    },
    lessons: async (token, courseId) =>
      readLessons(await gate({ ed: 'lessons', token, courseId })),
    slides: async (token, { id }) =>
      readSlides(await gate({ ed: 'lesson', token, lessonId: id }), id),
    quiz: async (token, _lesson, slideId) => {
      const questions = await gate({ ed: 'questions', token, slideId });
      const reason = refusal(questions);
      if (reason) return unread(reason);
      return readQuiz(questions, await gate({ ed: 'answers', token, slideId }));
    },
    submission: async (token, _lesson, taskId) => {
      if (own?.token !== token) throw new Error('Nobody knows whose this is');
      const { accountId } = own;
      const found = readSubmissions(
        await gate({ ed: 'submissions', token, accountId, taskId }),
        accountId,
      );
      if (!found.ok) return found;
      const { last, feedback } = found.value;
      if (!last) return read({});
      if (!feedback) return read({ last });
      // Ed sends it also when its own page does not show it to the student yet.
      const shown = readShown(
        await gate({ ed: 'task', token, taskId }),
        feedback,
      );
      return shown.ok ? read({ last: { ...last, ...shown.value } }) : shown;
    },
  };
}

function refusal(answer: Answer): Reason | undefined {
  if (answer.kind === 'none') return 'unreachable';
  if (answer.kind === 'redirect') return 'changed';
  if (answer.status === 200) return undefined;
  // Without a sign-in, or with one Ed does not take (looked at 2026-12-27).
  // Nothing else counts as signed out (D-09).
  if (answer.status === 401) return 'signedOut';
  if (answer.status === 403) return 'notAllowed';
  if (answer.status === 429) return 'tooMany';
  if (answer.status >= 500) return 'unreachable';
  return 'changed';
}

const Id = v.pipe(v.number(), v.integer(), v.minValue(1));
const Written = v.optional(v.nullable(v.string(), ''), '');
/** Ed sends far more, the student's name and address too. It is not kept. */
const Account = v.object({
  user: v.object({ id: Id }),
  courses: v.array(
    v.object({
      course: v.object({
        id: Id,
        code: v.string(),
        name: v.string(),
        session: Written,
        year: Written,
      }),
    }),
  ),
});

export function readAccount(answer: Answer): Read<EdAccount> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const parsed = v.safeParse(
    Account,
    parseJson(answer.kind === 'text' ? answer.text : ''),
  );
  if (!parsed.success) return unread('changed');
  const { user, courses } = parsed.output;
  return read({
    accountId: user.id,
    courses: courses.map(({ course: { id, code, name, session, year } }) => {
      const found = unitCode(code, name);
      return {
        id,
        written: code.trim(),
        name: name.trim(),
        session,
        year,
        ...(found ? { code: found } : {}),
      };
    }),
  });
}

/** The kinds of all threads; more is looked at only of announcements (N-05). */
const Threads = v.object({
  sort_key: Written,
  threads: v.array(v.looseObject({ id: Id, type: v.string() })),
});
/** Ed writes times with their zone. One without could be any time (D-11). */
const Time = v.pipe(
  v.string(),
  v.regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/),
  v.transform((written) => Date.parse(written)),
  v.number(),
);
const Thread = v.object({
  id: Id,
  title: v.string(),
  content: v.string(),
  created_at: Time,
  is_seen: v.boolean(),
});

/** One part of the list of staff threads. Only announcements leave here. */
export function readThreads(
  answer: Answer,
  courseId: number,
): Read<{ ids: number[]; sortKey: string; announcements: Announcement[] }> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const parsed = v.safeParse(
    Threads,
    parseJson(answer.kind === 'text' ? answer.text : ''),
  );
  if (!parsed.success) return unread('changed');
  const { threads, sort_key: sortKey } = parsed.output;
  const announcements: Announcement[] = [];
  for (const thread of threads) {
    if (thread.type !== 'announcement') continue;
    const known = v.safeParse(Thread, thread);
    if (!known.success) return unread('changed');
    const { id, title, content, created_at, is_seen } = known.output;
    announcements.push({
      id: `ed:${id}`,
      unit: edUnit(courseId),
      title: title.trim(),
      html: toHtml(content),
      postedAt: pointInTime(created_at),
      link: new URL(`courses/${courseId}/discussion/${id}`, ED_START).href,
      read: is_seen,
    });
  }
  return read({ ids: threads.map(({ id }) => id), sortKey, announcements });
}

const Maybe = <T extends v.GenericSchema>(schema: T) => v.nullish(schema);
/** What is looked at of a lesson in the list (field names: 2026-12-30). */
const InList = v.object({
  id: Id,
  title: Written,
  module_id: Maybe(v.number()),
  index: Maybe(v.number()),
  state: v.string(),
  status: v.string(),
  openable: Maybe(v.boolean()),
  is_hidden: Maybe(v.boolean()),
  is_unlisted: Maybe(v.boolean()),
  // Unlike anything but a clear "no", which makes it count as timed.
  is_timed: v.optional(v.unknown()),
  timer_duration: Maybe(v.number()),
  slide_count: v.pipe(v.number(), v.integer(), v.minValue(0)),
  first_viewed_at: Maybe(v.string()),
  last_viewed_slide_id: Maybe(v.number()),
  updated_at: Maybe(v.string()),
  // Of any kind: one that cannot be read must not cost the whole list (P-32).
  due_at: v.optional(v.unknown()),
  effective_due_at: v.optional(v.unknown()),
  locked_at: v.optional(v.unknown()),
  effective_locked_at: v.optional(v.unknown()),
  kind: v.optional(v.unknown()),
  attempts: v.optional(v.unknown()),
  attempts_remaining: v.optional(v.unknown()),
});
const Lessons = v.object({
  lessons: v.array(InList),
  modules: v.array(v.object({ id: Id, name: Written })),
});
/** Longer than any test: then the number means something else. */
const MOST_MINUTES = 600;

/** The first of these that Ed has set. Undefined when it has set none. */
function firstDate(...written: unknown[]): LessonDue | undefined {
  const set = written.find(
    (one) => one !== undefined && one !== null && one !== '',
  );
  if (set === undefined) return undefined;
  const at = v.safeParse(Time, set);
  return at.success ? { at: pointInTime(at.output) } : { unread: true };
}

/**
 * The deadline of a lesson: the date that holds for this student before the
 * general one, and a closing date only where there is no other (P-32).
 */
function dueOf(one: v.InferOutput<typeof InList>): LessonDue | undefined {
  const due = firstDate(one.effective_due_at, one.due_at);
  if (due) return due;
  const closing = firstDate(one.effective_locked_at, one.locked_at);
  return closing && { ...closing, closes: true };
}

/** The lessons of one course, in the order of Ed's own page. */
export function readLessons(answer: Answer): Read<LessonsFound> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const parsed = v.safeParse(
    Lessons,
    parseJson(answer.kind === 'text' ? answer.text : ''),
  );
  if (!parsed.success) return unread('changed');
  const last = Number.POSITIVE_INFINITY;
  const lessons = parsed.output.lessons
    // Ed's own page does not list these for a student.
    .filter((one) => !one.is_hidden && !one.is_unlisted)
    .sort((a, b) => {
      const [first, second] = [a.index ?? last, b.index ?? last];
      return first === second ? 0 : first - second;
    })
    .map((one): Lesson => {
      const timed = one.is_timed !== false;
      const minutes = one.timer_duration ?? 0;
      const later = one.state === 'scheduled';
      const due = dueOf(one);
      return {
        id: one.id,
        name: one.title.trim(),
        ...(one.module_id ? { module: one.module_id } : {}),
        open: !later && one.openable !== false,
        ...(later ? { later } : {}),
        timed,
        ...(timed && minutes > 0 && minutes <= MOST_MINUTES ? { minutes } : {}),
        status:
          one.status === 'completed'
            ? 'done'
            : one.first_viewed_at || one.last_viewed_slide_id
              ? 'begun'
              : 'new',
        slides: one.slide_count,
        // Anything but a clear "no limit" counts as one.
        ...(one.kind === 'content' &&
        one.attempts === null &&
        one.attempts_remaining === null
          ? { free: true as const }
          : {}),
        ...(due ? { due } : {}),
        // Without the date, which is no reason to read the slides again.
        sign: JSON.stringify([
          one.title,
          one.updated_at,
          one.slide_count,
          one.state,
          one.status,
          one.last_viewed_slide_id,
        ]),
      };
    });
  const modules: EdModule[] = parsed.output.modules.map(({ id, name }) => ({
    id,
    name: name.trim(),
  }));
  return read({ modules, lessons });
}

const KINDS: Record<string, SlideKind> = {
  document: 'text',
  pdf: 'pdf',
  video: 'video',
  webpage: 'web',
  code: 'code',
  quiz: 'quiz',
};
const OneLesson = v.object({
  lesson: v.object({
    id: Id,
    is_timed: v.optional(v.unknown()),
    slides: v.array(
      v.object({
        id: Id,
        type: v.string(),
        title: Written,
        index: Maybe(v.number()),
        is_hidden: Maybe(v.boolean()),
        status: Written,
        content: Written,
        /** What stands above the questions of a quiz. */
        passage: Written,
        challenge_id: v.optional(v.unknown()),
        file_url: Written,
        video_url: Written,
      }),
    ),
  }),
});

/** The slides of the lesson `id`. Of one that is timed by now, nothing. */
export function readSlides(answer: Answer, id: number): Read<Slide[]> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const parsed = v.safeParse(
    OneLesson,
    parseJson(answer.kind === 'text' ? answer.text : ''),
  );
  if (!parsed.success) return unread('changed');
  const { lesson } = parsed.output;
  if (lesson.id !== id || lesson.is_timed !== false) return unread('changed');
  return read(
    lesson.slides
      .filter((slide) => !slide.is_hidden)
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .map((slide): Slide => {
        const kind = has(KINDS, slide.type)
          ? (KINDS[slide.type] ?? 'other')
          : 'other';
        // A code task has its instructions there, others maybe a few words.
        const content = kind === 'quiz' ? slide.passage : slide.content;
        const html =
          kind === 'text' || isEdText(content) ? toHtml(content) : undefined;
        return {
          id: slide.id,
          name: slide.title.trim(),
          kind,
          done: slide.status === 'completed',
          ...(kind === 'text' || html ? { html: html ?? '' } : {}),
          ...(kind === 'code' && v.is(Id, slide.challenge_id)
            ? { task: slide.challenge_id }
            : {}),
          ...(kind === 'pdf' && URL.canParse(slide.file_url)
            ? { file: slide.file_url }
            : {}),
          ...(kind === 'video' && URL.canParse(slide.video_url)
            ? { video: slide.video_url }
            : {}),
        };
      }),
  );
}

const Questions = v.object({
  questions: v.array(
    v.object({ id: Id, index: Maybe(v.number()), data: v.unknown() }),
  ),
});
/**
 * What is read of a question that can be shown. Ed also sends the solution and
 * an explanation once it was answered (looked at 2026-12-31). As they are not
 * named here, they go no further.
 */
const Choice = v.object({
  type: v.literal('multiple-choice'),
  content: v.string(),
  answers: v.pipe(v.array(v.string()), v.minLength(1)),
});
const TrueFalse = v.object({
  type: v.literal('true-false'),
  content: v.string(),
});
const Answers = v.object({
  responses: v.array(
    v.object({
      question_id: Id,
      created_at: v.optional(v.unknown()),
      correct: v.optional(v.unknown()),
      data: v.optional(v.unknown()),
    }),
  ),
});
const Places = v.array(v.pipe(v.number(), v.integer(), v.minValue(0)));

/** A quiz in its order. Nothing when either of the two was not read. */
export function readQuiz(questions: Answer, answers: Answer): Read<Question[]> {
  const reason = refusal(questions) ?? refusal(answers);
  if (reason) return unread(reason);
  const json = (answer: Answer) =>
    parseJson(answer.kind === 'text' ? answer.text : '');
  const asked = v.safeParse(Questions, json(questions));
  const said = v.safeParse(Answers, json(answers));
  if (!asked.success || !said.success) return unread('changed');
  const when = (written: unknown) => {
    const at = v.safeParse(Time, written);
    return at.success ? at.output : 0;
  };
  // A quiz can be answered again. The last answer is the one that counts.
  const last = new Map(
    said.output.responses
      .sort((a, b) => when(a.created_at) - when(b.created_at))
      .map((one) => [one.question_id, one]),
  );
  return read(
    asked.output.questions
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .map(({ id, data }) => readQuestion(id, data, last.get(id))),
  );
}

function readQuestion(
  id: number,
  data: unknown,
  said: v.InferOutput<typeof Answers>['responses'][number] | undefined,
): Question {
  const right =
    typeof said?.correct === 'boolean' ? { right: said.correct } : {};
  const choice = v.safeParse(Choice, data);
  if (choice.success) {
    const { content, answers } = choice.output;
    const chosen = v.safeParse(Places, said ? said.data : []);
    if (chosen.success && chosen.output.every((n) => n < answers.length)) {
      const answered = chosen.output.length > 0;
      return {
        id,
        kind: 'choice',
        html: wordsToHtml(content),
        choices: answers.map(wordsToHtml),
        answered,
        ...(answered ? { answer: chosen.output, ...right } : {}),
      };
    }
  }
  const claim = v.safeParse(TrueFalse, data);
  const answer = said?.data;
  if (claim.success && (!said || typeof answer === 'boolean'))
    return {
      id,
      kind: 'trueFalse',
      html: wordsToHtml(claim.output.content),
      answered: typeof answer === 'boolean',
      ...(typeof answer === 'boolean' ? { answer, ...right } : {}),
    };
  // Not its words either: some kinds have the solution among them.
  return { id, kind: 'other', html: '', answered: !!said, ...right };
}

const isEdText = (content: string) =>
  content.trimStart().startsWith('<document');
/** Parts of a quiz can also be plain words. */
const wordsToHtml = (content: string) =>
  isEdText(content)
    ? toHtml(content)
    : `<p>${escaped(content).replace(/\r?\n/g, '<br>')}</p>`;

const Submissions = v.object({
  submissions: v.array(
    v.object({
      user_id: Id,
      created_at: Time,
      status: v.string(),
      testcase_pass_count: v.optional(v.unknown()),
      testcase_total_count: v.optional(v.unknown()),
      feedback: v.optional(v.unknown()),
      feedback_provided: v.optional(v.unknown()),
      feedback_comments_count: v.optional(v.unknown()),
    }),
  ),
});
/** Ed's words (its public web program, 2027-01-01). */
const STATES: Record<string, Submission['state']> = {
  passed: 'passed',
  failed: 'failed',
  errored: 'error',
  submitted: 'submitted',
  queued: 'waiting',
  'queued-silent': 'waiting',
  marking: 'waiting',
  unmarked: 'unmarked',
};
const Count = v.pipe(v.number(), v.integer(), v.minValue(0));
const Feedback = v.object({
  content: Written,
  mark: v.optional(v.unknown()),
  criteria: v.optional(v.unknown()),
});
type Feedbacks = Readonly<Pick<Submission, 'feedback' | 'mark' | 'more'>>;

/**
 * The last of an account's submissions, with its feedback apart, because that
 * may not be for the student yet. The tests themselves are not kept: what they
 * expect is a part of the solution.
 */
export function readSubmissions(
  answer: Answer,
  accountId: number,
): Read<{ last?: Submission; feedback?: Feedbacks }> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const parsed = v.safeParse(
    Submissions,
    parseJson(answer.kind === 'text' ? answer.text : ''),
  );
  if (!parsed.success) return unread('changed');
  const { submissions } = parsed.output;
  // Somebody else's are none of our business.
  if (submissions.some(({ user_id }) => user_id !== accountId))
    return unread('changed');
  const last = submissions.sort((a, b) => b.created_at - a.created_at)[0];
  if (!last) return read({});
  const { status, testcase_pass_count: passed } = last;
  const all = last.testcase_total_count;
  const state = has(STATES, status) ? (STATES[status] ?? 'other') : 'other';
  const isTested = state === 'passed' || state === 'failed';
  return read({
    last: {
      at: pointInTime(last.created_at),
      state,
      ...(isTested && v.is(Count, passed) && v.is(Count, all) && all >= passed
        ? { tests: { passed, all } }
        : {}),
    },
    ...feedbackOf(last),
  });
}

function feedbackOf({
  feedback: written,
  feedback_provided: isProvided,
  feedback_comments_count: comments,
}: v.InferOutput<typeof Submissions>['submissions'][number]): {
  feedback?: Feedbacks;
} {
  const parsed = v.safeParse(Feedback, written);
  const { content = '', mark, criteria } = parsed.success ? parsed.output : {};
  const words = typeof mark === 'number' ? String(mark) : mark;
  const feedback: Feedbacks = {
    ...(content.trim() ? { feedback: wordsToHtml(content) } : {}),
    ...(typeof words === 'string' && words.trim()
      ? { mark: words.trim() }
      : {}),
  };
  const hasMore =
    (Array.isArray(criteria) && criteria.length > 0) ||
    (typeof comments === 'number' && comments > 0) ||
    ((isProvided === true || !!written) && Object.keys(feedback).length === 0);
  const all = { ...feedback, ...(hasMore ? { more: true as const } : {}) };
  return Object.keys(all).length > 0 ? { feedback: all } : {};
}

const Task = v.object({
  challenge: v.object({
    is_feedback_visible: v.boolean(),
    settings: v.object({ max_mark: v.optional(v.unknown()) }),
  }),
});

/** As much of the feedback as Ed's own page shows the student. */
export function readShown(
  answer: Answer,
  feedback: Feedbacks,
): Read<Feedbacks> {
  const reason = refusal(answer);
  if (reason) return unread(reason);
  const parsed = v.safeParse(
    Task,
    parseJson(answer.kind === 'text' ? answer.text : ''),
  );
  if (!parsed.success) return unread('changed');
  const { is_feedback_visible, settings } = parsed.output.challenge;
  // Staff write first and mark later. Until then Ed shows neither.
  const isReady = !settings.max_mark || feedback.mark || !feedback.feedback;
  return read(is_feedback_visible && isReady ? feedback : {});
}

/** Ed's own names for parts of a text that HTML has too. */
const SAME = {
  paragraph: 'p',
  blockquote: 'blockquote',
  callout: 'blockquote',
  spoiler: 'blockquote',
  pre: 'pre',
  table: 'table',
  'table-row': 'tr',
  figure: 'p',
  bold: 'b',
  italic: 'i',
  underline: 'u',
  strike: 's',
  code: 'code',
  math: 'code',
  sup: 'sup',
  sub: 'sub',
} as const;
/** They only hold text. */
const PLAIN = new Set(['span', 'span-ref', 'label', 'mention']);
/** What cannot be shown here. The page writes a line for it (P-14). */
const PARTS = {
  file: 'file',
  'web-snippet': 'web',
  cast: 'recording',
  codecast: 'recording',
  poll: 'poll',
} as const;

const escaped = (text: string) =>
  text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
const has = <T extends object>(
  table: T,
  name: string,
): name is string & keyof T => Object.hasOwn(table, name);

/**
 * Ed's text, which is XML with names of its own, as HTML. The names are those
 * of its web app (looked at 2026-12-27). What is not known keeps its words and
 * gets a line, so that nothing vanishes (P-14).
 */
export function toHtml(content: string): string {
  if (!content.trim()) return '';
  const $ = load(content, { xml: true });
  type Node = ReturnType<typeof $.root>[0]['children'][number];
  const part = (kind: string, name = '', address = '') =>
    `<object type="${kind}" title="${escaped(name)}"${address && ` data="${escaped(address)}"`}></object>`;
  const all = (nodes: readonly Node[]) => nodes.map(one).join('');
  const one = (node: Node): string => {
    if (node.type === 'text') return escaped(node.data);
    if (node.type === 'cdata') return all(node.children);
    if (node.type !== 'tag') return '';
    const { name, attribs, children } = node;
    const attribute = (as: string, value: string | undefined) =>
      value ? ` ${as}="${escaped(value)}"` : '';
    const inside = () => all(children);
    if (has(SAME, name)) return `<${SAME[name]}>${inside()}</${SAME[name]}>`;
    // The address of a video, from which the page makes its player (D-13).
    if (name === 'video') return part('video', attribs.title, attribs.src);
    if (has(PARTS, name)) return part(PARTS[name], attribs.filename);
    if (PLAIN.has(name)) return inside();
    switch (name) {
      case 'break':
        return '<br>';
      case 'rule':
        return '<hr>';
      case 'heading': {
        // The title of the announcement stands above them.
        const level = Math.min(Math.max(Number(attribs.level) || 1, 1), 4) + 2;
        return `<h${level}>${inside()}</h${level}>`;
      }
      case 'list': {
        const tag = /^(number|ordered)$/.test(attribs.style ?? '')
          ? 'ol'
          : 'ul';
        return `<${tag}${attribute('start', attribs.start)}>${inside()}</${tag}>`;
      }
      case 'list-item':
        return `<li${attribute('value', attribs.value)}>${inside()}</li>`;
      case 'table-cell': {
        const tag = attribs.header === 'true' ? 'th' : 'td';
        const spans =
          attribute('colspan', attribs['col-span']) +
          attribute('rowspan', attribs['row-span']);
        return `<${tag}${spans}>${inside()}</${tag}>`;
      }
      case 'link':
        return `<a${attribute('href', attribs.href)}>${inside()}</a>`;
      case 'image':
        return `<img${attribute('src', attribs.src)}${attribute('alt', attribs.alt)}${attribute('width', attribs.width)}${attribute('height', attribs.height)}>`;
      case 'snippet': {
        const files = children.flatMap((child) =>
          child.type === 'tag' ? [child] : [],
        );
        const code = files.find((file) => file.attribs.id === 'code');
        const more = files.length > (code ? 1 : 0) ? part('other') : '';
        return `<pre>${escaped($(code ?? node).text())}</pre>${more}`;
      }
      default:
        return inside() + part('other');
    }
  };
  const [root, ...others] = $.root().children().toArray();
  return root?.name === 'document' && others.length === 0
    ? all(root.children)
    : part('other');
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
