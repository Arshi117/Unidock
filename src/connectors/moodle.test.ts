import { describe, expect, test } from 'vitest';
import { read, unread } from '../core/reading';
import type { Answer, MoodleRequest } from './gate';
import {
  createMoodle,
  readCall,
  readMonth,
  readSession,
  readUnits,
} from './moodle';
import {
  COURSES,
  callAnswer,
  callFailure,
  contents,
  essay,
  essayWork,
  gradesPage,
  listPage,
  type MadeUpActivity,
  type MadeUpMoodle,
  madeUpGate,
  monthView,
  noGradePage,
  outage,
  quiz,
  quizWork,
  seconds,
  startPage,
} from './moodle.fixture';
import { readPageDate } from './moodle-lists';

const NOVEMBER = { year: 2026, month: 11 };
const status = (code: number): Answer => ({
  kind: 'text',
  status: code,
  text: '',
});

describe('who is signed in', () => {
  test('the account and the key are read from Moodle’s start page', () => {
    expect(readSession(startPage(7, 'abc'))).toEqual(
      read({
        accountId: 7,
        sesskey: 'abc',
        timeZone: 'Australia/Melbourne',
      }),
    );
  });

  test('a time zone the browser does not know is left out', () => {
    const answer = startPage(7);
    const text = answer.kind === 'text' ? answer.text : '';
    for (const zone of ['Atlantis', '', '99'])
      expect(
        readSession({
          kind: 'text',
          status: 200,
          text: text.replace('Australia\\/Melbourne', zone),
        }),
      ).toEqual(read({ accountId: 7, sesskey: 'madeUpKey1' }));
  });

  test('a visitor or guest is nobody', () => {
    expect(readSession(startPage(0))).toEqual(unread('signedOut'));
    expect(readSession(startPage(1))).toEqual(unread('signedOut'));
  });

  test('a page without the known settings is “changed”, never “nobody”', () => {
    const page = (text: string): Answer => ({
      kind: 'text',
      status: 200,
      text,
    });
    expect(readSession(page('<html></html>'))).toEqual(unread('changed'));
    expect(readSession(page('M.cfg = {"sesskey":"a"};'))).toEqual(
      unread('changed'),
    );
    expect(readSession(page('M.cfg = {broken};'))).toEqual(unread('changed'));
  });

  test('signed out is believed only when the data call says it', async () => {
    const { gate, requests } = madeUpGate({ courses: [], events: [] });
    expect(await createMoodle(gate).whoIsSignedIn()).toEqual(
      unread('signedOut'),
    );
    expect(requests).toHaveLength(3);
  });

  test('sent elsewhere while signed in is not taken for signed out', async () => {
    const { gate } = madeUpGate({
      courses: [],
      events: [],
      instead: (request) =>
        'page' in request
          ? { kind: 'redirect' }
          : callFailure('invalidsesskey'),
    });
    expect((await createMoodle(gate).whoIsSignedIn()).ok).toBe(false);
    expect(await createMoodle(gate).whoIsSignedIn()).not.toEqual(
      unread('signedOut'),
    );
  });

  test('the second start page is used when the first sends us elsewhere', async () => {
    const { gate } = madeUpGate({
      userId: 7,
      courses: [],
      events: [],
      instead: (request) =>
        'page' in request && request.page === 'dashboard'
          ? { kind: 'redirect' }
          : undefined,
    });
    expect(await createMoodle(gate).whoIsSignedIn()).toMatchObject({
      ok: true,
      value: { accountId: 7 },
    });
  });
});

describe('a data call', () => {
  test.each([
    [callFailure('servicerequireslogin'), 'signedOut'],
    [callFailure('nopermissions'), 'notAllowed'],
    [callFailure('somethingnew'), 'changed'],
    [{ kind: 'none' } as Answer, 'unreachable'],
    [{ kind: 'redirect' } as Answer, 'changed'],
    [status(403), 'notAllowed'],
    [status(404), 'changed'],
    [status(429), 'tooMany'],
    [status(503), 'unreachable'],
    [{ kind: 'text', status: 200, text: '<html>' } as Answer, 'changed'],
    [{ kind: 'text', status: 200, text: '[]' } as Answer, 'changed'],
    [
      {
        kind: 'text',
        status: 200,
        text: '{"error":"x","errorcode":"servicerequireslogin"}',
      } as Answer,
      'signedOut',
    ],
  ] as const)('%o gives the reason %s', (answer, reason) => {
    expect(readCall(answer)).toEqual(unread(reason));
  });

  test('its data is passed on', () => {
    expect(readCall(callAnswer({ a: 1 }))).toEqual(read({ a: 1 }));
  });
});

describe('units', () => {
  test('names are plain text, and a page without a unit code has none', () => {
    expect(readUnits(read({ courses: Object.values(COURSES) }))).toEqual(
      read([
        { id: 101, name: 'ABC1234 Boats & Tides - S2 2026', code: 'ABC1234' },
        { id: 102, name: 'Knots', code: 'XYZ2001/XYZ5001' },
        { id: 103, name: 'Sailors’ lounge' },
      ]),
    );
  });

  test('no units is a list; an altered answer is a reason', () => {
    expect(readUnits(read({ courses: [] }))).toEqual(read([]));
    expect(readUnits(read({}))).toEqual(unread('changed'));
    expect(readUnits(read({ courses: [{ id: 1 }] }))).toEqual(
      unread('changed'),
    );
    expect(readUnits(unread('signedOut'))).toEqual(unread('signedOut'));
  });
});

describe('a month of the calendar', () => {
  const month = (events: Record<string, unknown>[]) =>
    readMonth(read(monthView(NOVEMBER, events)), NOVEMBER, 7);

  test('assignments and quizzes are found with their unit and date', () => {
    expect(month([essay, quiz])).toEqual(
      read({
        units: [
          { id: 101, name: 'ABC1234 Boats & Tides - S2 2026', code: 'ABC1234' },
          { id: 102, name: 'Knots', code: 'XYZ2001/XYZ5001' },
        ],
        items: [
          {
            id: 'moodle:1011',
            unitId: 101,
            name: 'Essay',
            module: 'assign',
            path: '/mod/assign/view.php?id=1011',
          },
          {
            id: 'moodle:1021',
            unitId: 102,
            name: 'Quiz 1',
            module: 'quiz',
            path: '/mod/quiz/view.php?id=1021',
          },
        ],
        dates: [
          {
            id: 'calendar:1',
            itemId: 'moodle:1011',
            source: 'calendar',
            kind: 'due',
            at: Date.parse('2026-11-06T12:55:00Z'),
          },
          {
            id: 'calendar:2',
            itemId: 'moodle:1021',
            source: 'calendar',
            kind: 'due',
            at: Date.parse('2026-11-20T01:00:00Z'),
          },
        ],
      }),
    );
  });

  const found = (events: Record<string, unknown>[]) => {
    const result = month(events);
    return result.ok
      ? result.value.dates.map((date) => date.id)
      : result.reason;
  };

  test('a month without events is empty, not a failure', () => {
    expect(found([])).toEqual([]);
  });

  test('opening times, marking dates and notices are no deadlines', () => {
    expect(
      found([
        outage,
        { ...quiz, eventtype: 'open' },
        { ...essay, eventtype: 'gradingdue' },
        {
          ...outage,
          modulename: null,
          course: COURSES.boats,
          eventtype: 'course',
        },
      ]),
    ).toEqual([]);
  });

  test('an unknown kind of activity date is shown rather than dropped', () => {
    expect(
      found([
        {
          ...essay,
          modulename: 'newthing',
          eventtype: 'finish',
          url: 'https://learning.monash.edu/mod/newthing/view.php?id=5',
        },
      ]),
    ).toEqual(['calendar:1']);
  });

  test('one event from opening to closing is due at its end', () => {
    const result = month([{ ...quiz, eventtype: 'open', timeduration: 7200 }]);
    expect(result.ok && result.value.dates[0]?.at).toBe(
      (seconds('2026-11-20T01:00:00Z') + 7200) * 1000,
    );
  });

  test('two dates for one assignment are both kept, and the own one is known', () => {
    const own = {
      ...essay,
      id: 9,
      userid: 7,
      timestart: seconds('2026-11-03T12:55:00Z'),
    };
    const result = month([
      essay,
      own,
      { ...own, id: 10, eventtype: 'extension' },
      { ...essay, id: 11, eventtype: 'expectcompletionon' },
    ]);
    expect(result.ok && result.value.items).toHaveLength(1);
    expect(result.ok && result.value.dates.map((date) => date.kind)).toEqual([
      'due',
      'own',
      'extension',
      'suggested',
    ]);
  });

  test('an event that stands in several days counts once', () => {
    const days = readMonth(
      read(monthView(NOVEMBER, [], [[essay], [essay]])),
      NOVEMBER,
      7,
    );
    expect(days.ok && days.value.dates).toHaveLength(1);
  });

  test.each([
    ['another month than asked', monthView({ year: 2026, month: 10 }, [essay])],
    [
      'a month whose events are not loaded',
      { ...monthView(NOVEMBER, []), initialeventsloaded: false },
    ],
    ['no weeks', { ...monthView(NOVEMBER, []), weeks: [] }],
    [
      'a deadline without a date',
      monthView(NOVEMBER, [{ ...essay, timestart: 0 }]),
    ],
    [
      'a deadline without a course',
      monthView(NOVEMBER, [{ ...essay, course: undefined }]),
    ],
    [
      'a deadline without a link to its activity',
      monthView(NOVEMBER, [{ ...essay, url: 'https://example.com/?id=1' }]),
    ],
    [
      'an event of another shape',
      monthView(NOVEMBER, [{ ...essay, timestart: 'soon' }]),
    ],
    ['something else', 'maintenance'],
  ])('%s is “changed”, never empty', (_, data) => {
    expect(readMonth(read(data), NOVEMBER, 7)).toEqual(unread('changed'));
  });
});

describe('the assignments and quizzes of a unit', () => {
  const session = {
    accountId: 7,
    sesskey: 'madeUpKey1',
    timeZone: 'Australia/Melbourne',
  };
  const ask = async (
    activities: MadeUpActivity[],
    instead?: MadeUpMoodle['instead'],
    who = session,
  ) => {
    const { gate, requests } = madeUpGate({
      userId: 7,
      courses: [],
      events: [],
      activities: activities.map((one) => ({ ...one, unitId: 101 })),
      ...(instead ? { instead } : {}),
    });
    const result = await createMoodle(gate).unitWork(who, 101);
    if (!result.ok) return { reason: result.reason, requests };
    const { complete, items, dates, done, marked, tracked, grades } =
      result.value;
    return {
      complete,
      says: items.map((item) => [item.name, item.list, item.progress]),
      dates: dates.map((date) => new Date(date.at).toISOString()),
      items,
      done,
      marked,
      tracked,
      grades,
      requests,
    };
  };
  const page = (html: string): Answer => ({
    kind: 'text',
    status: 200,
    text: html,
  });
  const listed = (kind: string, answer: Answer): MadeUpMoodle['instead'] =>
    function instead(request) {
      return 'list' in request && request.list === kind ? answer : undefined;
    };

  test('each has its date, in the zone of the account, and the way to its page', async () => {
    const found = await ask([essayWork, quizWork]);
    expect(found.complete).toBe(true);
    expect(found.dates).toEqual([
      '2026-11-06T12:55:00.000Z',
      '2026-11-20T01:00:00.000Z',
    ]);
    expect(found.items?.[1]).toEqual({
      id: 'moodle:1021',
      unitId: 101,
      name: 'Quiz 1',
      module: 'quiz',
      path: '/mod/quiz/view.php?id=1021',
      list: 'dated',
    });
  });

  test('without a date, not open yet and hidden are told apart', async () => {
    const found = await ask([
      { ...essayWork, written: '-' },
      { ...quizWork, written: 'No close date' },
      { ...quizWork, cmid: 1022, name: 'Later', closed: true },
      { ...quizWork, cmid: 1023, name: 'Secret', hidden: true },
    ]);
    expect(found).toMatchObject({ complete: true, dates: [] });
    expect(found.says).toEqual([
      ['Essay', 'noDate', undefined],
      ['Quiz 1', 'noDate', undefined],
      ['Later', 'closed', undefined],
    ]);
  });

  test.each<[string, Partial<MadeUpActivity>, string | undefined]>([
    ['handed in', { state: 'Submitted for grading' }, 'submitted'],
    ['a draft', { state: 'Draft (not submitted)' }, 'draft'],
    ['not begun', { state: 'No submission' }, undefined],
    ['reopened', { state: 'Reopened' }, undefined],
    ['a unit that is over says nothing', { state: '' }, undefined],
    [
      'ticked without a submission',
      { completion: 1, state: 'No submission' },
      'completeUnsubmitted',
    ],
    [
      'marked without a submission',
      { completion: 2, state: 'No submission' },
      'complete',
    ],
    ['ticked in a unit that is over', { completion: 1, state: '' }, 'complete'],
  ])('an assignment, %s', async (_, change, progress) => {
    const found = await ask([{ ...essayWork, ...change }]);
    expect(found.says).toEqual([['Essay', 'dated', progress]]);
  });

  test('a quiz with a mark was attempted, and the mark is not kept', async () => {
    const found = await ask([{ ...quizWork, state: '7.31/10.00' }]);
    expect(found.says).toEqual([['Quiz 1', 'dated', 'attempted']]);
    expect(JSON.stringify(found.items)).not.toContain('7.31');
  });

  test('what Moodle counts as done is known for every kind', async () => {
    const found = await ask([
      { ...essayWork, cmid: 5, module: 'scorm', completion: 1 },
      { ...essayWork, cmid: 6, module: 'forum', completion: 0 },
    ]);
    expect(found.done).toEqual(new Set(['moodle:5']));
    // Nothing that has a list, so only the contents and the marks are asked for.
    expect(found.requests).toHaveLength(2);
  });

  test('a date written in another way is unreadable, never “none”', async () => {
    for (const written of [
      '',
      '6/11/26, 23:55',
      'Thursday, 6 November 2026, 11:55 PM',
      // The day before was a Monday, so only the number is wrong.
      'Monday, 31 November 2026, 11:55 PM',
      'Tuesday, 31 November 2026, 11:55 PM',
      'Friday, 6 November 2026, 23:55 PM',
      '2026年11月6日 星期五 23:55',
    ]) {
      const found = await ask([{ ...essayWork, written }]);
      expect(found.says).toEqual([['Essay', 'unreadable', undefined]]);
      expect(found.dates).toEqual([]);
    }
  });

  test('without the zone of the account no written date is trusted', async () => {
    const { timeZone: _, ...unknown } = session;
    const found = await ask(
      [essayWork, { ...essayWork, cmid: 2, written: '-' }],
      undefined,
      unknown as typeof session,
    );
    expect(found.says?.map((one) => one[1])).toEqual(['unreadable', 'noDate']);
  });

  test.each([
    ['empty', listPage('assign', [])],
    [
      'with other headings',
      listPage('assign', [essayWork], {
        titles: ['', 'Tasks', 'Until', 'State', 'Grade'],
      }),
    ],
    [
      'with a row of another shape',
      listPage('assign', [essayWork]).replace(
        '<td class="cell">Week 1</td>',
        '',
      ),
    ],
    [
      'with a row that is too short',
      listPage('assign', [essayWork]).replace('<td class="cell"></td>', ''),
    ],
    ['nested too deeply to be read', '<div>'.repeat(50_000)],
    [
      'with a row that leads elsewhere',
      listPage('assign', [essayWork]).replace(
        '/mod/assign/view',
        '/mod/x/view',
      ),
    ],
  ])(
    'a list page %s leaves its items unreadable and the rest right',
    async (_, html) => {
      const found = await ask(
        [essayWork, quizWork],
        listed('assign', page(html)),
      );
      expect(found.complete).toBe(false);
      expect(found.says).toEqual([
        ['Essay', 'unreadable', undefined],
        ['Quiz 1', 'dated', undefined],
      ]);
    },
  );

  test('one that is missing from its list is noticed', async () => {
    const found = await ask(
      [essayWork, { ...essayWork, cmid: 1012, name: 'Report' }],
      listed('assign', page(listPage('assign', [essayWork]))),
    );
    expect(found.complete).toBe(false);
    expect(found.says).toEqual([
      ['Essay', 'dated', undefined],
      ['Report', 'unreadable', undefined],
    ]);
  });

  test('without the unit’s contents the lists are still read', async () => {
    const found = await ask([essayWork, quizWork], (request) =>
      'call' in request ? callAnswer('{"cm":[{}]}') : undefined,
    );
    expect(found.complete).toBe(false);
    expect(found.dates).toHaveLength(2);
  });

  test('a list closed to the student is told apart from signed out', async () => {
    const closed = await ask(
      [essayWork],
      listed('assign', { kind: 'redirect' }),
    );
    expect(closed).toMatchObject({ complete: false });

    let calls = 0;
    const out = await ask([essayWork], (request) => {
      if ('list' in request) return { kind: 'redirect' };
      calls += 1;
      return calls > 1 ? callFailure('servicerequireslogin') : undefined;
    });
    expect(out.reason).toBe('signedOut');
  });

  test('which work has a mark is known for every kind, and no mark is kept', async () => {
    const knots = { ...essayWork, cmid: 5, module: 'scorm', name: 'Knots' };
    const found = await ask([
      { ...essayWork, mark: '63.41' },
      { ...quizWork, mark: '0.00' },
      { ...knots, mark: '87.65' },
      { ...knots, cmid: 6 },
    ]);
    expect(found.marked).toEqual(new Set(['moodle:1011', 'moodle:5']));
    expect(JSON.stringify([found.items, ...(found.marked ?? [])])).not.toMatch(
      /63|87/,
    );
    expect(Array.isArray(found.grades) && found.grades).toMatchObject([
      { mark: '63.41' },
      { mark: '0.00' },
      { mark: '87.65' },
      { cmid: 6 },
    ]);
  });

  test('whether Moodle keeps a completion is known for every kind', async () => {
    const group = { unitId: 101, module: 'choicegroup', name: 'Group' };
    const found = await ask([
      { ...group, cmid: 5 },
      { ...group, cmid: 6, completion: 0 },
      { ...group, cmid: 7, completion: 1 },
    ]);
    expect(found.tracked).toEqual(
      new Map([
        ['moodle:5', false],
        ['moodle:6', true],
        ['moodle:7', true],
      ]),
    );
    const without = await ask([{ ...group, cmid: 5 }], (request) =>
      'call' in request ? callAnswer('{"cm":[{}]}') : undefined,
    );
    expect(without.tracked).toBeUndefined();
  });

  test.each<[string, Answer]>([
    ['closed to the student', { kind: 'redirect' }],
    ['missing', { kind: 'text', status: 404, text: '' }],
    ['altered', page('<html></html>')],
    ['broken', { kind: 'text', status: 500, text: '' }],
    ['silent', { kind: 'none' }],
  ])(
    'a grade page that is %s leaves the marks unknown and the unit read',
    async (_, answer) => {
      const found = await ask([essayWork], listed('grades', answer));
      expect(found.complete).toBe(true);
      expect(found.says).toEqual([['Essay', 'dated', undefined]]);
      expect(found.marked).toBeUndefined();
      expect(found.grades).toBeUndefined();
    },
  );

  test('a unit without a grade page is told apart, and its marks stay unknown', async () => {
    const found = await ask([essayWork], listed('grades', noGradePage()));
    expect(found.complete).toBe(true);
    expect(found.grades).toBe('noPage');
    expect(found.marked).toBeUndefined();
  });

  test('“no grade page” for another account, or for nobody, says nothing', async () => {
    const other = await ask([essayWork], listed('grades', noGradePage(8)));
    expect(other.grades).toBeUndefined();
    const nobody = await ask([essayWork], listed('grades', noGradePage(0)));
    expect(nobody.reason).toBe('signedOut');
  });

  test('a grade page of another account gives no marks', async () => {
    const other = gradesPage([{ ...essayWork, mark: '9.00' }], { userId: 8 });
    const found = await ask([essayWork], listed('grades', page(other)));
    expect(found.marked).toBeUndefined();
    expect(found.grades).toBeUndefined();
  });

  test('too many requests on the grade page stop the sync', async () => {
    const many: Answer = { kind: 'text', status: 429, text: '' };
    expect((await ask([essayWork], listed('grades', many))).reason).toBe(
      'tooMany',
    );
  });

  test('a page for another account is not mixed in', async () => {
    const other = page(listPage('assign', [essayWork], { userId: 8 }));
    expect((await ask([essayWork], listed('assign', other))).reason).toBe(
      'unreachable',
    );
    const nobody = page(listPage('assign', [essayWork], { userId: 0 }));
    expect((await ask([essayWork], listed('assign', nobody))).reason).toBe(
      'signedOut',
    );
  });
});

describe('what stands in a unit', () => {
  const at = (
    cmid: number,
    section: number,
    more: Partial<MadeUpActivity> = {},
  ): MadeUpActivity => ({
    unitId: 101,
    cmid,
    module: 'page',
    name: `Item ${cmid}`,
    section,
    ...more,
  });
  const ask = async (moodle: Partial<MadeUpMoodle>) => {
    const { gate, requests } = madeUpGate({
      userId: 7,
      courses: [],
      events: [],
      ...moodle,
    });
    const result = await createMoodle(gate).unitWork(
      { accountId: 7, sesskey: 'madeUpKey1', timeZone: 'Australia/Melbourne' },
      101,
    );
    return { found: result.ok ? result.value : undefined, requests };
  };
  const answer = (change: (json: Record<string, unknown[]>) => void) => {
    const json = JSON.parse(contents([at(1, 0), at(2, 1)]));
    change(json);
    return (request: MoodleRequest) =>
      'call' in request && request.call === 'core_courseformat_get_state'
        ? callAnswer(JSON.stringify(json))
        : undefined;
  };

  test('is read section by section, in Moodle’s order, without another request', async () => {
    const { found, requests } = await ask({
      activities: [
        at(5, 1, { module: 'resource', completion: 1 }),
        at(3, 0),
        at(4, 1, { completion: 0 }),
      ],
      sections: [
        { unitId: 101, number: 0, title: 'Start &amp; plan', summary: 'Hi' },
        { unitId: 101, number: 2, current: true },
      ],
    });
    expect(found?.material).toEqual([
      {
        id: 9000,
        number: 0,
        title: 'Start & plan',
        hasText: true,
        pieces: [
          {
            id: 'moodle:3',
            name: 'Item 3',
            module: 'page',
            open: true,
            tracked: false,
            done: false,
          },
        ],
      },
      {
        id: 9001,
        number: 1,
        title: 'Week 1',
        pieces: [
          expect.objectContaining({
            id: 'moodle:5',
            module: 'resource',
            tracked: true,
            done: true,
          }),
          expect.objectContaining({
            id: 'moodle:4',
            tracked: true,
            done: false,
          }),
        ],
      },
      { id: 9002, number: 2, title: 'Week 2', current: true, pieces: [] },
    ]);
    // The contents and the marks, as before there were pages of units.
    expect(requests).toHaveLength(2);
  });

  test('a restricted item is named and not open, a hidden one is never named', async () => {
    const { found } = await ask({
      activities: [
        at(1, 1, { closed: true }),
        at(2, 1, { hidden: true, name: 'Secret' }),
      ],
    });
    expect(found?.material?.[0]?.pieces).toEqual([
      expect.objectContaining({ id: 'moodle:1', open: false }),
    ]);
    expect(JSON.stringify(found?.material)).not.toContain('Secret');
  });

  test('no sections at all is an answer', async () => {
    const { found } = await ask({ activities: [] });
    expect(found).toMatchObject({ complete: true, material: [] });
  });

  test.each<[string, (json: Record<string, unknown[]>) => void]>([
    ['without sections', (json) => delete json.section],
    ['with another kind of section', (json) => json.section?.push({ id: 5 })],
    ['with an item that stands in no section', (json) => json.section?.pop()],
  ])(
    'an answer %s gives no material, and the deadlines go on',
    async (_, change) => {
      const { found } = await ask({ instead: answer(change) });
      expect(found).toMatchObject({ complete: true });
      expect(found).not.toHaveProperty('material');
    },
  );
});

describe('dates as Moodle writes them', () => {
  const at = (text: string, zone = 'Australia/Melbourne') => {
    const found = readPageDate(text, zone);
    return found && new Date(found).toISOString();
  };

  test('noon and midnight', () => {
    expect(at('Friday, 6 November 2026, 12:00 AM', 'UTC')).toBe(
      '2026-11-06T00:00:00.000Z',
    );
    expect(at('Friday, 6 November 2026, 12:00 PM', 'UTC')).toBe(
      '2026-11-06T12:00:00.000Z',
    );
  });

  test('the same words mean another time after clocks went forward', () => {
    // In Melbourne on Sunday 4 October 2026.
    expect(at('Saturday, 3 October 2026, 11:55 PM')).toBe(
      '2026-10-03T13:55:00.000Z',
    );
    expect(at('Sunday, 4 October 2026, 11:55 PM')).toBe(
      '2026-10-04T12:55:00.000Z',
    );
  });

  test('of an hour that comes twice, the first counts', () => {
    // Clocks went back on Sunday 5 April 2026 at 3 am.
    expect(at('Sunday, 5 April 2026, 02:30 AM')).toBe(
      '2026-04-04T15:30:00.000Z',
    );
  });

  test('the zone is the account’s, not the computer’s', () => {
    expect(at('Friday, 6 November 2026, 11:55 PM', 'Asia/Kuala_Lumpur')).toBe(
      '2026-11-06T15:55:00.000Z',
    );
  });
});
