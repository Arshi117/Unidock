import { describe, expect, test } from 'vitest';
import type { ReadableLesson, WorkLesson } from '../core/material';
import {
  createEd,
  readAccount,
  readLessons,
  readQuiz,
  readSlides,
  readSubmissions,
  readThreads,
  signInEnds,
  toHtml,
} from './ed';
import {
  accountAnswer,
  answersAnswer,
  lessonAnswer,
  lessonsAnswer,
  type MadeUpLesson,
  type MadeUpQuestion,
  type MadeUpSubmission,
  madeUpEdGate,
  questionsAnswer,
  SIGNED_OUT,
  SOLUTION,
  submissionsAnswer,
  TOKEN,
  TOO_MANY,
  taskAnswer,
  threadsAnswer,
  tokenUntil,
} from './ed.fixture';
import type { Answer } from './gate';

const text = (status: number, body: string): Answer => ({
  kind: 'text',
  status,
  text: body,
});

test('the account and its courses are read, and nothing personal is kept', async () => {
  const { gate, requests } = madeUpEdGate({});
  const found = await createEd(gate).account(TOKEN);
  expect(found).toEqual({
    ok: true,
    value: {
      accountId: 70,
      courses: [
        {
          id: 9001,
          written: 'ABC1234',
          code: 'ABC1234',
          name: 'Boats and Tides',
          session: 'Semester 2',
          year: '2026',
        },
        {
          id: 9002,
          written: 'ABC77** S2 2026',
          name: 'Sails',
          session: 'Semester 2',
          year: '2026',
        },
      ],
    },
  });
  expect(requests).toEqual([{ ed: 'account', token: TOKEN }]);
});

test('a sign-in says when it ends; one that does not is no fault', () => {
  const end = Date.UTC(2026, 10, 20);
  expect(signInEnds(tokenUntil(end))).toBe(end);
  const middle = (value: unknown) => `a.${btoa(JSON.stringify(value))}.b`;
  for (const other of [
    TOKEN,
    '',
    'a.b',
    middle({}),
    middle({ exp: 'soon' }),
    middle({ exp: 0 }),
    middle({ exp: null }),
    middle(null),
  ])
    expect(signInEnds(other)).toBeUndefined();
});

test('an account without courses is an empty list, not a failure', () => {
  expect(readAccount(accountAnswer(70, []))).toEqual({
    ok: true,
    value: { accountId: 70, courses: [] },
  });
});

test('the code is also found in the name, and a missing semester is no fault', () => {
  const named = {
    id: 1,
    code: 'Boats',
    name: 'ABC1234/ABC5678 Boats',
    session: null,
    year: null,
  };
  expect(readAccount(accountAnswer(70, [named]))).toMatchObject({
    value: { courses: [{ code: 'ABC1234/ABC5678', session: '', year: '' }] },
  });
});

test.each<[string, Answer, string]>([
  ['a refused sign-in', SIGNED_OUT, 'signedOut'],
  ['too many requests', TOO_MANY, 'tooMany'],
  // Only 401 counts as signed out (D-09).
  ['not allowed', text(403, '{}'), 'notAllowed'],
  ['a wrong request', text(400, '{"code":"bad_token"}'), 'changed'],
  ['a fault of Ed', text(502, 'Bad gateway'), 'unreachable'],
  ['no answer', { kind: 'none' }, 'unreachable'],
  ['sent elsewhere', { kind: 'redirect' }, 'changed'],
  ['a page in place of data', text(200, '<html></html>'), 'changed'],
  ['an answer without courses', text(200, '{"user":{"id":70}}'), 'changed'],
  [
    'a course without its number',
    text(200, '{"user":{"id":70},"courses":[{"course":{"code":"A"}}]}'),
    'changed',
  ],
  ['no account', text(200, '{"user":null,"courses":[]}'), 'changed'],
])('%s is told apart from "nothing there"', (_, answer, reason) => {
  expect(readAccount(answer)).toEqual({ ok: false, reason });
});

describe('announcements', () => {
  test('are read with their text, and a question by staff leaves nothing behind', () => {
    const found = readThreads(
      threadsAnswer([
        { id: 1, title: ' Boats leave early ', is_seen: true },
        { id: 2, type: 'question', title: 'Private words' },
        { id: 3, type: 'post' },
      ]),
      9001,
    );
    expect(found).toEqual({
      ok: true,
      value: {
        ids: [1, 2, 3],
        sortKey: 'made-up',
        announcements: [
          {
            id: 'ed:1',
            unit: 'ed:9001',
            title: 'Boats leave early',
            html: '<p>Made up.</p>',
            postedAt: Date.UTC(2026, 10, 13, 22, 30, 0, 123),
            link: 'https://edstem.org/au/courses/9001/discussion/1',
            read: true,
          },
        ],
      },
    });
    expect(JSON.stringify(found)).not.toMatch(/Private|Teacher|example/);
  });

  test.each<[string, Answer, string]>([
    ['a refused sign-in', SIGNED_OUT, 'signedOut'],
    ['too many requests', TOO_MANY, 'tooMany'],
    ['no answer', { kind: 'none' }, 'unreachable'],
    ['an answer without threads', text(200, '{}'), 'changed'],
    ['a page in place of data', text(200, '<html></html>'), 'changed'],
    [
      'a time without its zone',
      threadsAnswer([{ id: 1, created_at: '2026-11-14T09:30:00' }]),
      'changed',
    ],
    [
      'a time that does not exist',
      threadsAnswer([{ id: 1, created_at: '2026-13-41T09:30:00Z' }]),
      'changed',
    ],
    [
      'no word on whether it was read',
      threadsAnswer([{ id: 1, is_seen: undefined as unknown as boolean }]),
      'changed',
    ],
  ])('%s is told apart from "no announcements"', (_, answer, reason) => {
    expect(readThreads(answer, 1)).toEqual({ ok: false, reason });
  });

  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: i + 1 }));

  test('a long list is followed to its end', async () => {
    const { gate, requests } = madeUpEdGate({ threads: { 9001: many(230) } });
    const found = await createEd(gate).announcements(TOKEN, 9001);
    expect(found).toMatchObject({ ok: true, value: { complete: true } });
    expect(found.ok && found.value.announcements).toHaveLength(230);
    expect(requests).toMatchObject([
      { offset: 0 },
      { offset: 100, sortKey: 'made-up' },
      { offset: 200, sortKey: 'made-up' },
    ]);
    const full = madeUpEdGate({ threads: { 9001: many(100) } });
    expect(await createEd(full.gate).announcements(TOKEN, 9001)).toMatchObject({
      value: { complete: true },
    });
  });

  test.each([
    ['Ed gives the same part again', () => threadsAnswer(many(100))],
    [
      'Ed’s list changed between two parts',
      (_: unknown, n: number) => threadsAnswer(many(100), `key ${n}`),
    ],
  ])('a list is not taken for complete when %s', async (_, threadsInstead) => {
    const { gate, requests } = madeUpEdGate({ threadsInstead });
    const found = await createEd(gate).announcements(TOKEN, 9001);
    expect(found).toMatchObject({ ok: true, value: { complete: false } });
    expect(requests).toHaveLength(2);
  });

  test('a part that fails is a failure of the whole list', async () => {
    const { gate } = madeUpEdGate({
      threads: { 9001: many(150) },
      threadsInstead: (_, n) => (n === 1 ? TOO_MANY : undefined),
    });
    expect(await createEd(gate).announcements(TOKEN, 9001)).toEqual({
      ok: false,
      reason: 'tooMany',
    });
  });
});

describe('Ed’s text as HTML', () => {
  const html = (inside: string) =>
    toHtml(`<document version="2.0">${inside}</document>`);

  test.each([
    [
      '<paragraph>One <bold>two</bold><break/><italic>three</italic></paragraph>',
      '<p>One <b>two</b><br><i>three</i></p>',
    ],
    ['<heading level="1">Tides</heading>', '<h3>Tides</h3>'],
    [
      '<list style="number" start="3"><list-item><paragraph>c</paragraph></list-item></list>',
      '<ol start="3"><li><p>c</p></li></ol>',
    ],
    [
      '<list style="bullet"><list-item>a</list-item></list>',
      '<ul><li>a</li></ul>',
    ],
    [
      '<paragraph><link href="https://example.com/?a=1&amp;b=2">there</link></paragraph>',
      '<p><a href="https://example.com/?a=1&#38;b=2">there</a></p>',
    ],
    [
      '<figure><image src="https://static.au.edusercontent.com/files/x" alt="A boat" width="10" height="5"/></figure>',
      '<p><img src="https://static.au.edusercontent.com/files/x" alt="A boat" width="10" height="5"></p>',
    ],
    [
      '<callout type="warning">Mind the <code>tide</code></callout>',
      '<blockquote>Mind the <code>tide</code></blockquote>',
    ],
    [
      '<snippet language="py" runnable="true"><snippet-file id="code">if a &lt; b: pass</snippet-file></snippet>',
      '<pre>if a &#60; b: pass</pre>',
    ],
    [
      '<table><table-row><table-cell header="true" col-span="2">H</table-cell></table-row></table>',
      '<table><tr><th colspan="2">H</th></tr></table>',
    ],
  ])('%s', (ed, expected) => expect(html(ed)).toBe(expected));

  test('what cannot be shown is named, and an unknown part keeps its words', () => {
    expect(
      html('<file url="https://x" filename="tide &quot;1&quot;.pdf"/>'),
    ).toBe('<object type="file" title="tide &#34;1&#34;.pdf"></object>');
    expect(
      html(
        '<web-snippet><web-snippet-file language="js">alert(1)</web-snippet-file></web-snippet>',
      ),
    ).toBe('<object type="web" title=""></object>');
    // Of a video its address stays, from which the page makes the player.
    expect(
      html(
        '<figure><video src="https://youtu.be/a?b=1&amp;t=2" width="9" title="Tide"/></figure>',
      ),
    ).toBe(
      '<p><object type="video" title="Tide" data="https://youtu.be/a?b=1&#38;t=2"></object></p>',
    );
    expect(html('<video/>')).toBe('<object type="video" title=""></object>');
    expect(html('<hologram>Words</hologram>')).toBe(
      'Words<object type="other" title=""></object>',
    );
    expect(toHtml('no document')).toBe(
      '<object type="other" title=""></object>',
    );
    expect(toHtml('')).toBe('');
  });

  test('words that look like HTML stay words', () => {
    expect(
      html('<paragraph>&lt;img src=x onerror=alert(1)&gt;</paragraph>'),
    ).toBe('<p>&#60;img src=x onerror=alert(1)&#62;</p>');
    expect(html('<constructor>a</constructor>')).toContain('a<object');
  });
});

describe('lessons', () => {
  test('are listed in the order of Ed’s page, with how they stand', () => {
    const answer = lessonsAnswer(
      [
        { id: 3, index: null },
        {
          id: 2,
          index: 2,
          title: ' Tides ',
          module_id: 5,
          status: 'completed',
          slides: [{ id: 1 }, { id: 2 }],
        },
        { id: 1, index: 1, first_viewed_at: '2026-08-01T09:00:00+10:00' },
        { id: 4, index: 3, last_viewed_slide_id: 7, status: 'made up' },
        { id: 5, index: 4, is_hidden: true },
        { id: 6, index: 5, is_unlisted: true },
      ],
      [{ id: 5, name: ' Week 2 ' }],
    );
    const found = readLessons(answer);
    expect(found).toMatchObject({
      ok: true,
      value: {
        modules: [{ id: 5, name: 'Week 2' }],
        lessons: [
          { id: 1, open: true, timed: false, status: 'begun', slides: 1 },
          { id: 2, name: 'Tides', module: 5, status: 'done', slides: 2 },
          { id: 4, status: 'begun' },
          { id: 3, status: 'new' },
        ],
      },
    });
    expect(found.ok && found.value.lessons).toHaveLength(4);
  });

  test('a timed one has its length, and one not released says so', () => {
    const found = readLessons(
      lessonsAnswer([
        { id: 1, is_timed: true, timer_duration: 45 },
        { id: 2, is_timed: true, timer_duration: 3600 },
        { id: 3, timer_duration: 60 },
        { id: 4, state: 'scheduled' },
        { id: 5, openable: false },
      ]),
    );
    expect(found.ok && found.value.lessons).toMatchObject([
      { timed: true, minutes: 45 },
      // No test takes that many minutes: the number means something else.
      { timed: true },
      { timed: false },
      { open: false, later: true },
      { open: false },
    ]);
    const minutes = found.ok && found.value.lessons.map((one) => one.minutes);
    expect(minutes).toEqual([45, undefined, undefined, undefined, undefined]);
  });

  test('its sign differs once something in it may have changed', () => {
    const signs = [
      {},
      { title: 'Other' },
      { updated_at: '2026-08-01T09:00:00+10:00' },
      { slides: [{ id: 1 }, { id: 2 }] },
      { state: 'closed' },
      { status: 'completed' },
      { last_viewed_slide_id: 4 },
    ].map((change) => {
      const found = readLessons(lessonsAnswer([{ id: 1, ...change }]));
      return found.ok && found.value.lessons[0]?.sign;
    });
    expect(new Set(signs).size).toBe(signs.length);
  });

  const dueOf = (more: Partial<MadeUpLesson>) => {
    const found = readLessons(lessonsAnswer([{ id: 1, ...more }]));
    if (!found.ok) throw new Error(found.reason);
    return found.value.lessons[0]?.due;
  };
  const DAY = '2026-08-0';
  const on = (day: number) => ({
    at: Date.parse(`${DAY}${day}T09:00:00+10:00`),
  });
  const written = (day: number) => `${DAY}${day}T09:00:00+10:00`;

  test('the due date is the deadline, the student’s own before the general one, and a closing date only without them (P-32)', () => {
    expect(dueOf({})).toBeUndefined();
    expect(dueOf({ due_at: '', locked_at: undefined })).toBeUndefined();
    expect(dueOf({ due_at: written(1) })).toEqual(on(1));
    expect(dueOf({ due_at: written(1), effective_due_at: written(2) })).toEqual(
      on(2),
    );
    const closing = { locked_at: written(3) };
    expect(dueOf(closing)).toEqual({ ...on(3), closes: true });
    expect(dueOf({ ...closing, effective_locked_at: written(4) })).toEqual({
      ...on(4),
      closes: true,
    });
    expect(dueOf({ ...closing, due_at: written(1) })).toEqual(on(1));
    expect(
      dueOf({ effective_locked_at: written(4), due_at: written(1) }),
    ).toEqual(on(1));
  });

  test.each([
    ['without a zone', '2026-08-01T09:00:00'],
    ['that is no date', 'soon'],
    ['of another kind', 1_785_000_000],
  ])(
    'a date %s is said to be unreadable, and the list is still read',
    (_, date) => {
      expect(dueOf({ due_at: date })).toEqual({ unread: true });
      expect(dueOf({ locked_at: date })).toEqual({
        unread: true,
        closes: true,
      });
      // The general date is not taken in place of the student's own.
      expect(dueOf({ effective_due_at: date, due_at: written(1) })).toEqual({
        unread: true,
      });
    },
  );

  test('a new date is no reason to read the slides again', () => {
    const [before, after] = [{}, { due_at: written(1) }].map((more) => {
      const found = readLessons(lessonsAnswer([{ id: 1, ...more }]));
      return found.ok && found.value.lessons[0]?.sign;
    });
    expect(after).toBe(before);
  });

  const VIDEO = 'https://www.youtube.com/watch?v=aB3_-fGh1jK';
  test('each kind of slide keeps what can be shown, and an unknown one its name', () => {
    const words =
      '<document version="2.0"><paragraph>Do this.</paragraph></document>';
    const slides = readSlides(
      lessonAnswer({
        id: 1,
        slides: [
          { id: 1, status: 'completed' },
          {
            id: 2,
            type: 'pdf',
            content: '',
            file_url: 'https://static.au.edusercontent.com/files/a',
          },
          { id: 3, type: 'pdf', content: '', file_url: '' },
          { id: 4, type: 'code', content: words },
          { id: 5, type: 'quiz', content: '', passage: words },
          { id: 6, type: 'video', content: '' },
          { id: 7, type: 'webpage', content: '' },
          { id: 8, type: 'jupyter', content: 'made up', title: ' Notebook ' },
          { id: 9, type: 'constructor', content: '' },
          { id: 10, content: '' },
          { id: 11, is_hidden: true },
          { id: 12, type: 'video', content: '', video_url: VIDEO },
          { id: 13, type: 'video', content: '', video_url: 'soon' },
          { id: 14, content: '', video_url: VIDEO },
        ],
      }),
      1,
    );
    expect(slides.ok && slides.value).toEqual([
      {
        id: 1,
        name: 'Made-up slide 1',
        kind: 'text',
        done: true,
        html: '<p>Made up.</p>',
      },
      {
        id: 2,
        name: 'Made-up slide 2',
        kind: 'pdf',
        done: false,
        file: 'https://static.au.edusercontent.com/files/a',
      },
      { id: 3, name: 'Made-up slide 3', kind: 'pdf', done: false },
      {
        id: 4,
        name: 'Made-up slide 4',
        kind: 'code',
        done: false,
        html: '<p>Do this.</p>',
      },
      {
        id: 5,
        name: 'Made-up slide 5',
        kind: 'quiz',
        done: false,
        html: '<p>Do this.</p>',
      },
      { id: 6, name: 'Made-up slide 6', kind: 'video', done: false },
      { id: 7, name: 'Made-up slide 7', kind: 'web', done: false },
      { id: 8, name: 'Notebook', kind: 'other', done: false },
      { id: 9, name: 'Made-up slide 9', kind: 'other', done: false },
      {
        id: 10,
        name: 'Made-up slide 10',
        kind: 'text',
        done: false,
        html: '',
      },
      {
        id: 12,
        name: 'Made-up slide 12',
        kind: 'video',
        done: false,
        video: VIDEO,
      },
      { id: 13, name: 'Made-up slide 13', kind: 'video', done: false },
      {
        id: 14,
        name: 'Made-up slide 14',
        kind: 'text',
        done: false,
        html: '',
      },
    ]);
  });

  test('the slides stand in their own order', () => {
    const slides = readSlides(
      lessonAnswer({
        id: 1,
        slides: [
          { id: 7, index: 2 },
          { id: 8, index: 1 },
        ],
      }),
      1,
    );
    expect(slides.ok && slides.value.map(({ id }) => id)).toEqual([8, 7]);
  });

  test('an answer that is refused, changed, of another lesson or of a timed one gives nothing', async () => {
    const failed = (answer: Answer) => {
      const [list, one] = [readLessons(answer), readSlides(answer, 1)];
      return [!list.ok && list.reason, !one.ok && one.reason];
    };
    expect(failed(SIGNED_OUT)).toEqual(['signedOut', 'signedOut']);
    expect(failed(TOO_MANY)).toEqual(['tooMany', 'tooMany']);
    expect(failed({ kind: 'none' })).toEqual(['unreachable', 'unreachable']);
    expect(failed(text(403, '{}'))).toEqual(['notAllowed', 'notAllowed']);
    expect(failed(text(200, '<html>'))).toEqual(['changed', 'changed']);
    expect(failed(text(200, '{"lessons":[{"id":1}],"modules":[]}'))).toEqual([
      'changed',
      'changed',
    ]);
    const changed = { ok: false, reason: 'changed' };
    expect(readSlides(lessonAnswer({ id: 2 }), 1)).toEqual(changed);
    for (const is_timed of [true, null, undefined])
      expect(readSlides(lessonAnswer({ id: 1, is_timed }), 1)).toEqual(changed);
  });

  test('a list and a lesson are one request each', async () => {
    const { gate, requests } = madeUpEdGate({ lessons: { 9001: [{ id: 4 }] } });
    const ed = createEd(gate);
    const list = await ed.lessons(TOKEN, 9001);
    const [lesson] = list.ok ? list.value.lessons : [];
    await ed.slides(TOKEN, lesson as ReadableLesson);
    expect(requests).toEqual([
      { ed: 'lessons', token: TOKEN, courseId: 9001 },
      { ed: 'lesson', token: TOKEN, lessonId: 4 },
    ]);
  });
});

describe('a quiz', () => {
  const quiz = (...questions: MadeUpQuestion[]) => {
    const found = readQuiz(
      questionsAnswer(questions),
      answersAnswer(questions),
    );
    if (!found.ok) throw new Error(found.reason);
    // Whatever was asked, Ed's solution goes no further.
    expect(JSON.stringify(found)).not.toContain(SOLUTION);
    return found.value;
  };
  const choices = ['<p>One</p>', '<p>Two</p>', '<p>Three</p>'];
  const choice = {
    kind: 'choice',
    html: '<p>Made up.</p>',
    choices,
    answered: false,
  };

  test('has its questions in order, with the own answers and whether they were right', () => {
    expect(
      quiz(
        { id: 2, index: 2, said: [0, 2], correct: false },
        { id: 1, index: 1, said: [1] },
        { id: 3, index: 3 },
        { id: 4, index: 4, said: [1], correct: null },
      ),
    ).toEqual([
      { ...choice, id: 1, answered: true, answer: [1], right: true },
      { ...choice, id: 2, answered: true, answer: [0, 2], right: false },
      { ...choice, id: 3 },
      { ...choice, id: 4, answered: true, answer: [1] },
    ]);
    expect(quiz()).toEqual([]);
  });

  test('a claim is true or false, and “false” is an answer too', () => {
    const claim = { type: 'true-false', answers: [], content: 'a < b?' };
    const asked = { kind: 'trueFalse', html: '<p>a &#60; b?</p>' };
    expect(quiz({ ...claim, id: 1, said: false }, { ...claim, id: 2 })).toEqual(
      [
        { ...asked, id: 1, answered: true, answer: false, right: true },
        { ...asked, id: 2, answered: false },
      ],
    );
  });

  test('a question or an answer in another form is named without its words', () => {
    const other = { kind: 'other', html: '' };
    expect(
      quiz(
        { id: 1, type: 'custom', content: `<ed-question>${SOLUTION}` },
        { id: 2, type: 'short-answer', said: 'tides', correct: false },
        { id: 3, answers: [] },
        { id: 4, said: [3] },
        { id: 5, said: 'One' },
        { id: 6, type: 'true-false', said: [0] },
      ),
    ).toEqual([
      { ...other, id: 1, answered: false },
      { ...other, id: 2, answered: true, right: false },
      { ...other, id: 3, answered: false },
      { ...other, id: 4, answered: true, right: true },
      { ...other, id: 5, answered: true, right: true },
      { ...other, id: 6, answered: true, right: true },
    ]);
  });

  test('of several answers to one question the last one counts', () => {
    const said = (data: number, created_at: string, correct: boolean) => ({
      question_id: 1,
      data: [data],
      created_at,
      correct,
    });
    const answers = text(
      200,
      JSON.stringify({
        responses: [
          said(1, '2026-10-02T09:00:00.1+10:00', true),
          said(2, '2026-10-02T09:00:00+11:00', false),
        ],
      }),
    );
    expect(readQuiz(questionsAnswer([{ id: 1 }]), answers)).toMatchObject({
      value: [{ answer: [1], right: true }],
    });
  });

  test('is not read when either of the two fails: no answers would be a wrong claim', () => {
    const [questions, answers] = [questionsAnswer([]), answersAnswer([])];
    expect(readQuiz(questions, answers).ok).toBe(true);
    for (const [answer, reason] of [
      [SIGNED_OUT, 'signedOut'],
      [TOO_MANY, 'tooMany'],
      [{ kind: 'none' }, 'unreachable'],
      [text(403, '{}'), 'notAllowed'],
      [text(200, '{}'), 'changed'],
      [text(200, '<html>'), 'changed'],
    ] as const) {
      const failed = { ok: false, reason };
      expect(readQuiz(answer, answers)).toEqual(failed);
      expect(readQuiz(questions, answer)).toEqual(failed);
    }
  });

  test('may only be asked for when Ed clearly sets no limit to the attempts', () => {
    const isFree = (more: Partial<MadeUpLesson>) => {
      const found = readLessons(lessonsAnswer([{ id: 1, ...more }]));
      return found.ok && found.value.lessons[0]?.free === true;
    };
    expect(isFree({})).toBe(true);
    for (const more of [
      { attempts: 1 },
      { attempts: 0 },
      { attempts: undefined },
      { attempts_remaining: 0 },
      { attempts_remaining: undefined },
      { kind: 'attempt' },
      { kind: undefined },
    ])
      expect(isFree(more)).toBe(false);
  });

  test('takes two requests, and only one when the first is refused', async () => {
    const lessons = {
      9001: [{ id: 4, slides: [{ id: 7, questions: [{ id: 1 }] }] }],
    };
    const asked = async (slide: number) => {
      const { gate, requests } = madeUpEdGate({ lessons });
      await createEd(gate).quiz(TOKEN, {} as WorkLesson, slide);
      return requests;
    };
    expect(await asked(7)).toEqual([
      { ed: 'questions', token: TOKEN, slideId: 7 },
      { ed: 'answers', token: TOKEN, slideId: 7 },
    ]);
    expect(await asked(8)).toHaveLength(1);
  });
});

describe('a code task', () => {
  const last = (...made: MadeUpSubmission[]) => {
    const found = readSubmissions(submissionsAnswer(made), 70);
    if (!found.ok) throw new Error(found.reason);
    return found.value;
  };

  test('its number comes with the slide, when Ed gives one', () => {
    const found = readSlides(
      lessonAnswer({
        id: 1,
        slides: [
          { id: 1, type: 'code', challenge_id: 8 },
          { id: 2, type: 'code', challenge_id: null },
          { id: 3, challenge_id: 9 },
        ],
      }),
      1,
    );
    expect(
      found.ok && found.value.map(({ kind, task }) => [kind, task]),
    ).toEqual([
      ['code', 8],
      ['code', undefined],
      ['text', undefined],
    ]);
  });

  test('none handed in, and of several the last one counts', () => {
    expect(last()).toEqual({});
    const found = last(
      {
        status: 'failed',
        created_at: '2026-10-02T09:00:00+11:00',
        testcase_pass_count: 1,
        testcase_total_count: 5,
      },
      {
        status: 'passed',
        created_at: '2026-10-02T09:00:00.1+10:00',
        testcase_pass_count: 5,
        testcase_total_count: 5,
      },
    );
    expect(found).toEqual({
      last: {
        at: Date.parse('2026-10-02T09:00:00.1+10:00'),
        state: 'passed',
        tests: { passed: 5, all: 5 },
      },
    });
  });

  test('each state has its words, and the tests are counted only once it was tested', () => {
    const count = { testcase_pass_count: 0, testcase_total_count: 5 };
    const states = [
      'failed',
      'errored',
      'submitted',
      'queued',
      'queued-silent',
      'marking',
      'unmarked',
      'constructor',
    ].map((status) => last({ status, ...count }).last);
    expect(states.map((one) => one?.state)).toEqual([
      'failed',
      'error',
      'submitted',
      'waiting',
      'waiting',
      'waiting',
      'unmarked',
      'other',
    ]);
    expect(states.map((one) => one?.tests)).toEqual([
      { passed: 0, all: 5 },
      ...Array(7).fill(undefined),
    ]);
    expect(last({ status: 'passed' }).last).not.toHaveProperty('tests');
  });

  test('what the tests expect is a part of the solution and is dropped', () => {
    const found = last({ status: 'failed', feedback: { content: 'Close!' } });
    expect(JSON.stringify(found)).not.toContain(SOLUTION);
  });

  test('feedback in any form is read, and what only Ed can show is named', () => {
    const said = (more: MadeUpSubmission) => last(more).feedback;
    expect(said({ feedback: { content: 'a < b\nNext', mark: '8' } })).toEqual({
      feedback: '<p>a &#60; b<br>Next</p>',
      mark: '8',
    });
    expect(
      said({
        feedback: {
          content:
            '<document version="2.0"><paragraph>Good</paragraph></document>',
          formatted: true,
          criteria: [{ name: 'Style' }],
        },
      }),
    ).toEqual({ feedback: '<p>Good</p>', more: true });
    for (const more of [
      { feedback_provided: true },
      { feedback: { content: 5 } },
      { feedback_comments_count: 2 },
    ])
      expect(said(more)).toEqual({ more: true });
    expect(said({})).toBeUndefined();
    expect(said({ feedback: { content: ' ', mark: '' } })).toEqual({
      more: true,
    });
  });

  test('of somebody else, or in another form, is not read', () => {
    const answers = [
      [submissionsAnswer([{}, { user_id: 71 }]), 'changed'],
      [submissionsAnswer([{ created_at: 'soon' }]), 'changed'],
      [text(200, '{}'), 'changed'],
      [SIGNED_OUT, 'signedOut'],
      [TOO_MANY, 'tooMany'],
      [{ kind: 'none' }, 'unreachable'],
    ] as const;
    for (const [answer, reason] of answers)
      expect(readSubmissions(answer, 70)).toEqual({ ok: false, reason });
  });

  test('feedback is shown only when the page of Ed shows it too', async () => {
    const asked = async (
      feedback: unknown,
      settings?: Parameters<typeof taskAnswer>[0],
    ) => {
      const { gate, requests } = madeUpEdGate({
        submissions: { 8: [{ feedback }] },
        lessonsInstead: ({ ed }) =>
          ed === 'task' ? taskAnswer(settings) : undefined,
      });
      const ed = createEd(gate);
      await ed.account(TOKEN);
      const found = await ed.submission(TOKEN, {} as WorkLesson, 8);
      return { found, requests: requests.slice(1) };
    };
    const words = { content: 'Good' };
    const own = { ed: 'submissions', token: TOKEN, accountId: 70, taskId: 8 };
    const shown = await asked(words);
    expect(shown.requests).toEqual([
      own,
      { ed: 'task', token: TOKEN, taskId: 8 },
    ]);
    expect(shown.found).toMatchObject({
      value: { last: { feedback: '<p>Good</p>' } },
    });
    for (const [feedback, settings] of [
      [words, { isShown: false }],
      // Not marked yet.
      [words, { max_mark: '10' }],
    ] as const) {
      const { found } = await asked(feedback, settings);
      expect(found.ok && found.value.last).not.toHaveProperty('feedback');
    }
    expect(
      (await asked({ ...words, mark: '9' }, { max_mark: '10' })).found,
    ).toMatchObject({
      value: { last: { mark: '9', feedback: '<p>Good</p>' } },
    });
    expect((await asked(null)).requests).toEqual([own]);
    expect((await asked(words, { isShown: 'yes' })).found).toEqual({
      ok: false,
      reason: 'changed',
    });
  });

  test('is never asked for before Ed said whose the sign-in is', async () => {
    const { gate, requests } = madeUpEdGate({ userId: 71, takes: () => true });
    const ed = createEd(gate);
    const ask = (token: string) => ed.submission(token, {} as WorkLesson, 8);
    await expect(ask(TOKEN)).rejects.toThrow('whose');
    await ed.account(TOKEN);
    await expect(ask('another')).rejects.toThrow('whose');
    expect(requests).toHaveLength(1);
    await ask(TOKEN);
    expect(requests[1]).toMatchObject({ accountId: 71 });
  });
});
