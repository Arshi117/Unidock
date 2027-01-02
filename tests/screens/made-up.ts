import type {
  AnnouncementRow,
  Announcements,
} from '../../src/core/announcements';
import type { OpenedFile } from '../../src/core/commands';
import {
  deadlineLists,
  type FoundDate,
  type Progress,
  type SavedDate,
  type SavedItem,
  type SavedUnit,
  type Tick,
  unreadUnits,
  withLessons as withLessonRows,
} from '../../src/core/deadlines';
import {
  type GradeItem,
  partsOf,
  type SavedGrades,
  worthToSave,
} from '../../src/core/grades';
import {
  type EdShelf,
  type LessonList,
  lessonRows,
  type Material,
  type Part,
  type Question,
  type SavedLesson,
  type SavedPiece,
  type SavedTask,
  type SavedText,
  type Shelf,
  type Slide,
  type Stock,
  type Submission,
} from '../../src/core/material';
import type { SyncOutcome } from '../../src/core/reading';
import type { Findable } from '../../src/core/search';
import { type PointInTime, pointInTime } from '../../src/core/time';
import {
  byUnit,
  type EdCourse,
  joinMoves,
  type Move,
  moodleUnit,
  otherPages,
  sortedUnits,
  thisSemester,
  type UnitKey,
} from '../../src/core/units';
import { echoOf, type Lecture, type SavedTool } from '../../src/core/videos';
import type { Stocks, UnitPage } from '../../src/store/material';
import type { EdOverview, Overview } from '../../src/store/moodle';

/*
 * The invented units of the approved mock, on its Wednesday, so that a picture
 * of the page can be laid beside a picture of the mock. Melbourne is 11 hours
 * ahead of UTC then.
 */
const at = (melbourne: string) =>
  pointInTime(Date.parse(`${melbourne}:00+11:00`));
export const NOW = at('2026-10-14T09:41');
const READ = at('2026-10-14T09:38');
const YESTERDAY = at('2026-10-13T21:14');

const UNITS: SavedUnit[] = [
  [1, 'ABC1001', 'Coastal Biology'],
  [2, 'ABC1002', 'Statistics for Fieldwork'],
  [3, 'ABC1003', 'Cities and Water'],
  [4, 'ABC1004', 'Writing with Data'],
  [5, 'ABC1005', 'Introduction to Soil Science'],
  [6, 'ABC1006', 'History of Maps and Map Making'],
  [7, 'ABC1007', 'Programming for Environmental Modelling'],
  [8, 'ABC1008', 'Professional Practice and Ethics'],
].map(([id, code, name]) => ({
  id: Number(id),
  code: String(code),
  name: String(name),
  lists: { at: READ, complete: true },
}));

type Made = Readonly<{
  unitId: number;
  name: string;
  module: string;
  due?: string;
  /** A second place says something else. */
  other?: string;
  progress?: Progress;
  more?: Partial<SavedItem>;
  kind?: FoundDate['kind'];
  /** Moodle does not list it any more. */
  lost?: true;
}>;
const assignment = (
  unitId: number,
  name: string,
  due?: string,
  more: Partial<Made> = {},
): Made => ({
  unitId,
  name,
  module: 'assign',
  ...(due ? { due } : {}),
  ...more,
});
const quiz = (...made: Parameters<typeof assignment>): Made => ({
  ...assignment(...made),
  module: 'quiz',
});
const activity = (...made: Parameters<typeof assignment>): Made => ({
  ...assignment(...made),
  module: 'scorm',
});

const DONE = [
  quiz(1, 'Weekly quiz 9', '2026-10-07T23:55', { progress: 'attempted' }),
  assignment(2, 'Problem set 4', '2026-10-04T23:55', { progress: 'submitted' }),
  assignment(3, 'Essay 1 outline', '2026-10-02T23:55', {
    progress: 'complete',
  }),
  assignment(2, 'Lab notebook 2', '2026-09-29T23:55', {
    progress: 'completeUnsubmitted',
  }),
];
const USUAL = [
  assignment(2, 'Lab notebook 3', '2026-10-13T23:55'),
  quiz(1, 'Weekly quiz 10', '2026-10-14T23:55'),
  assignment(4, 'Draft: one chart, one paragraph', '2026-10-15T17:00'),
  assignment(2, 'Problem set 5', '2026-10-18T23:55', { progress: 'submitted' }),
  quiz(1, 'Weekly quiz 11', '2026-10-21T23:55'),
  assignment(4, 'Final: one chart, one page', '2026-10-23T17:00'),
  assignment(3, 'Flood map report', '2026-10-26T23:55', {
    more: { changed: { from: at('2026-10-23T23:55'), at: READ } },
  }),
  assignment(2, 'Problem set 6', '2026-10-29T23:55'),
  ...DONE,
];
const FULL = [
  ...USUAL,
  assignment(6, 'Map critique', '2026-10-16T23:55', {
    other: '2026-10-19T23:55',
  }),
  assignment(7, 'Checkpoint 4: rainfall model', '2026-10-13T17:00'),
  quiz(5, 'Pre-lab quiz: soil texture', '2026-10-14T14:00'),
  assignment(
    8,
    'Group project part 2: method, data dictionary and a two-page reflection on how the team divided the work',
    '2026-10-15T23:55',
    { progress: 'draft' },
  ),
  assignment(5, 'Field report 2', '2026-10-16T17:00'),
  quiz(6, 'Reading quiz 8', '2026-10-18T23:55'),
  assignment(4, 'Peer feedback on two drafts', '2026-10-19T12:00'),
  assignment(8, 'Ethics case note', '2026-10-22T17:00'),
  quiz(6, 'Reading quiz 9', '2026-10-25T23:55'),
  assignment(5, 'Soil profile poster', '2026-10-28T17:00'),
  assignment(7, 'Final model and report', '2026-10-30T23:55'),
  assignment(8, 'Team presentation slides', '2026-10-27T09:00', {
    progress: 'submitted',
  }),
  assignment(6, 'Annotated map collection', '2026-11-02T23:55'),
  ...[1, 2, 3, 4, 5, 6].map((n) =>
    quiz(6, `Map quiz ${n}`, `2026-11-${10 + n}T23:55`),
  ),
  ...[1, 2, 3, 4, 5, 6, 7].map((n) =>
    assignment(7, `Old checkpoint ${n}`, `2026-0${n + 1}-20T17:00`),
  ),
  assignment(5, 'Bonus task'),
  assignment(1, 'Unit survey', undefined, {
    module: 'feedback',
    due: '2026-10-20T17:00',
    kind: 'suggested',
  }),
];

const GROUP = activity(1, 'Choose a field group', '2026-10-12T17:00', {
  module: 'choicegroup',
  more: { tracked: false },
});

const ED_READ: EdOverview = {
  lastTry: { at: READ, outcome: 'done' },
  lastRead: READ,
};
const edTried = (outcome: SyncOutcome): EdOverview => ({
  lastTry: { at: READ, outcome },
  lastRead: YESTERDAY,
});

type Change = Readonly<{
  made?: readonly Made[];
  units?: readonly SavedUnit[];
  outcome?: SyncOutcome;
  readAt?: PointInTime;
  moves?: readonly Move[];
  courses?: readonly EdCourse[];
  ed?: EdOverview;
  ticks?: readonly Tick[];
  /** Lessons with their dates (P-32). */
  shelves?: readonly EdShelf[];
}>;

function overview({
  made = USUAL,
  units = UNITS,
  outcome = 'done',
  readAt = READ,
  moves = [],
  courses = [],
  ed = ED_READ,
  ticks = [],
  shelves = [],
}: Change = {}): Overview {
  const items: SavedItem[] = [];
  const dates: SavedDate[] = [];
  made.forEach((one, n) => {
    const { unitId, name, module, due, other, kind, lost, ...rest } = one;
    const id = `moodle:${n + 1}`;
    const listed = module === 'assign' || module === 'quiz';
    items.push({
      id,
      unitId,
      name,
      module,
      path: `/mod/${module}/view.php?id=${n + 1}`,
      seenAt: readAt,
      ...(listed ? { list: due ? 'dated' : 'noDate' } : {}),
      ...(rest.progress ? { progress: rest.progress } : {}),
      ...rest.more,
    });
    const date = (source: 'list' | 'calendar', when: string) =>
      dates.push({
        id: `${source}:${n + 1}`,
        itemId: id,
        source,
        kind: kind ?? 'due',
        at: at(when),
        seenAt: lost ? YESTERDAY : readAt,
      });
    if (due && rest.more?.list !== 'unreadable')
      date(listed ? 'list' : 'calendar', due);
    if (other) date('calendar', other);
  });
  const lastRead = {
    at: readAt,
    from: at('2026-05-02T00:00'),
    until: at('2027-04-29T00:00'),
  };
  const timeZone = 'Australia/Melbourne';
  const sorted = byUnit(moves);
  const all = units.map((unit) => ({
    ...unit,
    lists: {
      at: unit.lists?.at ?? readAt,
      complete: unit.lists?.complete ?? true,
    },
  }));
  const everything = {
    units: all,
    items,
    dates,
    last: lastRead,
    timeZone,
    ticks,
  };
  const saved = thisSemester(everything, sorted);
  const groups = sortedUnits(all, joinMoves(sorted, all, courses), courses);
  const rows = groups.semester.flatMap((unit) =>
    shelves
      .filter(({ courseId }) => courseId === unit.onEd)
      .flatMap((shelf) => lessonRows(unit, shelf, ticks)),
  );
  return {
    lists: withLessonRows(deadlineLists(saved), rows),
    hidden: false,
    ed,
    lastRead,
    lastTry: { at: outcome === 'done' ? readAt : READ, outcome },
    timeZone,
    unread: unreadUnits(saved),
    units: groups,
    otherPages: otherPages(all),
  };
}

const nothing = (more: Partial<Overview>): Overview => ({
  hidden: false,
  unread: [],
  ed: {},
  ...more,
});
const tried = (outcome: SyncOutcome) => ({ lastTry: { at: READ, outcome } });

const inCompleted = (...ids: number[]): Move[] =>
  ids.map((id) => ({ id: moodleUnit(id), to: 'completed', at: YESTERDAY }));

const TWENTY: SavedUnit[] = Array.from({ length: 20 }, (_, n) => ({
  id: n + 1,
  code: n === 4 ? 'ABC1005/ABC5005' : `ABC10${String(n + 1).padStart(2, '0')}`,
  name:
    UNITS[n]?.name ??
    (n === 19
      ? 'Interdisciplinary Fieldwork, Laboratory Methods and Professional Communication for Environmental Scientists'
      : `Made-up Unit ${n + 1}`),
}));

const course = (id: number, written: string, name: string): EdCourse => {
  const code = /[A-Z]{3}\d{4}/.exec(written)?.[0];
  return {
    id,
    written,
    name,
    session: 'Semester 2',
    year: '2026',
    ...(code ? { code } : {}),
  };
};

/** The states of Manage units (S-11). They take what was moved since. */
export const UNIT_SCREENS = {
  /** Two on both sites, two on one only. */
  unitsOnEd: (moves: readonly Move[] = []) =>
    overview({
      units: UNITS.slice(0, 3).map((unit) => ({
        ...unit,
        name: `${unit.code} ${unit.name} - S2 2026`,
      })),
      courses: [
        course(901, 'ABC1001', 'Coastal Biology'),
        course(902, 'ABC1002 S2 2026', 'Statistics'),
        course(903, 'ABC10**', 'Peer tutors'),
      ],
      moves,
    }),
  noUnits: (moves: readonly Move[] = []) =>
    overview({ units: [], made: [], moves }),
  fourUnits: (moves: readonly Move[] = []) =>
    overview({ units: UNITS.slice(0, 4), moves }),
  twentyUnits: (moves: readonly Move[] = []) =>
    overview({
      units: TWENTY.map((unit) =>
        unit.id > 8
          ? { ...unit, lists: { at: at('2026-06-30T14:05'), complete: true } }
          : unit,
      ),
      moves: [
        ...inCompleted(...TWENTY.map(({ id }) => id).filter((id) => id > 8)),
        ...moves,
      ],
    }),
};

/** Every state of S-04 that this version can be in. */
export const SCREENS = {
  usual: () => overview(),
  /**
   * Past work that Moodle does not tick. Two of the packages have a mark; the
   * group selection and the lost survey can be marked done by the student.
   */
  untracked: (_: readonly Move[] = [], ticks: readonly Tick[] = []) =>
    overview({
      ticks,
      made: [
        GROUP,
        activity(4, 'Field trip survey', '2026-10-09T17:00', {
          module: 'survey',
          more: { tracked: true },
          lost: true,
        }),
        ...USUAL,
        activity(3, 'Tides package', '2026-10-12T23:55', {
          more: { marked: true },
        }),
        activity(3, 'Rivers package', '2026-10-11T23:55'),
        activity(3, 'Lakes package', '2026-10-20T23:55', {
          more: { marked: true },
        }),
      ],
    }),
  full: () => overview({ made: FULL }),
  empty: () => overview({ made: [] }),
  handedIn: () =>
    overview({
      made: [
        quiz(1, 'Weekly quiz 10', '2026-10-14T23:55', {
          progress: 'submitted',
        }),
        assignment(4, 'Draft: one chart', '2026-10-15T17:00', {
          progress: 'submitted',
        }),
        ...DONE,
      ],
    }),
  onlyOne: () =>
    overview({ made: [assignment(3, 'Flood map report', '2026-10-16T23:55')] }),
  check: () =>
    overview({
      made: [
        ...USUAL,
        assignment(2, 'Map critique', '2026-10-16T23:55', {
          other: '2026-10-19T23:55',
        }),
        assignment(3, 'Field sketch upload', '2026-10-16T23:55', {
          more: { list: 'unreadable' },
        }),
      ],
      units: UNITS.map((unit) =>
        unit.id === 3
          ? { ...unit, lists: { at: READ, complete: false } }
          : unit,
      ),
    }),
  notAUnit: () =>
    overview({
      made: [...USUAL, quiz(9, 'Library skills quiz', '2026-10-17T17:00')],
      units: [...UNITS, { id: 9, name: 'Library skills' }],
    }),
  updating: () => ({ ...overview(), running: READ }),
  loading: () => nothing({ running: READ }),
  signInFirst: () => nothing(tried('signedOut')),
  signedOut: () => overview({ outcome: 'signedOut', readAt: YESTERDAY }),
  cannotRead: () => overview({ outcome: 'changed', readAt: YESTERDAY }),
  neverRead: () => nothing(tried('unreachable')),
  tooMany: () => overview({ outcome: 'tooMany', readAt: YESTERDAY }),
  otherAccount: () =>
    nothing({
      hidden: true,
      hiddenBy: 'moodle',
      ...tried('otherAccount'),
      ed: { lastTry: { at: READ, outcome: 'done' } },
    }),
  edNotConnected: () =>
    overview({ ed: { lastTry: { at: READ, outcome: 'signedOut' } } }),
  edSignedOut: () => overview({ ed: edTried('signedOut') }),
  edCannotRead: () => overview({ ed: edTried('unreachable') }),
  edTooMany: () => overview({ ed: edTried('tooMany') }),
  bothSignedOut: () =>
    overview({
      outcome: 'signedOut',
      readAt: YESTERDAY,
      ed: edTried('signedOut'),
    }),
  edOtherAccount: () =>
    nothing({
      hidden: true,
      hiddenBy: 'ed',
      ...tried('done'),
      ed: { lastTry: { at: READ, outcome: 'otherAccount' } },
    }),
  completedUnit: () => overview({ moves: inCompleted(1, 2) }),
  /** Moodle tracks neither quiz, and only the first one is overdue. */
  untrackedQuiz: (_: readonly Move[] = [], ticks: readonly Tick[] = []) =>
    overview({
      ticks,
      made: [
        quiz(3, 'Reflection quiz', '2026-10-08T23:55', {
          more: { tracked: false },
        }),
        quiz(3, 'Reflection quiz to come', '2026-10-30T23:55', {
          more: { tracked: false },
        }),
        ...USUAL,
      ],
    }),
  /** The first one was marked done by the student. */
  ticked: () =>
    overview({
      made: [GROUP, ...USUAL],
      ticks: [{ id: 'moodle:1', at: NOW }],
    }),
  fault: () => overview({ made: [...USUAL, GROUP] }),
  storeFailed: () => undefined,
} satisfies Record<string, () => Overview | undefined>;

const row = (
  id: number,
  unit: number,
  when: string,
  title: string,
  more: Partial<AnnouncementRow> = {},
): AnnouncementRow => ({
  id: `ed:${id}`,
  site: 'ed',
  unit: `ABC100${unit}`,
  unitName: UNITS[unit - 1]?.name ?? '',
  title,
  html: `<p>Made-up words about “${title}”.</p>`,
  postedAt: at(when),
  link: `https://edstem.org/au/courses/90${unit}/discussion/${id}`,
  read: false,
  gone: false,
  ...more,
});
const FILE = 'https://static.au.edusercontent.com/files/made-up';
const MOODLE_FILE =
  'https://learning.monash.edu/pluginfile.php/1/mod_forum/post/1/way.png';

/** Every kind of part that Ed's texts have, as the reader hands it over. */
const EVERY_KIND = `<h3>Before the trip</h3><p>Bring <b>boots</b>, <i>a hat</i> and
<u>lunch</u>.<br>Read <a href="https://example.com/tides">the tide table</a>, <a href="#1">thread 1</a>
or <a href="mailto:nobody@example.com">write</a>.</p><ol start="3"><li><p>Third</p></li><li><p>Fourth</p>
<ul><li>Part of it</li></ul></li></ol><blockquote>The jetty is <s>open</s> closed. x<sup>2</sup></blockquote>
<pre>for tide in tides:\n    print(tide.a_very_long_name_that_goes_on_and_on_and_on_and_on_and_on_and_on_and_on)</pre>
<p><code>pip install boats</code></p><table><tr><th>Day</th><th>Low</th></tr><tr><td>Mon</td><td>05:10</td></tr></table>
<p><img src="${FILE}" alt="A map of the bay" width="2000" height="20"></p><p><img src="${FILE}"></p>
<p><a href="https://example.com/plan"><img src="${FILE}/missing" alt="The plan"></a></p>
<p><img src="https://pictures.example.com/a.png" alt="A boat"></p><object type="file" title="Tides.pdf"></object>
<object type="video"></object><object type="web"></object><object type="poll"></object><object type="other"></object>`;

/** What somebody could write to make Unidock do something. */
const HOSTILE = `<p id="root" class="banner" style="position:fixed;inset:0">Words stay</p>
<script>window.hacked = 1</script><img src=x onerror="window.hacked = 2"><svg onload="window.hacked = 3"><script>window.hacked = 4</script></svg>
<a href="javascript:window.hacked = 5">press me</a><a href="  JaVaScRiPt:window.hacked = 6">and me</a><a href="data:text/html,x">data</a>
<iframe src="https://example.com/frame" title="A frame"></iframe><iframe srcdoc="<script>parent.hacked = 7</script>"></iframe>
<object type="constructor" data="https://example.com/x.swf"></object><embed src="https://example.com/x.swf"><form action="https://example.com/send"><input name="password"><button>Sign in</button></form>
<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=window.hacked=8&gt;"></table></mtext></math>
<style>main { display: none }</style><link rel="stylesheet" href="https://example.com/x.css"><meta http-equiv="refresh" content="0;url=https://example.com/"><base href="https://example.com/">
<p onclick="window.hacked = 9" data-due="1" aria-hidden="true" tabindex="5">Last words</p>`;

const NEWS: AnnouncementRow[] = [
  row(1, 1, '2026-10-14T08:15', 'Boats leave an hour early', {
    html: EVERY_KIND,
  }),
  row(2, 2, '2026-10-13T16:20', 'Lab room changed', {
    id: 'moodle:2',
    site: 'moodle',
    html: `<p>Room 5, not 4.</p><p><img src="${MOODLE_FILE}" alt="The way there"></p>
<p><img src="https://learning.monash.edu/mod/quiz/view.php?id=1" alt="No file"></p><object type="file" title="Rooms.pdf"></object>
<h3><img src="data:image/png;base64,AAAA" alt="💬"> Ask us</h3><ul><li><img alt="🏫"> Room 5</li>
<li><img src="https://pictures.example.com/1.png" alt="👩🏽‍💻 "> Online</li><li><img src="data:image/png;base64,AAAA" alt="Plan 1"></li></ul>`,
    link: 'https://learning.monash.edu/mod/forum/discuss.php?d=2',
  }),
  row(3, 3, '2026-10-12T09:00', 'Guest lecture on Thursday', { read: true }),
  row(
    4,
    4,
    '2026-10-02T11:45',
    'A title that is so long that it does not fit into two lines of the list, however wide the window of the browser is made',
    { read: true, gone: true },
  ),
  row(5, 1, '2025-11-20T10:00', '', { read: true, html: '' }),
];
const NONE: Announcements = {
  rows: [],
  notRead: [],
  failed: [],
  elsewhere: [],
  noneOnMoodle: false,
};
const news = (saved: Announcements | undefined) => () => ({
  ...overview(),
  news: saved,
});

/** The states of Announcements (S-05). */
export const NEWS_SCREENS = {
  news: news({ ...NONE, rows: NEWS }),
  newsHostile: news({
    ...NONE,
    rows: [row(6, 1, '2026-10-14T08:15', '<img src=x>', { html: HOSTILE })],
  }),
  /** Deadlines and Ed's are there, Moodle's announcements are on their way. */
  newsMoodleLoading: () => ({
    ...news({ ...NONE, rows: NEWS.slice(0, 1), noneOnMoodle: true })(),
    running: READ,
  }),
  newsEdLoading: () => ({
    ...news({ ...NONE, rows: NEWS.slice(1, 2) })(),
    ed: {},
  }),
  newsLoading: () => nothing({ running: READ }),
  newsUnread: news({
    ...NONE,
    rows: NEWS,
    failed: [
      { unit: 'ABC1003', path: '/course/view.php?id=3' },
      { unit: 'ABC1006', path: '/course/view.php?id=6' },
    ],
  }),
  newsMany: news({
    ...NONE,
    rows: Array.from({ length: 60 }, (_, n) =>
      row(100 + n, 1 + (n % 8), '2026-09-01T10:00', `Weekly note ${60 - n}`, {
        read: n > 2,
        html: '<p>A long story.</p>'.repeat(60),
      }),
    ),
  }),
  newsPartly: news({
    ...NONE,
    rows: NEWS.slice(1, 3),
    notRead: ['ABC1001', 'ABC1004'],
    elsewhere: [
      { unit: 'ABC1005', name: 'Unit news', path: '/mod/forum/view.php?id=5' },
      { unit: 'ABC1006', path: '/mod/forum/index.php?id=6' },
    ],
  }),
  newsEmpty: news(NONE),
  newsNotRead: news(undefined),
  /** Moodle signed out before anything was read. */
  newsSignInFirst: () => nothing(tried('signedOut')),
  /** The deadlines were read, the announcements on Moodle were not (S-05). */
  newsFailed: () => ({
    ...news({
      ...NONE,
      rows: NEWS,
      failed: [{ unit: 'ABC1003', path: '/course/view.php?id=3' }],
    })(),
    newsFailed: { since: at('2026-10-14T07:30') },
  }),
};

/** Of a deadline-rich week, with more unread ones than Today shows at first. */
const MANY_UNREAD = Array.from({ length: 12 }, (_, n) =>
  row(
    200 + n,
    1 + (n % 8),
    `2026-10-13T10:${59 - n}`,
    n === 2
      ? 'Teams with a missing member: read this before you submit part 2 of the group project, or your mark may be lower'
      : `Week 10 note ${n + 1}`,
  ),
);
const today = (
  { made, units, ...more }: Change & Partial<Pick<Overview, 'newsFailed'>>,
  saved: Announcements | undefined,
) => ({
  ...overview({ ...(made ? { made } : {}), ...(units ? { units } : {}) }),
  ...more,
  news: saved,
});

/** The states of Today (S-03) that neither of its two pages has alone. */
export const TODAY_SCREENS = {
  today: () => today({}, { ...NONE, rows: NEWS }),
  todayFull: () =>
    today({ made: FULL }, { ...NONE, rows: [...NEWS, ...MANY_UNREAD] }),
  todayEmpty: () => ({
    ...today({ made: [] }, NONE),
    stocks: { ...ALL_READ, isAll: false },
  }),
  /** Material of three units, on Moodle and on Ed (P-30). */
  todayMaterial: (...pressed: Pressed) => withStocks({}, pressed),
  /** The files of a folder stand on the page of its week already. */
  todayFolderInWeek: (...pressed: Pressed) =>
    withStocks({}, pressed, filesInWeek),
  todayMaterialFault: (...pressed: Pressed) => withStocks({}, pressed),
  /** Nothing is left, and all of it was read. */
  todayAllDone: (...pressed: Pressed) => withStocks({ units: [] }, pressed),
  todayMaterialGaps: (...pressed: Pressed) =>
    withStocks(
      { units: [], notRead: ['ABC1004', 'Ed'], old: ['ABC1003'], isAll: false },
      pressed,
    ),
  /** Graded 2, 23 and 25 hours ago, in points and in words (P-13). */
  todayGrades: (...pressed: Pressed) =>
    withStocks({ graded: gradedAgo(25, 23, 2) }, pressed),
  todayGradesUnread: (...pressed: Pressed) =>
    withStocks({ gradesUnread: ['ABC1002', 'ABC1003'] }, pressed),
  /** A hundred at once, some with long names. */
  todayManyMaterials: (...pressed: Pressed) =>
    withStocks({ units: [stockOf(4, MANY_PIECES)] }, pressed),
  /** A page that is no unit, a date that is missing, and gaps in the news. */
  todayPartly: () =>
    today(
      {
        made: [
          ...USUAL,
          quiz(9, 'Library skills quiz', '2026-10-17T17:00'),
          assignment(3, 'Field sketch upload', '2026-10-16T23:55', {
            more: { list: 'unreadable' },
          }),
        ],
        units: [
          ...UNITS.map((unit) =>
            unit.id === 3
              ? { ...unit, lists: { at: READ, complete: false } }
              : unit,
          ),
          { id: 9, name: 'Library skills' },
        ],
        newsFailed: { since: at('2026-10-14T07:30') },
      },
      {
        ...NONE,
        rows: NEWS,
        notRead: ['ABC1004'],
        failed: [{ unit: 'ABC1003', path: '/course/view.php?id=3' }],
        elsewhere: [
          {
            unit: 'ABC1005',
            name: 'Unit news',
            path: '/mod/forum/view.php?id=5',
          },
        ],
      },
    ),
  todayEdLoading: () => today({ ed: {} }, { ...NONE, rows: NEWS.slice(1, 2) }),
  /** Ed answered first: its announcements are there, Moodle's nothing yet. */
  todayMoodleLoading: () => ({
    ...nothing({ running: READ, ed: ED_READ }),
    news: { ...NONE, rows: NEWS.slice(0, 1), noneOnMoodle: true },
  }),
  todayNewsNotRead: () => today({}, undefined),
};

/** The states of Settings (S-09). It does not depend on what was read. */
export const SETTINGS_SCREENS = { settings: () => overview() };

let pieces = 0;
const piece = (
  module: string,
  name: string,
  more: Partial<SavedPiece> = {},
): SavedPiece => {
  pieces += 1;
  return {
    id: `moodle:${500 + pieces}`,
    module,
    name,
    open: true,
    tracked: false,
    done: false,
    ...more,
  };
};
const DONE_THERE = { tracked: true, done: true };
const OPEN_THERE = { tracked: true };

/** Moodle's order: the opening section, then week after week. */
const MATERIAL: Material = {
  id: moodleUnit(1),
  readAt: READ,
  sections: [
    {
      id: 1,
      number: 0,
      title: 'Start here',
      hasText: true,
      pieces: [
        piece('forum', 'Announcements'),
        piece('resource', 'Unit guide.pdf', DONE_THERE),
      ],
    },
    ...Array.from({ length: 9 }, (_, n) => ({
      id: n + 2,
      number: n + 1,
      title: `Week ${n + 1}`,
      pieces: [
        piece('page', `Reading for week ${n + 1}`, DONE_THERE),
        piece('quiz', `Weekly quiz ${n + 1}`, n < 7 ? DONE_THERE : OPEN_THERE),
      ],
    })),
    {
      id: 11,
      number: 10,
      title: 'Week 10: Estuaries',
      current: true,
      hasText: true,
      pieces: [
        piece('label', 'Read these before the lab.'),
        piece('page', 'How an estuary fills', DONE_THERE),
        piece('resource', 'Slides 10', OPEN_THERE),
        piece('folder', 'Field photos'),
        piece('url', 'Tide table'),
        piece('lti', 'Learning Capture'),
        piece('assign', 'Weekly notes', OPEN_THERE),
        piece('scorm', 'Practice package'),
        piece(
          'resource',
          'A_file_with_a_name_that_is_so_long_that_it_never_ends_and_has_no_space_in_it_at_all.docx',
        ),
        piece('page', 'Old lab plan', { ...DONE_THERE, gone: true }),
        piece('page', 'Safety on the mudflats', OPEN_THERE),
        piece('page', 'Boat list'),
        piece('cms', 'Technology help'),
      ],
    },
    {
      id: 14,
      number: 13,
      title: 'Lab: the salt wedge',
      page: 10,
      pieces: [piece('cms', 'Lab intro'), piece('quiz', 'Lab questions')],
    },
    {
      id: 12,
      number: 11,
      title: 'Week 11',
      pieces: [piece('quiz', 'Weekly quiz 11', { tracked: true, open: false })],
    },
    { id: 13, number: 12, title: 'Week 12', pieces: [] },
  ],
};

const idOf = (name: string) => {
  const found = MATERIAL.sections
    .flatMap((section) => section.pieces)
    .find((one) => one.name === name);
  if (!found) throw new Error(`No item is called ${name}`);
  return found.id;
};
const textAt = (name: string) =>
  `unit/moodle:1/text/${idOf(name).slice('moodle:'.length)}` as const;
/** Where the text pages are: read, gone, waiting for the student, not read. */
export const TEXTS_AT = {
  read: textAt('How an estuary fills'),
  gone: textAt('Old lab plan'),
  waiting: textAt('Safety on the mudflats'),
  notRead: textAt('Boat list'),
} as const;

const savedText = (name: string, more: Partial<SavedText>): SavedText => ({
  id: idOf(name),
  unit: moodleUnit(1),
  name,
  readAt: READ,
  ...more,
});
/** Videos on YouTube and Panopto, one of which its player refuses. */
export const FILM = 'aB3_-fGh1jK';
export const REFUSED = 'refused-000';
export const PANOPTO = '0a1b2c3d-0000-4000-8000-00000000000a';
/** What was read of the pages of Coastal Biology. */
const SHELF: Pick<Shelf, 'weeks' | 'texts'> = {
  weeks: new Map([
    [
      10,
      {
        id: '1/10',
        unit: moodleUnit(1),
        number: 10,
        readAt: READ,
        texts: { 10: '<p>This week the tide does the <b>teaching</b>.</p>' },
        parts: Object.fromEntries(
          (
            [
              [
                'Read these before the lab.',
                {
                  way: 'none',
                  html: '<p>Read these before the lab. Bring <a href="/mod/page/view.php?id=9">boots</a>.</p>',
                },
              ],
              ['How an estuary fills', { way: 'manual' }],
              [
                'Slides 10',
                { way: 'manual', html: '<p>Pages 4 to 9 are for the lab.</p>' },
              ],
              ['Field photos', { way: 'none' }],
              ['Safety on the mudflats', { way: 'viewing' }],
              ['Boat list', { way: 'none' }],
              ['Technology help', { way: 'none', html: '' }],
              [
                'Lab intro',
                {
                  way: 'none',
                  html: '<style>.x{color:red}</style><div class="card"><a data-toggle="collapse" href="#part">What to bring</a><div id="part"><ul><li>Boots</li><li>A notebook</li></ul></div></div>',
                },
              ],
            ] as [string, Part][]
          ).map(([name, part]) => [idOf(name), part]),
        ),
      },
    ],
  ]),
  texts: new Map(
    [
      savedText('How an estuary fills', {
        html: `<h3>Salt below, fresh above</h3><p>The river flows out <i>over</i> the sea.</p><p><img src="${MOODLE_FILE}" alt="The salt wedge"></p><iframe title="Tide film" src="https://example.com/film"></iframe><table><tr><th>Tide</th><th>Salt</th></tr><tr><td>High</td><td>31</td></tr></table><div class="mediaplugin"><iframe title="The wedge in a tank" src="https://www.youtube.com/embed/${FILM}?si=made-up"></iframe></div>`,
      }),
      savedText('Old lab plan', { html: '<p>Meet at the pier.</p>' }),
      savedText('Field photos', {
        files: ['Site A / mud.jpg', 'Site A / reeds.jpg', 'map.pdf'].map(
          (name, n) => ({
            name,
            link: `https://learning.monash.edu/pluginfile.php/2/mod_folder/content/0/${n}?forcedownload=1`,
          }),
        ),
      }),
    ].map((text) => [text.id, text]),
  ),
};
/** Where a file is, which has to be opened anew each time. */
export const SLIDES_AT = textAt('Slides 10');

/** One page with a few words on it. */
function madeUpPdf(): Blob {
  const words = 'BT /F1 24 Tf 72 700 Td (Salt below, fresh above) Tj ET';
  const parts = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${words.length}>>stream\n${words}\nendstream`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  let file = '%PDF-1.4\n';
  let places = '0000000000 65535 f \n';
  parts.forEach((part, n) => {
    places += `${String(file.length).padStart(10, '0')} 00000 n \n`;
    file += `${n + 1} 0 obj${part}endobj\n`;
  });
  const end = `xref\n0 6\n${places}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${file.length}\n%%EOF`;
  return new Blob([file + end], { type: 'application/pdf' });
}

const lesson = (
  id: number,
  name: string,
  more: Partial<SavedLesson> = {},
): SavedLesson => ({
  id,
  name,
  open: true,
  timed: false,
  status: 'new',
  slides: 3,
  sign: '',
  ...more,
});
const slide = (
  id: number,
  kind: Slide['kind'],
  name: string,
  more: Partial<Slide> = {},
): Slide => ({ id, kind, name, done: false, ...more });
const lessonsOf = (
  courseId: number,
  modules: LessonList['modules'],
  lessons: readonly SavedLesson[],
  slides: readonly (readonly [number, readonly Slide[]])[],
  quizzes: readonly (readonly [number, readonly Question[]])[] = [],
  tasks: readonly (readonly [number, Partial<SavedTask>])[] = [],
): EdShelf => ({
  courseId,
  list: { id: `ed:${courseId}`, readAt: READ, modules, lessons },
  slides: new Map(
    slides.map(([id, slides]) => [
      id,
      { id, unit: `ed:${courseId}`, sign: '', readAt: READ, slides },
    ]),
  ),
  quizzes: new Map(
    quizzes.map(([id, questions]) => [
      id,
      { id, unit: `ed:${courseId}`, sign: '', readAt: YESTERDAY, questions },
    ]),
  ),
  tasks: new Map(
    tasks.map(([id, more]) => [
      id,
      { id, unit: `ed:${courseId}`, sign: '', readAt: YESTERDAY, ...more },
    ]),
  ),
});
const EXTRAS = { id: 2, name: 'Extras' };
const LESSONS = lessonsOf(
  901,
  [{ id: 1, name: 'Week 10' }, EXTRAS],
  [
    lesson(501, 'Lesson 10: Sampling a shoreline', {
      module: 1,
      status: 'begun',
      slides: 7,
    }),
    lesson(502, 'Practice test', { module: 2, timed: true, minutes: 45 }),
    lesson(503, 'Week 12: Tide tables', { open: false, later: true }),
    lesson(504, 'How to measure', { module: 2 }),
    lesson(505, 'Old field notes', { module: 2, gone: true }),
    lesson(506, 'Welcome', { status: 'done', slides: 2 }),
    lesson(507, 'Empty so far', { module: 2, slides: 0 }),
  ],
  [
    [
      501,
      [
        slide(1, 'text', 'Where to start', {
          done: true,
          html: '<p>Start at the <b>low tide</b> line.</p><p><img src="https://static.au.edusercontent.com/files/line" alt="The line"></p><object type="video" title="Film of the day"></object>',
        }),
        slide(2, 'text', 'Laying a transect', { done: true, html: '' }),
        slide(3, 'pdf', 'Field sheet', {
          done: true,
          file: 'https://static.au.edusercontent.com/files/sheet',
        }),
        slide(4, 'text', 'What to count', {
          html: '<p>Count from the top left of the frame.</p>',
        }),
        slide(5, 'quiz', 'Check yourself'),
        slide(6, 'code', 'Add up the counts', {
          html: '<p>Write a function that adds up one frame.</p><pre>def total(frame):</pre>',
        }),
        slide(7, 'other', ''),
      ],
    ],
    [505, [slide(8, 'text', 'Meet at the pier', { html: '<p>At nine.</p>' })]],
    [
      506,
      ['Map of the coast', 'Map of the pier'].map((name, n) =>
        slide(20 + n, 'pdf', name, {
          done: true,
          file: `https://static.au.edusercontent.com/files/map${n}`,
        }),
      ),
    ],
    [507, []],
  ],
);

const film = (address: string, name = '') =>
  `<object type="video" title="${name}" data="${address}"></object>`;
const onYouTube = (id: string, more = '') =>
  `https://www.youtube.com/watch?v=${id}${more}`;
const onPanopto = `https://monash.au.panopto.com/Panopto/Pages/Viewer.aspx?id=${PANOPTO}`;
/** A lesson with videos between its texts, and slides that are one. */
const FILMS = lessonsOf(
  901,
  [{ id: 1, name: 'Week 10' }],
  [
    lesson(571, 'Films of the shore', { module: 1, slides: 5 }),
    lesson(572, 'Film test', { module: 1, timed: true }),
    lesson(573, 'Films to come', { module: 1, open: false, later: true }),
    lesson(574, 'Films of last year', { module: 1, gone: true }),
    lesson(575, 'Films nobody read', { module: 1 }),
  ],
  [
    [574, [slide(76, 'text', '', { html: film(onYouTube(FILM)) })]],
    [
      571,
      [
        slide(71, 'text', 'Watch these in order', {
          html: `<p>First the tide.</p>${film(onYouTube(FILM, '&amp;t=90'), 'The tide comes in')}<p>Then the pier, and <a href="${onYouTube(FILM)}">one more if you like</a>.</p>${film(onPanopto)}<p>The last one is on another site.</p>${film('https://www.youtube.com.example.com/watch?v=aB3_-fGh1jK', 'A look-alike')}`,
        }),
        slide(72, 'video', 'The pier in winter', { video: onPanopto }),
        slide(73, 'video', 'Not there yet'),
        slide(74, 'text', 'Five short ones', {
          html: [1, 2, 3, 4, 5]
            .map((n) => film(onYouTube(`made-up-00${n}`), `Short ${n}`))
            .join(''),
        }),
        slide(75, 'text', 'Taken down', { html: film(onYouTube(REFUSED)) }),
      ],
    ],
  ],
);

const FLOOD: Question = {
  id: 1,
  kind: 'choice',
  html: '<p>When does the water come in?</p><p><img src="https://static.au.edusercontent.com/files/line" alt="The line"></p>',
  choices: ['<p>At <b>flood</b> tide</p>', '<p>At ebb tide</p>'],
  answered: true,
  answer: [0],
  right: true,
};
const QUESTIONS: readonly Question[] = [
  FLOOD,
  {
    id: 2,
    kind: 'choice',
    html: '<p>Which of these carry salt?</p>',
    choices: [
      '<p>Rain</p>',
      '<p>Spray</p>',
      '<p>Groundwater-near-the-very-edge-of-the-shoreline-and-below</p>',
    ],
    answered: true,
    answer: [0, 1],
    right: false,
  },
  {
    id: 3,
    kind: 'trueFalse',
    html: '<p>An estuary is always salty.</p>',
    answered: true,
    answer: false,
  },
  { id: 4, kind: 'other', html: '', answered: true },
];
const code = (id: number, name: string, more: Partial<Slide> = {}) =>
  slide(id, 'code', name, { task: id * 10, ...more });
/** Code tasks on Ed in every state. */
const TASKS = lessonsOf(
  901,
  [EXTRAS],
  [
    lesson(561, 'Counting with code', { module: 2, free: true, slides: 8 }),
    lesson(562, 'One try only', { module: 2, slides: 1 }),
    lesson(563, 'Old task', { module: 2, free: true, gone: true }),
  ],
  [
    [
      561,
      [
        code(61, 'Add up the counts', {
          done: true,
          html: '<p>Write a function that adds up one frame.</p>',
        }),
        code(62, 'Find the largest'),
        code(63, 'Sort the frames'),
        code(64, 'Draw the shoreline'),
        code(65, 'Not read'),
        code(66, 'Broken'),
        code(67, 'Handed in by hand', { done: true }),
        code(68, 'Too many tries'),
      ],
    ],
    [562, [code(69, 'Only once')]],
    [563, [code(70, 'From last year')]],
  ],
  [],
  (
    [
      [
        61,
        {
          state: 'passed',
          tests: { passed: 5, all: 5 },
          mark: '9',
          feedback:
            '<p>Good, and <b>clear</b>.</p><pre>total = sum(one_very_long_name_for_a_frame[index] for index in range(len(one_very_long_name_for_a_frame)))</pre>',
          more: true,
        },
      ],
      [62, { state: 'failed', tests: { passed: 2, all: 5 } }],
      [63, { state: 'waiting' }],
      [64, undefined],
      [66, { state: 'error' }],
      [67, { state: 'submitted', feedback: '<p>See me about line 3.</p>' }],
      [68, { state: 'unmarked' }],
      [70, { state: 'other' }],
    ] as [number, Omit<Submission, 'at'> | undefined][]
  ).map(([id, last]): [number, Partial<SavedTask>] => [
    id,
    last ? { last: { at: YESTERDAY, ...last } } : {},
  ]),
);
/** Quizzes on Ed in every state. */
const QUIZZES = lessonsOf(
  901,
  [EXTRAS],
  [
    lesson(551, 'Quizzes on tides', { module: 2, free: true, slides: 5 }),
    lesson(552, 'One attempt only', { module: 2, slides: 1 }),
    lesson(553, 'Old quiz', { module: 2, free: true, gone: true }),
  ],
  [
    [
      551,
      [
        slide(51, 'quiz', 'Finished', {
          done: true,
          html: '<p>Think of the last field trip.</p>',
        }),
        slide(52, 'quiz', 'Half done'),
        slide(53, 'quiz', 'Not read'),
        slide(54, 'quiz', 'Without questions'),
        slide(55, 'text', 'The end', { html: '<p>Well done.</p>' }),
      ],
    ],
    [552, [slide(56, 'quiz', 'Only once')]],
    [553, [slide(57, 'quiz', 'From last year')]],
  ],
  [
    [51, QUESTIONS],
    [
      52,
      [
        FLOOD,
        {
          id: 5,
          kind: 'trueFalse',
          html: '<p>Sand is finer than silt.</p>',
          answered: false,
        },
        { id: 6, kind: 'other', html: '', answered: false },
      ],
    ],
    [54, []],
    [57, QUESTIONS.slice(3)],
  ],
);

const DUE_SOON = lesson(521, 'Reading the tide chart', {
  module: 1,
  status: 'begun',
  slides: 2,
  due: { at: at('2026-10-17T23:55') },
  datedAt: READ,
});
/** Lessons in every state that a date can be in (P-32). */
const DATED = lessonsOf(
  901,
  [{ id: 1, name: 'Week 10' }],
  [
    DUE_SOON,
    lesson(522, 'Sand or silt?', {
      due: { at: at('2026-10-19T17:00'), closes: true },
      datedAt: READ,
    }),
    lesson(523, 'Shoreline test', {
      timed: true,
      minutes: 45,
      due: { at: at('2026-10-20T10:00') },
      datedAt: READ,
    }),
    lesson(524, 'Moved lesson', {
      due: { at: at('2026-10-22T23:55') },
      datedAt: READ,
      changed: { from: at('2026-10-20T23:55'), at: READ },
    }),
    lesson(525, 'Odd date', { due: { unread: true }, datedAt: READ }),
    lesson(526, 'Closed early', {
      due: { at: at('2026-10-12T17:00'), closes: true },
      datedAt: READ,
    }),
    lesson(527, 'Taken away', {
      due: { at: at('2026-10-11T17:00') },
      datedAt: YESTERDAY,
      gone: true,
    }),
    lesson(528, 'Lost its date', { datedAt: YESTERDAY }),
    lesson(529, 'Finished lesson', {
      status: 'done',
      due: { at: at('2026-10-09T17:00') },
      datedAt: READ,
    }),
    lesson(530, 'Not out yet', {
      open: false,
      later: true,
      due: { at: at('2026-10-30T17:00') },
      datedAt: READ,
    }),
  ],
  [
    [
      521,
      [
        slide(30, 'text', 'High and low', {
          done: true,
          html: '<p>Twice.</p>',
        }),
        slide(31, 'quiz', 'Try it'),
      ],
    ],
  ],
);
/** Of a unit that is only on Ed. */
const DATED_ON_ED = lessonsOf(
  903,
  [],
  [
    lesson(611, 'Your first session', {
      due: { at: at('2026-10-16T17:00') },
      datedAt: READ,
    }),
    lesson(612, 'Notes for tutors'),
  ],
  [],
);

/** What can become of a file that was opened. */
export const FILES: Record<OpenedFile['kind'], OpenedFile> = {
  pdf: { kind: 'pdf', name: 'Estuaries.pdf', blob: madeUpPdf() },
  other: { kind: 'other', name: 'Estuaries.pptx', size: 2_480_000 },
  tooLarge: { kind: 'tooLarge', name: 'Estuaries.pdf', size: 310_000_000 },
  signedOut: { kind: 'signedOut' },
  refused: { kind: 'refused' },
  elsewhere: { kind: 'elsewhere' },
  unreachable: { kind: 'unreachable' },
};

/** The page once the student has opened these items. */
export const afterReading = (
  page: UnitPage,
  opened: ReadonlySet<string>,
): UnitPage => {
  const { shelf, ed } = page;
  if (ed) {
    const slides = new Map(ed.slides);
    for (const { id, sign } of ed.list.lessons)
      if (opened.has(`ed:${id}`)) {
        const read = slides.get(id)?.slides ?? [
          slide(id * 10, 'text', 'Read just now', { html: '<p>Fresh.</p>' }),
        ];
        slides.set(id, {
          id,
          unit: ed.list.id,
          sign,
          readAt: NOW,
          slides: read,
        });
      }
    page = { ...page, ed: { ...ed, slides } };
  }
  if (!shelf) return page;
  const texts = new Map(shelf.texts);
  for (const one of shelf.sections.flatMap(({ pieces }) => pieces))
    if (opened.has(one.id))
      texts.set(
        one.id,
        one.module === 'folder'
          ? savedText(one.name, { ...texts.get(one.id), readAt: NOW })
          : savedText(one.name, { html: '<p>Read just now.</p>', readAt: NOW }),
      );
  return { ...page, shelf: { ...shelf, texts } };
};
const missed = (page: UnitPage): UnitPage => {
  const { shelf } = page;
  const saved = shelf?.weeks.get(10);
  if (!shelf || !saved) return page;
  const ids = [idOf('Read these before the lab.'), idOf('Boat list')];
  const week = { ...saved, missed: { times: 3, ids } };
  return { ...page, shelf: { ...shelf, weeks: new Map([[10, week]]) } };
};

/** Coastal Biology, on Moodle and on Ed, which its semester says. */
const ON_BOTH: Change = {
  units: UNITS.map((unit) =>
    unit.id === 1 ? { ...unit, name: `${unit.name} - S2 2026` } : unit,
  ),
  courses: [
    course(901, 'ABC1001', 'Coastal Biology'),
    course(903, 'ABC10**', 'Peer tutors'),
  ],
};
let grades = 0;
const grade = (
  name: string,
  module: string | undefined,
  score: string | undefined,
  max?: number,
  more: Partial<GradeItem> = {},
): GradeItem => {
  grades += 1;
  return {
    id: grades,
    name,
    ...(module ? { module, cmid: 800 + grades } : {}),
    ...(score ? { mark: score } : {}),
    ...(Number(score) >= 0 ? { points: Number(score) } : {}),
    ...(max ? { max } : {}),
    ...more,
  };
};
const LABS = { id: 20, name: 'Labs in the field' };
/** Each kind of mark, of part and of feedback. */
const GRADES: SavedGrades = {
  id: moodleUnit(1),
  readAt: READ,
  items: [
    grade('Shore survey report (25%)', 'assign', '62.50', 80, {
      feedback:
        '<h3>What went well</h3><p>A <b>clear</b> method, and the tables are easy to read.</p><ul><li>Say where the frame lay</li><li><a href="/mod/page/view.php?id=9">See the sample report</a></li></ul>',
    }),
    ...[9, 7.5, 0, 10, 8.25].map((mark, n) =>
      grade(`Weekly quiz ${n + 1}`, 'quiz', mark.toFixed(2), 10),
    ),
    grade('Weekly quiz 6', 'quiz', undefined, 10),
    grade('Mud cores', 'assign', '14.00', 20, {
      group: LABS,
      feedback: '<p>Label every core.</p>',
    }),
    grade('Salt wedge', 'quiz', undefined, 20, { group: LABS }),
    grade('Field manners', undefined, 'Satisfactory', undefined, {
      group: LABS,
    }),
    grade('Attendance', 'attendance', '85.00 %', 100, { points: 85 }),
    grade(
      'A_package_with_a_name_that_is_so_long_that_it_never_ends_and_has_no_space_in_it_at_all',
      'scorm',
      '1250',
      2000,
    ),
    grade('Practice package', 'scorm', '5.00'),
    grade('Essay on the tides', 'assign', undefined, 100),
  ],
};
/** With percentages that the student saved, in the order of the parts. */
const withWorth =
  (percents: readonly number[], items = GRADES.items) =>
  (usual: UnitPage): UnitPage => ({
    ...usual,
    grades: { ...GRADES, items },
    worth: worthToSave(
      GRADES.id,
      items,
      partsOf(items).flatMap(({ id }, n) => {
        const percent = percents[n];
        return percent === undefined ? [] : { part: id, percent };
      }),
    ),
  });
const withGrades = (change: Partial<SavedGrades>) => (usual: UnitPage) => ({
  ...usual,
  grades: { ...GRADES, ...change },
});
/** One unit with all that is saved of it, beside the pages of all units. */
const one =
  (
    {
      running,
      moves: before = [],
      ...change
    }: Change & Partial<Pick<Overview, 'running'>> = {},
    page: (usual: UnitPage) => UnitPage = (usual) => usual,
  ) =>
  (moves: readonly Move[] = [], ticks: readonly Tick[] = []) => {
    const { lists } = overview({
      made: USUAL.filter(({ unitId }) => unitId === 1),
    });
    const usual: UnitPage = {
      material: MATERIAL,
      grades: GRADES,
      ...(lists ? { deadlines: lists } : {}),
      ticks,
      news: { ...NONE, rows: NEWS.filter(({ unit }) => unit === 'ABC1001') },
    };
    const { material } = page(usual);
    const shelf = material && {
      ...SHELF,
      unitId: 1,
      sections: material.sections,
    };
    return {
      ...overview({ ...ON_BOTH, ...change, moves: [...before, ...moves] }),
      ...(running ? { running } : {}),
      one: { 'moodle:1': page({ ...usual, ...(shelf ? { shelf } : {}) }) },
    };
  };
/** Deadlines and Today with the dates of Ed among Moodle's. */
export const ED_SCREENS = {
  edDates: (moves: readonly Move[] = [], ticks: readonly Tick[] = []) => ({
    ...overview({ ...ON_BOTH, moves, ticks, shelves: [DATED, DATED_ON_ED] }),
    news: NONE,
    stocks: ALL_READ,
    one: {
      'moodle:1': {
        ticks,
        news: NONE,
        ed: DATED,
        material: MATERIAL,
      } satisfies UnitPage,
    },
  }),
  /** One list of lessons was not read in the last sync. */
  edListUnread: () => {
    const saved = overview({ ...ON_BOTH, shelves: [DATED_ON_ED] });
    const unread = { unit: 'ABC1001', onEd: 901, complete: false, items: [] };
    return { ...saved, unread: [unread], news: NONE, stocks: ALL_READ };
  },
  /** Moodle was never read, and Ed was. */
  edDatesOnly: () => {
    const { lists } = overview({
      made: [],
      units: [],
      courses: [course(903, 'ABC10**', 'Peer tutors')],
      shelves: [DATED_ON_ED],
    });
    if (!lists) throw new Error('No dates');
    const dated = lists.dated.map((row) =>
      row.lesson
        ? { ...row, lesson: { ...row.lesson, onlyOnEd: true as const } }
        : row,
    );
    return {
      ...nothing({ ...tried('signedOut'), ed: ED_READ }),
      lists: { ...lists, dated },
      news: { ...NONE, noneOnMoodle: true },
    };
  },
};
const noMaterial = ({ material: _, shelf: __, ...page }: UnitPage): UnitPage =>
  page;
const material = (change: Partial<Material>) => (page: UnitPage) => ({
  ...page,
  material: { ...MATERIAL, ...change },
});

const withLessons =
  (ed: EdShelf = LESSONS) =>
  (page: UnitPage): UnitPage => ({ ...page, ed });
const onlyOnEd = (ed?: EdShelf) => () => ({
  ...one()(),
  one: {
    'ed:903': {
      ...(ed ? { ed } : {}),
      ticks: [],
      news: {
        ...NONE,
        rows: [
          row(7, 1, '2026-10-12T09:00', 'Tutors wanted', {
            unit: 'ABC10**',
            unitName: 'Peer tutors',
          }),
        ],
      },
    },
  },
});

/** The unit with a link to its lecture recordings, and one to another tool. */
const RECORDINGS = piece('lti', 'Lecture recordings');
const TUTORS = piece('lti', 'Ask a tutor');
const lecture = (
  id: string,
  name: string,
  written?: string,
  more: Partial<Lecture> = {},
): Lecture => ({
  id,
  name,
  ...(written ? { at: at(written) } : {}),
  ...more,
});
/** As Echo360 writes the number of a lecture. */
export const LECTURE =
  'G_0a1b-2c_2026-10-12T09:00:00.000_2026-10-12T10:00:00.000';
const LECTURES = [
  lecture(LECTURE, 'Lecture 10: How an estuary fills', '2026-10-12T09:00', {
    picture: '/0000.0a1b/0c2d-3e/1/poster1.jpg',
  }),
  lecture(
    'b',
    'Lecture 9: Counting what lives on a shore, with everything that may go wrong',
    '2026-10-05T09:00',
  ),
  lecture('c', 'Lecture 8: Salt', '2025-10-06T09:00'),
  lecture('d', ''),
  lecture('e', 'Lecture 11: Mangroves', '2026-10-19T09:00', {
    isWaiting: true,
  }),
];
const ECHO: SavedTool = {
  id: RECORDINGS.id,
  unit: moodleUnit(1),
  isEcho: true,
  section: 'made-up',
  lectures: LECTURES,
  readAt: READ,
  lastTry: { at: READ, outcome: 'done' },
};
const NO_ECHO = { id: TUTORS.id, unit: moodleUnit(1), isEcho: false };
const neverRead = (outcome?: SyncOutcome): SavedTool => ({
  id: ECHO.id,
  unit: ECHO.unit,
  isEcho: true,
  ...(outcome ? { lastTry: { at: READ, outcome } } : {}),
});
type Pressed = [moves?: readonly Move[], ticks?: readonly Tick[]];
const videos =
  (
    tools: readonly SavedTool[] = [ECHO, NO_ECHO],
    pieces: readonly SavedPiece[] = [RECORDINGS, TUTORS],
    change: Change = {},
  ) =>
  (moves: readonly Move[] = [], ticks: readonly Tick[] = []) => {
    const echo = echoOf(tools);
    const shown = one(change, (usual) => ({
      ...usual,
      tools,
      material: {
        ...MATERIAL,
        sections: MATERIAL.sections.map((section) => ({
          ...section,
          pieces: [
            ...section.pieces.filter(({ module }) => module !== 'lti'),
            ...(section.number === 0 ? pieces : []),
          ],
        })),
      },
    }))(moves, ticks);
    return { ...shown, ...(echo ? { echo } : {}) };
  };
const WEEK_FILM = `<p>Before the lab:</p><iframe title="What to bring" src="https://www.youtube.com/embed/made-up-wee"></iframe>`;
/** A unit of which every page and lesson was read. */
const nothingMissing =
  (make: ReturnType<typeof videos>, ed: EdShelf = lessonsOf(901, [], [], [])) =>
  (...pressed: Pressed) => {
    const shown = make(...pressed);
    const page = shown.one['moodle:1'];
    const sections = [
      { id: 1, number: 0, title: 'Start', pieces: [{ ...TUTORS }] },
    ];
    const material = { ...MATERIAL, sections };
    return { ...shown, one: { 'moodle:1': { ...page, material, ed } } };
  };
/** The lecture recordings of a unit (S-06, S-07). */
export const VIDEO_SCREENS = {
  videos: videos(),
  /** Asked for the first time: where its tools lead is not known. */
  videosReading: videos([]),
  /** Echo360 is known, and the student is being signed in. */
  videosSigningInReading: videos([neverRead(), NO_ECHO]),
  videosSignedOutFault: videos([neverRead('signedOut'), NO_ECHO]),
  /** The lectures are there, and the sign-in has ended. */
  videosEndedFault: videos([
    { ...ECHO, readAt: YESTERDAY, lastTry: { at: READ, outcome: 'signedOut' } },
    NO_ECHO,
  ]),
  videosOldFault: videos([
    { ...ECHO, readAt: YESTERDAY, lastTry: { at: READ, outcome: 'changed' } },
    NO_ECHO,
  ]),
  videosNotReadFault: videos([NO_ECHO]),
  videosNone: nothingMissing(videos([NO_ECHO], [TUTORS])),
  /** The same, but one lesson is timed and is never read. */
  videosNoneTimed: nothingMissing(
    videos([NO_ECHO], [TUTORS]),
    lessonsOf(901, [], [lesson(572, 'Film test', { timed: true })], []),
  ),
  videosEmpty: videos([{ ...ECHO, lectures: [] }, NO_ECHO]),
  videosCut: videos([{ ...ECHO, isCut: true }, NO_ECHO]),
  /** They stand in the lessons and the pages too. */
  videosInTexts: one({}, (page) => {
    const { shelf } = page;
    const week = shelf?.weeks.get(10);
    return {
      ...withLessons(FILMS)(page),
      ...(shelf &&
        week && {
          shelf: {
            ...shelf,
            weeks: new Map([
              ...shelf.weeks,
              [10, { ...week, texts: { 10: WEEK_FILM } }],
            ]),
          },
        }),
    };
  }),
  videosCompleted: videos(undefined, undefined, { moves: inCompleted(1) }),
};

const ALL_READ: Stocks = {
  units: [],
  ticks: [],
  notRead: [],
  old: [],
  isAll: true,
  graded: [],
  gradesUnread: [],
};
/** The marked assignments of the first unit, graded so many hours ago. */
const gradedAgo = (...hours: number[]): Stocks['graded'] => {
  const { unit } = stockOf(1, []);
  const works = [
    ...GRADES.items.filter(
      ({ module, mark }) => module === 'assign' && mark !== undefined,
    ),
    grade('Safety briefing', 'assign', 'Satisfactory'),
  ];
  return hours.map((ago, n) => {
    const item = works[n];
    if (!item) throw new Error('No assignment with a mark is left');
    return { unit, item, at: pointInTime(NOW - ago * 60 * 60_000) };
  });
};
const stockOf = (
  unitId: number,
  sections: Stock['sections'],
  list?: LessonList,
): Stock => {
  const { code = '', name } = UNITS[unitId - 1] ?? { name: '' };
  return {
    unit: {
      id: moodleUnit(unitId),
      code,
      name,
      on: ['moodle'],
      ...(list ? { onEd: 901 } : {}),
      updated: READ,
    },
    sections,
    ...(list ? { list } : {}),
  };
};
const section = (
  number: number,
  title: string,
  pieces: readonly SavedPiece[],
  current = false,
) => ({
  id: 100 + number,
  number,
  title,
  pieces,
  ...(current ? { current: true as const } : {}),
});
const MANY_PIECES = [
  section(
    1,
    'Week 1',
    Array.from({ length: 100 }, (_, n) =>
      piece(
        ['page', 'resource', 'url', 'scorm'][n % 4] ?? '',
        n === 1
          ? 'A_reading_with_a_name_that_is_so_long_that_it_never_ends_and_has_no_space_in_it.pdf'
          : `Reading ${n + 1}`,
        n % 5 === 4 ? OPEN_THERE : {},
      ),
    ),
    true,
  ),
];
const OF_ANOTHER = [
  section(1, 'Week 1', [piece('page', 'What is a sample?')]),
  section(2, '', [piece('url', 'A map of samples')], true),
  section(3, 'Week 3', [piece('resource', 'Handout 3', OPEN_THERE)]),
];
const filesInWeek = (page: UnitPage): UnitPage => {
  const { shelf } = page;
  const saved = shelf?.weeks.get(10);
  if (!shelf || !saved) return page;
  const files = [{ name: 'kelp.jpg', link: MOODLE_FILE }];
  const parts = {
    ...saved.parts,
    [idOf('Field photos')]: { way: 'none' as const, files },
  };
  const weeks = new Map([[10, { ...saved, parts }]]);
  return { ...page, shelf: { ...shelf, weeks } };
};
/** Today with material, and the page of the unit that a press leads to. */
const withStocks = (
  more: Partial<Stocks>,
  [moves, ticks = []]: Pressed,
  change = (page: UnitPage) => page,
) => ({
  ...one({}, (page) => change(withLessons()(page)))(moves, ticks),
  news: { ...NONE, rows: NEWS },
  stocks: {
    ...ALL_READ,
    units: [
      stockOf(1, MATERIAL.sections, LESSONS.list),
      stockOf(2, OF_ANOTHER),
    ],
    ticks,
    ...more,
  },
});

/** The states of the page of one unit (S-06). */
export const ONE_SCREENS = {
  unit: one(),
  unitEmpty: one({}, material({ sections: [] })),
  unitNotRead: one({}, noMaterial),
  unitLoading: one({ running: READ }, noMaterial),
  /** The last sync read the unit, but not what stands in it. */
  unitOld: one({}, material({ readAt: YESTERDAY })),
  unitSignedOut: one({ outcome: 'signedOut', readAt: YESTERDAY }),
  unitCannotRead: one({ outcome: 'changed', readAt: YESTERDAY }),
  unitCompleted: one({ moves: inCompleted(1) }),
  unitFault: one({ moves: inCompleted(1) }),
  /** A press on a text is on its way, and stays so. */
  unitReading: one(),
  /** Some of it could not be read in three syncs (G-09). */
  unitMissed: one({}, missed),
  /** A package has its mark on Moodle, and its deadline is over (P-26). */
  unitWithMark: one({}, (page) => {
    const [row] = page.deadlines?.dated ?? [];
    if (!page.deadlines || !row) throw new Error('No deadline to copy');
    const over = {
      ...row,
      id: idOf('Practice package'),
      name: 'Practice package',
      module: 'scorm',
      dates: [YESTERDAY],
      marked: true as const,
    };
    const dated = [over, ...page.deadlines.dated];
    return { ...page, deadlines: { ...page.deadlines, dated } };
  }),
  /** Its grades: none, no page, never read, asked for but not read, old. */
  unitGradesNone: one({}, withGrades({ items: [] })),
  unitGradesNoPage: one({}, withGrades({ items: [], noPage: true })),
  unitGradesNotRead: one({}, ({ grades: _, ...usual }) => usual),
  unitGradesLoading: one({ running: READ }, ({ grades: _, ...usual }) => usual),
  unitGradesFailed: one({}, (usual) => ({
    ...usual,
    grades: { id: GRADES.id, items: [], unread: true },
  })),
  unitGradesOld: one({}, withGrades({ readAt: YESTERDAY, unread: true })),
  /** What the parts are worth: in no name, all saved, 40% in all, one new. */
  unitGradesPlain: one(
    {},
    withGrades({
      items: [
        ...GRADES.items.filter(({ name }) => !/%|^Weekly/.test(name)),
        grade('Only quiz', 'quiz', '4.00', 5),
      ],
    }),
  ),
  unitGradesWorth: one({}, withWorth([25, 15, 15, 5, 0, 40])),
  unitGradesShort: one({}, withWorth([15, 25, 0, 0, 0, 0])),
  unitGradesNew: one({}, withWorth([25, 15, 15, 5, 0])),
  unitGradesOpen: one(
    {},
    withWorth(
      [40, 60],
      [
        grade('Essay', 'assign', undefined, 100),
        grade('Exam', undefined, undefined, 50),
      ],
    ),
  ),
  unitGradesFault: one(),
  /** The same unit with its lessons on Ed. */
  unitLessons: one({}, withLessons()),
  unitLessonsReading: one({}, withLessons()),
  unitLessonsFault: one({}, withLessons()),
  unitQuiz: one({}, withLessons(QUIZZES)),
  unitQuizReading: one({}, withLessons(QUIZZES)),
  unitQuizFault: one({}, withLessons(QUIZZES)),
  unitTask: one({}, withLessons(TASKS)),
  unitTaskReading: one({}, withLessons(TASKS)),
  unitTaskFault: one({}, withLessons(TASKS)),
  /** The list was not read for a while, and one lesson never was. */
  unitLessonsOld: one(
    {},
    withLessons({
      ...LESSONS,
      list: { ...LESSONS.list, readAt: YESTERDAY, missed: { times: 1 } },
      slides: new Map([
        ...LESSONS.slides,
        [504, { id: 504, unit: 'ed:901', slides: [], missed: { times: 3 } }],
      ]),
    }),
  ),
  /** Only on Ed, with lessons and with none. */
  unitEdLessons: onlyOnEd(
    lessonsOf(
      903,
      [{ id: 1, name: 'First steps' }, EXTRAS],
      [
        lesson(601, 'Meet your tutor', { module: 1, status: 'done' }),
        lesson(602, 'Plan a session', { module: 2 }),
      ],
      [],
    ),
  ),
  /** Its deadlines are all on Ed. */
  unitEdDates: (moves: readonly Move[] = [], ticks: readonly Tick[] = []) => {
    const { lists } = overview({
      ...ON_BOTH,
      made: [],
      moves,
      shelves: [DATED_ON_ED],
    });
    const page = onlyOnEd(DATED_ON_ED)();
    const one = {
      ...page.one['ed:903'],
      ticks,
      ...(lists ? { deadlines: lists } : {}),
    };
    return { ...page, one: { 'ed:903': one } };
  },
  unitNoLessons: onlyOnEd(lessonsOf(903, [], [], [])),
  unitOnlyOnEd: onlyOnEd(),
};

/** One unit with all that can be found, and a completed one (S-08). */
const searched = one({ moves: inCompleted(3) }, (page) => {
  const { shelf } = withLessons()(page);
  const long = savedText('Old lab plan', {
    html: `${'<p>Nothing of it stands here.</p>'.repeat(60)}<p>Only here: a kayak.</p>`,
  });
  return {
    ...withLessons()(page),
    tools: [ECHO],
    ...(shelf && {
      shelf: { ...shelf, texts: new Map([...shelf.texts, [long.id, long]]) },
    }),
  };
});
const withNews = (...pressed: Pressed) => ({
  ...searched(...pressed),
  news: { ...NONE, rows: NEWS },
});
export const SEARCH_SCREENS = {
  search: withNews,
  /** The index is not finished yet. */
  searchIndexing: withNews,
  searchNotRead: () => nothing({ running: READ }),
  searchOtherAccount: () => SCREENS.otherAccount(),
};

/** Student support (S-10). */
export const SUPPORT_SCREENS = {
  support: () =>
    overview({
      units: [
        ...UNITS,
        { id: 31, name: 'Science student hub' },
        { id: 32, name: 'Library skills, with a name that takes two lines' },
      ],
    }),
  supportNone: () => overview(),
  supportReading: () => nothing({ running: READ }),
  supportNotRead: () => nothing(tried('signedOut')),
  supportOtherAccount: () => SCREENS.otherAccount(),
};

/** What the search looks in, made from what the other pages show. */
export const findableOf = (saved: Overview): Findable | undefined => {
  const { units, lists, hidden } = saved;
  if (!units || hidden) return undefined;
  const pages = ('one' in saved ? saved.one : {}) as Record<UnitKey, UnitPage>;
  const news = ('news' in saved ? saved.news : NONE) as Announcements;
  const all = [...units.semester, ...units.completed];
  return {
    units,
    lists,
    material: new Map(
      all.map(({ id }) => {
        const { shelf, ed, tools = [] } = pages[id] ?? {};
        return [id, { shelf, ed, tools }];
      }),
    ),
    news: news.rows.flatMap(({ unit: code, ...row }) => {
      const unit = all.find((one) => one.code === code);
      return unit ? [{ ...row, unit: unit.id }] : [];
    }),
  };
};

export type ScreenName =
  | keyof typeof SEARCH_SCREENS
  | keyof typeof SUPPORT_SCREENS
  | keyof typeof ED_SCREENS
  | keyof typeof ONE_SCREENS
  | keyof typeof SCREENS
  | keyof typeof UNIT_SCREENS
  | keyof typeof VIDEO_SCREENS
  | keyof typeof NEWS_SCREENS
  | keyof typeof TODAY_SCREENS
  | keyof typeof SETTINGS_SCREENS;
