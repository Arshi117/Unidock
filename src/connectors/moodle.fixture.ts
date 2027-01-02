import type { Month } from '../core/time';
import type { Answer, MoodleRequest } from './gate';

/**
 * A made-up Moodle for tests: invented units, names and numbers, in the shape
 * of Moodle's public source (branch MOODLE_405_STABLE). No real answer was
 * copied.
 */

export const seconds = (iso: string) => Date.parse(iso) / 1000;

export const COURSES = {
  boats: {
    id: 101,
    fullname: 'ABC1234 Boats &amp; Tides - S2 2026',
    shortname: 'ABC1234_S2_2026',
  },
  knots: { id: 102, fullname: 'Knots', shortname: 'XYZ2001-XYZ5001_S2_2026' },
  lounge: { id: 103, fullname: 'Sailors’ lounge', shortname: 'lounge' },
};

export type MadeUpEvent = Record<string, unknown>;

export const essay: MadeUpEvent = {
  id: 1,
  name: 'Essay is due',
  activityname: 'Essay',
  modulename: 'assign',
  // Set by a teacher.
  userid: 900,
  url: 'https://learning.monash.edu/mod/assign/view.php?id=1011',
  eventtype: 'due',
  timestart: seconds('2026-11-06T12:55:00Z'),
  timeduration: 0,
  course: COURSES.boats,
};

export const quiz: MadeUpEvent = {
  ...essay,
  id: 2,
  name: 'Quiz 1 closes',
  activityname: 'Quiz 1',
  modulename: 'quiz',
  url: 'https://learning.monash.edu/mod/quiz/view.php?id=1021',
  eventtype: 'close',
  timestart: seconds('2026-11-20T01:00:00Z'),
  course: COURSES.knots,
};

export const outage: MadeUpEvent = {
  id: 3,
  name: 'Moodle is down for repairs',
  eventtype: 'site',
  timestart: seconds('2026-11-10T00:00:00Z'),
  timeduration: 3600,
};

/** An activity as it stands in the contents of a unit and in its list. */
export type MadeUpActivity = {
  unitId: number;
  cmid: number;
  module: string;
  name: string;
  /** What the list writes under "Due date" or "Quiz closes". */
  written?: string;
  /** What the list writes under "Submission" or "Grade". */
  state?: string;
  /** What the grade page writes under "Grade"; "-" when missing. */
  mark?: string;
  /** What it writes under "Range" and "Feedback". */
  range?: string;
  feedback?: string;
  /** What the page of an assignment writes beside "Graded on". */
  gradedOn?: string;
  /** The number of the teacher's group it stands in there. */
  gradeGroup?: number;
  /** It stands there without a way to a page of its own. */
  noLink?: true;
  /** Its line there is empty, because it is hidden. */
  noCells?: true;
  /** Moodle's completion state; missing when Moodle keeps no track. */
  completion?: 0 | 1 | 2 | 3;
  /** Named to the student, but not open yet: in no list. */
  closed?: boolean;
  /** Hidden from the student on Moodle too. */
  hidden?: boolean;
  section?: number;
  /** What the page of its week shows of it, and how it says it is completed. */
  inWeek?: string;
  /** It stands there with nothing in it, as Monash's support texts can. */
  isBlank?: boolean;
  way?: 'manual' | 'viewing' | 'strange';
  /** Named in the unit, but missing on the page of its week. */
  notInWeek?: boolean;
  /** The text of a text page. */
  text?: string;
  /** The files of a folder, with their path in it. */
  files?: string[];
  /** The folder lies open on the page of its week. */
  isOpenThere?: boolean;
  /** Where a tool leads. */
  leadsTo?: string;
};

/** The same two, with the dates as Moodle writes them in Melbourne's time. */
export const essayWork: MadeUpActivity = {
  unitId: 101,
  cmid: 1011,
  module: 'assign',
  name: 'Essay',
  written: 'Friday, 6 November 2026, 11:55 PM',
  state: 'No submission',
  completion: 0,
};
export const quizWork: MadeUpActivity = {
  unitId: 102,
  cmid: 1021,
  module: 'quiz',
  name: 'Quiz 1',
  written: 'Friday, 20 November 2026, 12:00 PM',
  state: '',
};

export type MadeUpPost = {
  id: number;
  title?: string;
  message?: string;
  /** Seconds. */
  created: number;
  modified?: number;
  unread?: boolean;
  files?: string[];
  replies?: number;
};
export type MadeUpForum = {
  unitId: number;
  /** Moodle's two numbers of it: of the forum, and of its place in the unit. */
  id: number;
  cmid: number;
  name?: string;
  section?: number;
  kind?: string;
  /** False when the student may end the subscription. */
  forced?: boolean;
  /** False when Moodle does not keep what is read in it. */
  tracked?: boolean;
  completion?: 0 | 1;
  /** Named in the unit, but not listed on the page of the forums. */
  unlisted?: boolean;
  posts?: MadeUpPost[];
};
const asActivity = (forum: MadeUpForum): MadeUpActivity => ({
  unitId: forum.unitId,
  cmid: forum.cmid,
  module: 'forum',
  name: forum.name ?? 'Announcements',
  section: forum.section ?? 0,
  ...(forum.completion === undefined ? {} : { completion: forum.completion }),
});

/** The page that lists the forums of a unit. */
export function forumsPage(forums: MadeUpForum[], userId = 7): string {
  const cells = (one: MadeUpForum) => [
    `<a href="view.php?f=${one.id}">${one.name ?? 'Announcements'}</a>`,
    '<table class="generaltable"><tr><td>A description</td></tr></table>',
    `<a href="view.php?f=${one.id}">${one.posts?.length ?? 0}</a>`,
    one.tracked === false
      ? '-'
      : `<span class="unread"><a href="view.php?f=${one.id}#unread">${one.posts?.filter((post) => post.unread).length ?? 0}</a><a title="Mark all read" href="markposts.php?f=${one.id}&amp;mark=read&amp;sesskey=x"><i></i></a></span>`,
    '<form method="post" action="settracking.php"><button>Yes</button></form>',
    one.forced === false
      ? '<form method="post" action="subscribe.php"><button>Yes</button></form>'
      : 'Yes',
  ];
  const titles = [
    'Forum',
    'Description',
    'Discussions',
    'Unread posts',
    'Track',
    'Subscribed',
  ];
  const table = (head: string[], rows: string[][]) =>
    rows.length === 0
      ? ''
      : `<table class="generaltable"><thead><tr>${head.map((title) => `<th>${title}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const isGeneral = (one: MadeUpForum) =>
    (one.kind ?? 'news') === 'news' || (one.section ?? 0) === 0;
  const listed = forums.filter((one) => !one.unlisted);
  return page(
    userId,
    table(titles, listed.filter(isGeneral).map(cells)) +
      table(
        ['Week', ...titles],
        listed
          .filter((one) => !isGeneral(one))
          .map((one) => ['Week 1', ...cells(one)]),
      ),
  ).replace(
    '<body>',
    '<body id="page-mod-forum-index" class="path-mod-forum">',
  );
}

const POSTS_ON_A_PAGE = 100;

/** One page of the list in a forum. */
export function forumPage(
  { id, kind = 'news', posts = [] }: MadeUpForum,
  { pageNumber = 0, userId = 7 } = {},
): string {
  const time = (name: string, at: number) =>
    `<time id="time-${name}-1" data-timestamp="${at}">1 Nov</time>`;
  const rows = posts
    .slice(pageNumber * POSTS_ON_A_PAGE, (pageNumber + 1) * POSTS_ON_A_PAGE)
    .map(
      (post) =>
        `<tr class="discussion subscribed${post.unread ? ' hasunread' : ''}" data-region="discussion-list-item" data-discussionid="${post.id}" data-forumid=""><td></td><th scope="row"><a href="https://learning.monash.edu/mod/forum/discuss.php?d=${post.id}" title="${post.title ?? `Note ${post.id}`}">Short…</a></th><td>Teacher Nobody</td><td>${time('created', post.created)}${time('modified', post.modified ?? post.created)}</td></tr>`,
    );
  const pages = Math.ceil(posts.length / POSTS_ON_A_PAGE);
  const paging =
    pages > 1
      ? `<nav class="pagination"><ul>${Array.from({ length: pages }, (_, n) => `<li><a href="https://learning.monash.edu/mod/forum/view.php?f=${id}&amp;p=${n}">${n + 1}</a></li>`).join('')}</ul></nav>`
      : '';
  return page(
    userId,
    posts.length === 0
      ? '<div class="forumnodiscuss alert">(No announcements have been posted yet.)</div>'
      : `${paging}<table class="table discussion-list"><tbody>${rows.join('')}</tbody></table>`,
  ).replace('<body>', `<body class="path-mod-forum forumtype-${kind}">`);
}

/** What the call for the text of a discussion answers. */
export const postsAnswer = (post: MadeUpPost, tracked = true) => ({
  posts: [
    ...Array.from({ length: post.replies ?? 0 }, (_, n) => ({
      id: post.id * 100 + n + 1,
      hasparent: true,
      message: 'Words of a student',
    })),
    {
      id: post.id * 100,
      discussionid: post.id,
      hasparent: false,
      subject: post.title ?? `Note ${post.id}`,
      message: post.message ?? '<p>Made up.</p>',
      author: { id: 900, fullname: 'Teacher Nobody' },
      timecreated: post.created,
      timemodified: post.modified ?? post.created,
      unread: tracked ? (post.unread ?? false) : null,
      isdeleted: false,
      attachments: (post.files ?? []).map((filename) => ({ filename })),
    },
  ],
});

/** A section of a unit, where it is not the usual "Week 1". */
export type MadeUpSection = {
  unitId: number;
  number: number;
  title?: string;
  current?: boolean;
  /** It has a text of its own. */
  summary?: string;
  /** The section on whose page it stands. */
  page?: number;
};

/**
 * The answer is JSON inside JSON, as Moodle sends it. A unit has a section for
 * each number that its activities name, and those that are given.
 */
export const contents = (
  activities: MadeUpActivity[],
  sections: MadeUpSection[] = [],
) =>
  JSON.stringify({
    course: { id: 1 },
    section: [
      ...new Set([
        ...activities.map(({ section = 1 }) => section),
        ...sections.map(({ number }) => number),
      ]),
    ].map((number) => {
      const made = sections.find((one) => one.number === number);
      return {
        id: String(9000 + number),
        section: number,
        number,
        title: made?.title ?? (number === 0 ? 'General' : `Week ${number}`),
        hassummary: made?.summary !== undefined,
        cmlist: activities
          .filter(({ section = 1 }) => section === number)
          .map(({ cmid }) => String(cmid)),
        visible: true,
        sectionurl: `https://learning.monash.edu/course/view.php?id=1${made?.page || number ? `&section=${made?.page ?? number}` : ''}#section-${number}`,
        current: made?.current ?? false,
      };
    }),
    cm: activities.map(({ cmid, name, module, completion, ...rest }) => ({
      id: String(cmid),
      name,
      module,
      uservisible: !rest.closed && !rest.hidden,
      hascmrestrictions: rest.closed ?? false,
      istrackeduser: true,
      sectionnumber: rest.section ?? 1,
      ...(completion === undefined
        ? {}
        : { completionstate: completion, isoverallcomplete: completion > 0 }),
    })),
  });

const folderTree = ({ cmid, files = [] }: MadeUpActivity) => {
  const links = files.map(
    (path) =>
      `<li><span class="fp-filename-icon"><a href="https://learning.monash.edu/pluginfile.php/${cmid}/mod_folder/content/0/${path.split('/').map(encodeURIComponent).join('/')}?forcedownload=1"><span class="fp-icon"><img src="https://learning.monash.edu/theme/image.php/f/pdf" alt=""></span><span class="fp-filename">${path}</span></a></span></li>`,
  );
  return `<div class="box generalbox foldertree"><div id="folder_tree0" class="filemanager"><ul><li><div class="fp-filename-icon"><a href="#"><span class="fp-filename">Top</span></a></div><ul>${links.join('')}</ul></li></ul></div></div>`;
};

const COMPLETION = {
  manual: (cmid: number) =>
    `<button class="btn" data-action="toggle-manual-completion" data-toggletype="manual:mark-done" data-cmid="${cmid}">Mark as done</button>`,
  viewing: () =>
    '<div data-region="completionrequirements"><button>To do</button><div class="completion-dialog"><strong>You must</strong><div role="list"><div role="listitem"><div><i></i><span class="sr-only">To do</span></div><span>View</span></div></div></div></div>',
  strange: () => '<div class="completion-dialog"><p>Something new</p></div>',
};

/** The page of one week: a section, and those that stand on its page. */
export function weekPage(
  week: number,
  activities: MadeUpActivity[],
  sections: MadeUpSection[] = [],
  userId = 7,
): string {
  const pageOf = (number: number) =>
    sections.find((one) => one.number === number)?.page ?? number;
  const numbers = [
    ...new Set([
      week,
      ...activities.map(({ section = 1 }) => section),
      ...sections.map(({ number }) => number),
    ]),
  ].filter((number) => pageOf(number) === week);
  const item = (one: MadeUpActivity) => {
    const place = one.isOpenThere ? folderTree(one) : one.inWeek;
    if (one.isBlank)
      return `<li class="activity activity-wrapper ${one.module} modtype_${one.module} hasinfo" id="module-${one.cmid}" data-for="cmitem" data-id="${one.cmid}"><div class="activity-item focus-control activityinline" data-activityname="${one.name}" data-region="activity-card"><div class="bulkselect d-none" data-for="cmBulkSelect"><input type="checkbox"><label class="sr-only">Select activity ${one.name}</label></div><div class="activity-grid noname-grid">\n</div></div></li>`;
    return `<li class="activity activity-wrapper ${one.module} modtype_${one.module} hasinfo" id="module-${one.cmid}" data-for="cmitem" data-id="${one.cmid}"><div class="activity-item" data-activityname="${one.name}"><div class="activity-grid"><div class="activityname">${one.name}</div>${one.way ? `<div data-region="activity-information"><div data-region="completion-info">${COMPLETION[one.way](one.cmid)}</div></div>` : ''}${place === undefined ? '' : `<div class="activity-altcontent text-break"><div class="no-overflow">${place}</div></div>`}</div></div></li>`;
  };
  const section = (number: number) => {
    const summary = sections.find((one) => one.number === number)?.summary;
    const inside = activities.filter(
      (one) => (one.section ?? 1) === number && !one.hidden && !one.notInWeek,
    );
    return `<li id="section-${number}" class="section course-section main" data-for="section" data-id="${9000 + number}" data-number="${number}"><h3>Week</h3>${summary ? `<div class="summarytext">${summary}</div>` : ''}<ul data-for="cmlist">${inside.map(item).join('')}</ul></li>`;
  };
  return page(
    userId,
    `<section id="region-main"><ul>${numbers.map(section).join('')}</ul></section>`,
  ).replace('<body>', '<body class="format-mst path-course path-course-view">');
}

/** The page of a text page or a folder. */
export const itemPage = (one: MadeUpActivity, userId = 7): string =>
  page(
    userId,
    `<section id="region-main"><div role="main">${one.module === 'folder' ? folderTree(one) : `<div class="box py-3 generalbox center clearfix"><div class="no-overflow">${one.text ?? ''}</div></div><div class="modified">Last modified: long ago</div>`}</div></section>`,
  ).replace(
    '<body>',
    `<body class="path-mod path-mod-${one.module} cmid-${one.cmid}">`,
  );

/** The page of an assignment, as Moodle 4.5 builds it. */
export const assignmentPage = (one: MadeUpActivity, userId = 7): string => {
  const row = (title: string, cell: string) =>
    `<tr><th class="cell c0" scope="row">${title}</th><td class="cell c1 lastcol">${cell}</td></tr>`;
  const feedback = [
    row('Grade', one.mark ?? '-'),
    ...(one.gradedOn === undefined ? [] : [row('Graded on', one.gradedOn)]),
    row('Graded by', '<a href="#"><span>TN</span></a>Teacher Nobody'),
    row('Feedback comments', one.feedback ?? ''),
  ];
  return page(
    userId,
    `<div role="main"><div class="submissionstatustable"><h3>Submission status</h3><table class="generaltable"><tbody>${row('Submission status', 'Submitted for grading')}</tbody></table></div>${one.mark === undefined ? '' : `<div class="feedback"><h3>Feedback</h3><div class="box py-3 boxaligncenter feedbacktable"><table class="generaltable"><tbody>${feedback.join('')}</tbody></table></div></div>`}</div>`,
  ).replace(
    '<body>',
    `<body id="page-mod-assign-view" class="path-mod path-mod-assign cmid-${one.cmid}">`,
  );
};

const TITLES = {
  assign: ['Section', 'Assignments', 'Due date', 'Submission', 'Grade'],
  quiz: ['Section', 'Name', 'Quiz closes', 'Grade'],
};

/** A unit's list page, with a rule between two sections as Moodle has it. */
export function listPage(
  kind: 'assign' | 'quiz',
  activities: MadeUpActivity[],
  { titles = TITLES[kind], userId = 7 } = {},
): string {
  const head = titles.map((title) => `<th scope="col">${title}</th>`).join('');
  const link = (one: MadeUpActivity) =>
    kind === 'assign'
      ? `<a href="https://learning.monash.edu/mod/assign/view.php?id=${one.cmid}">${one.name}</a>`
      : `<a href="view.php?id=${one.cmid}">${one.name}</a>`;
  const rows = activities.map((one) => {
    const cells = ['Week 1', link(one), one.written ?? '', one.state ?? ''];
    while (cells.length < titles.length) cells.push('');
    cells.length = titles.length;
    return `<tr>${cells.map((cell) => `<td class="cell">${cell}</td>`).join('')}</tr>`;
  });
  const rule = `<tr><td colspan="${titles.length}"><div class="tabledivider"></div></td></tr>`;
  const table =
    activities.length === 0
      ? '<div class="alert">There are none in this unit</div>'
      : `<table class="generaltable"><thead><tr>${head}</tr></thead><tbody>${rows.join(rule)}</tbody></table>`;
  return page(userId, `<div role="main">${table}</div>`);
}

const GRADE_TITLES = {
  itemname: 'Grade item',
  grade: 'Grade',
  range: 'Range',
  feedback: 'Feedback',
};
/** A group that the teacher made on the grade page. */
export type MadeUpGradeGroup = {
  id: number;
  name: string;
  /** The group it stands in. */
  inside?: number;
  /** Some have no line with their total. */
  total?: false;
};
type GradePageLook = {
  titles?: Record<string, string>;
  userId?: number;
  groups?: MadeUpGradeGroup[];
};

/** Moodle's number of a line; an activity has one on its own page too. */
export const gradeIdOf = (cmid: number) => 50_000 + cmid;
/** Moodle's number of the outermost group, which is the unit itself. */
const WHOLE_UNIT = 1;

/**
 * The student's grade page of a unit, as Moodle 4.5 builds it: the unit as the
 * outermost group, in it the lines without a group, then the groups, each with
 * its total. The signs in `headers` say which group a line stands in.
 */
export function gradesPage(
  activities: MadeUpActivity[],
  { titles = GRADE_TITLES, userId = 7, groups = [] }: GradePageLook = {},
): string {
  const columns = Object.keys(titles);
  const head = Object.entries(titles)
    .map(
      ([column, title], i) =>
        `<th class="header column-${column}" id="${column}${userId}"${i === 0 ? ' colspan="2"' : ''} scope="col">${title}</th>`,
    )
    .join('');
  const line = (
    id: number,
    group: number,
    level: number,
    name: string,
    cells: Record<string, string>,
    kind: 'item' | 'categoryitem' | 'courseitem' = 'item',
  ) => {
    const look = `level${level} ${kind === 'item' ? 'item b1b' : 'd1 baggb'}`;
    const data = columns
      .filter((column) => column !== 'itemname')
      .map(
        (column) =>
          `<td class="${look} itemcenter column-${column}" headers="cat_${group}_${userId} row_${id}_${userId} ${column}${userId}">${cells[column] ?? ''}</td>`,
      );
    return `<tr class="cat_${group}"><th class="${look} column-itemname" id="row_${id}_${userId}" scope="row"><div class="${kind} d-flex"><div class="me-1"><i class="icon"></i></div><div><span class="d-block text-uppercase small" title="Made up">Made up</span><div class="rowtitle">${name}</div></div></div></th>${data.join('')}</tr>`;
  };
  const inGroup = (
    { id, name, total }: MadeUpGradeGroup,
    level: number,
  ): string[] => [
    `<tr class="cat_${id}"><th class="level${level} d${level} b2t category column-itemname" id="cat_${id}_${userId}" colspan="5" scope="row"><div class="d-flex category-content"><a role="button" href="#"><span title="Collapse"><i class="icon" title="Collapse"></i></span></a><span>${name}</span></div></th></tr>`,
    `<tr class="cat_${id} spacer"><td class="level${level} d${level}" rowspan="3"></td></tr>`,
    ...activities
      .filter(({ gradeGroup = WHOLE_UNIT }) => gradeGroup === id)
      .map((one) =>
        one.noCells
          ? `<tr class="cat_${id}"></tr>`
          : line(
              gradeIdOf(one.cmid),
              id,
              level + 1,
              one.noLink
                ? `<span class="gradeitemheader">${one.name}</span>`
                : `<a class="gradeitemheader" href="https://learning.monash.edu/mod/${one.module}/view.php?id=${one.cmid}">${one.name}</a>`,
              {
                grade: one.mark ?? '-',
                range: one.range ?? '0&ndash;100',
                feedback: one.feedback ?? '&nbsp;',
              },
            ),
      ),
    ...groups
      .filter(({ inside = WHOLE_UNIT }) => inside === id)
      .flatMap((group) => inGroup(group, level + 1)),
    ...(total === false
      ? []
      : [
          line(
            40_000 + id,
            id,
            level,
            id === WHOLE_UNIT ? 'Course total' : `${name} total`,
            { grade: '64.00', range: '0&ndash;100' },
            id === WHOLE_UNIT ? 'courseitem' : 'categoryitem',
          ),
        ]),
  ];
  const rows = inGroup({ id: WHOLE_UNIT, name: 'Made-up unit' }, 1);
  return page(
    userId,
    `<div class="user-report-container"><table class="generaltable boxaligncenter user-grade"><thead><tr>${head}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`,
  );
}

/** What Moodle answers for a unit that has no grade page. */
export const noGradePage = (userId = 7): Answer => ({
  kind: 'text',
  status: 404,
  text: page(userId, '<div class="errorbox">Made-up words</div>'),
});

const text = (value: unknown): Answer => ({
  kind: 'text',
  status: 200,
  text: typeof value === 'string' ? value : JSON.stringify(value),
});

export const callAnswer = (data: unknown) => text([{ error: false, data }]);
export const callFailure = (errorcode: string) =>
  text([{ error: true, exception: { message: 'Made up', errorcode } }]);

const page = (userId: number, body = '', sesskey = 'madeUpKey1') =>
  `<html><head><script>
//<![CDATA[
var M = {}; M.yui = {};
M.cfg = {"wwwroot":"https:\\/\\/moodle.example","sesskey":"${sesskey}","usertimezone":"Australia\\/Melbourne","userId":${userId}};var yui1ConfigFn = function(me) {};
//]]>
</script></head><body>${body}</body></html>`;

export const startPage = (userId: number, sesskey?: string) =>
  text(page(userId, '', sesskey));

/** A month with all its events on its first day, unless `days` says otherwise. */
export const monthView = (
  { year, month }: Month,
  events: MadeUpEvent[],
  days: MadeUpEvent[][] = [events],
) => ({
  date: { year, mon: month, mday: 1 },
  initialeventsloaded: true,
  weeks: [0, 1, 2, 3, 4].map((week) => ({
    days:
      week === 0 ? days.map((inDay) => ({ events: inDay })) : [{ events: [] }],
  })),
});

export type MadeUpMoodle = {
  /** Missing: signed out. */
  userId?: number;
  courses: unknown[];
  events: MadeUpEvent[];
  activities?: MadeUpActivity[];
  forums?: MadeUpForum[];
  sections?: MadeUpSection[];
  gradeGroups?: MadeUpGradeGroup[];
  /** An answer to give instead, for the requests it picks. */
  instead?: (request: MoodleRequest) => Answer | undefined;
};

/** A gate to the made-up Moodle that writes down every request. */
/**
 * The page that leads on to a tool, with a name and a key for that site. A
 * browser sends it on at once.
 */
export const toolPage = (to: string, id = 'ltiLaunchForm') =>
  `<form action="${to}" name="${id}" id="${id}" method="post" encType="application/x-www-form-urlencoded">
<input type="hidden" name="lis_person_name_full" value="Made Up"/>
<input type="hidden" name="oauth_signature" value="made-up"/>
</form><script>document.${id}.submit();</script>`;

export function madeUpGate(moodle: MadeUpMoodle) {
  const requests: MoodleRequest[] = [];
  const forums = moodle.forums ?? [];
  const activities = [
    ...(moodle.activities ?? [essayWork, quizWork]),
    ...forums.map(asActivity),
  ];
  const answer = (request: MoodleRequest): Answer => {
    const instead = moodle.instead?.(request);
    if (instead) return instead;
    if ('page' in request)
      return moodle.userId ? startPage(moodle.userId) : { kind: 'redirect' };
    if ('list' in request) {
      if (!moodle.userId) return { kind: 'redirect' };
      if (request.list === 'forum')
        return text(
          forumsPage(
            forums.filter((one) => one.unitId === request.unitId),
            moodle.userId,
          ),
        );
      if (request.list === 'grades')
        return text(
          gradesPage(
            activities.filter(
              (one) =>
                one.unitId === request.unitId &&
                one.module !== 'forum' &&
                !one.closed &&
                !one.hidden,
            ),
            { userId: moodle.userId, groups: moodle.gradeGroups ?? [] },
          ),
        );
      const inList = activities.filter(
        (one) =>
          one.unitId === request.unitId &&
          one.module === request.list &&
          !one.closed &&
          !one.hidden,
      );
      return text(listPage(request.list, inList, { userId: moodle.userId }));
    }
    if ('weekOf' in request) {
      if (!moodle.userId) return { kind: 'redirect' };
      const isIn = (one: { unitId: number }) => one.unitId === request.weekOf;
      return text(
        weekPage(
          request.week,
          activities.filter(isIn),
          moodle.sections?.filter(isIn),
          moodle.userId,
        ),
      );
    }
    if ('text' in request) {
      const one = activities.find(({ cmid }) => cmid === request.cmid);
      return moodle.userId && one && !one.closed && !one.hidden
        ? text(itemPage(one, moodle.userId))
        : { kind: 'redirect' };
    }
    if ('tool' in request) {
      const one = activities.find(({ cmid }) => cmid === request.tool);
      return moodle.userId && one?.leadsTo && !one.closed
        ? text(toolPage(one.leadsTo))
        : { kind: 'redirect' };
    }
    if ('assignment' in request) {
      const one = activities.find(({ cmid }) => cmid === request.assignment);
      return moodle.userId && one && !one.closed && !one.hidden
        ? text(assignmentPage(one, moodle.userId))
        : { kind: 'redirect' };
    }
    if ('forumId' in request) {
      const forum = forums.find((one) => one.id === request.forumId);
      return moodle.userId && forum
        ? text(
            forumPage(forum, {
              pageNumber: request.pageNumber,
              userId: moodle.userId,
            }),
          )
        : { kind: 'redirect' };
    }
    if (!moodle.userId) return callFailure('servicerequireslogin');
    if (request.call === 'mod_forum_get_discussion_posts') {
      for (const { posts, tracked } of forums)
        for (const post of posts ?? [])
          if (post.id === request.args.discussionid)
            return callAnswer(postsAnswer(post, tracked));
      return callFailure('nopermissions');
    }
    if (request.call === 'core_courseformat_get_state')
      return callAnswer(
        contents(
          activities.filter((one) => one.unitId === request.args.courseid),
          moodle.sections?.filter(
            (one) => one.unitId === request.args.courseid,
          ),
        ),
      );
    if (request.call !== 'core_calendar_get_calendar_monthly_view')
      return callAnswer({ courses: moodle.courses, nextoffset: 0 });
    const asked = {
      year: Number(request.args.year),
      month: Number(request.args.month),
    };
    const inMonth = moodle.events.filter((event) => {
      const at = new Date(Number(event.timestart) * 1000);
      return (
        at.getUTCFullYear() === asked.year &&
        at.getUTCMonth() + 1 === asked.month
      );
    });
    return callAnswer(monthView(asked, inMonth));
  };
  const gate = async (request: MoodleRequest) => {
    requests.push(request);
    return answer(request);
  };
  return { gate, requests };
}
