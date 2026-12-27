import {
  deadlineLists,
  type FoundDate,
  type Progress,
  type SavedDate,
  type SavedItem,
  type SavedUnit,
  unreadUnits,
} from '../../src/core/deadlines';
import type { SyncOutcome } from '../../src/core/reading';
import { type PointInTime, pointInTime } from '../../src/core/time';
import {
  byUnit,
  type EdCourse,
  joinMoves,
  type Move,
  moodleUnit,
  sortedUnits,
  thisSemester,
} from '../../src/core/units';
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
}>;

function overview({
  made = USUAL,
  units = UNITS,
  outcome = 'done',
  readAt = READ,
  moves = [],
  courses = [],
  ed = ED_READ,
}: Change = {}): Overview {
  const items: SavedItem[] = [];
  const dates: SavedDate[] = [];
  made.forEach(({ unitId, name, module, due, other, kind, ...rest }, n) => {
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
        seenAt: readAt,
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
  };
  const saved = thisSemester(everything, sorted);
  return {
    lists: deadlineLists(saved),
    hidden: false,
    ed,
    lastRead,
    lastTry: { at: outcome === 'done' ? readAt : READ, outcome },
    timeZone,
    unread: unreadUnits(saved),
    units: sortedUnits(all, joinMoves(sorted, all, courses), courses),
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
  fault: () => overview(),
  storeFailed: () => undefined,
} satisfies Record<string, () => Overview | undefined>;

export type ScreenName = keyof typeof SCREENS | keyof typeof UNIT_SCREENS;
