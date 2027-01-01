/**
 * Where Monash helps its students (P-24): one list in one order for everybody,
 * what students are likely to need most first. They are links and nothing
 * else: Unidock asks these pages for nothing, and counts no press. Names that
 * Monash gave stay as they are in both languages; the pages are in English.
 * Every address is opened by hand before each release.
 */
type Words = Readonly<Record<'en' | 'zh-CN', string>>;
export type SupportGroup = Readonly<{
  title: Words;
  links: readonly Readonly<{ name: Words; url: string }>[];
}>;

const link = (path: string, en: string, zh = en) => ({
  name: { en, 'zh-CN': zh },
  url: new URL(path, 'https://www.monash.edu/').href,
});

export const SUPPORT: readonly SupportGroup[] = [
  {
    title: { en: 'Assessments', 'zh-CN': '考核' },
    links: [
      link(
        'students/admin/assessments/extensions-special-consideration',
        'Extensions and special consideration',
        '延期和特殊考虑',
      ),
      link(
        'students/admin/assessments/dates-timetables',
        'Assessment dates',
        '考核日期',
      ),
      link(
        'students/admin/dates/principal-dates',
        'Principal dates',
        '学年重要日期',
      ),
      link('students/admin/assessments/exams/rules', 'Exam rules', '考试规则'),
      link(
        'students/study-success/academic-progress/get-support',
        'Academic progress help',
        '学业进展帮助',
      ),
    ],
  },
  {
    title: { en: 'Study help', 'zh-CN': '学习帮助' },
    links: [
      link('library', 'Library', '图书馆'),
      link(
        'library/help/citing-and-referencing',
        'Citing and referencing',
        '引用和参考文献',
      ),
      link('library/libraries/study-spaces', 'Study spaces', '自习空间'),
      link(
        'library/libraries/locations-and-opening-hours/opening-hours',
        'Library opening hours',
        '图书馆开放时间',
      ),
      link(
        'student-academic-success/consultations',
        'Learning advisers',
        '学习顾问',
      ),
      link(
        'student-academic-success/learnhq/study-effectively',
        'Study skills',
        '学习方法',
      ),
    ],
  },
  {
    title: { en: 'Enrolment', 'zh-CN': '选课和注册' },
    links: [
      link('https://my.monash.edu/wes/', 'WES'),
      link(
        'students/admin/timetables/allocate',
        'Allocate+ timetable',
        'Allocate+ 课表',
      ),
      link('https://handbook.monash.edu/', 'Handbook', '课程手册'),
      link(
        'students/admin/enrolments/change/add-or-discontinue-units',
        'Add or drop a unit',
        '加选或退选单元',
      ),
      link(
        'students/support/connect/official-documents/academic-transcripts',
        'Transcripts',
        '成绩单',
      ),
      link('students/support/connect/forms', 'Student forms', '学生表格'),
    ],
  },
  {
    title: { en: 'IT', 'zh-CN': 'IT' },
    links: [
      link('esolutions/contact', 'IT help', 'IT 帮助'),
      link('esolutions/print/students', 'Printing', '打印'),
      link('esolutions/software', 'Software', '软件'),
      link(
        'esolutions/accounts-passwords/multi-factor-authentication',
        'Set up MFA',
        '设置 MFA',
      ),
    ],
  },
  {
    title: { en: 'Health and safety', 'zh-CN': '健康和安全' },
    links: [
      link('students/support/health', 'Health services', '医疗服务'),
      link('students/support/health/counselling', 'Counselling', '心理咨询'),
      link('students/support/disability', 'Disability support', '残障支持'),
      link(
        'about/safety-security/safer-community-unit',
        'Safer Community Unit',
      ),
    ],
  },
  {
    title: { en: 'Money and work', 'zh-CN': '经济和工作' },
    links: [
      link('jobs/student-jobs', 'Student jobs', '学生工作'),
      link('students/careers/contacts', 'Careers', '职业发展'),
      link(
        'study/fees-scholarships/scholarships/find-a-scholarship',
        'Scholarships',
        '奖学金',
      ),
      link(
        'students/support/financial-assistance',
        'Financial assistance',
        '经济援助',
      ),
      link('students/support/accommodation/housing', 'Housing', '住房'),
    ],
  },
  {
    title: { en: 'Campus life', 'zh-CN': '校园生活' },
    links: [
      link('students/campus-life/clubs', 'Clubs and societies', '社团'),
      link(
        'about/our-locations/transport-parking/rhs-navigation/intercampus-shuttle-bus',
        'Shuttle bus',
        '校区班车',
      ),
      link(
        'students/campus-life/sport-and-fitness',
        'Sport and fitness',
        '体育和健身',
      ),
      link('study-abroad/outbound/exchange', 'Study overseas', '海外学习'),
    ],
  },
  {
    title: { en: 'Ask Monash', 'zh-CN': '询问 Monash' },
    links: [
      link('students/support/connect', 'Monash Connect'),
      link('students/support/finder', 'Find any service', '查找各类服务'),
      link(
        'students/support/international',
        'International students',
        '国际学生',
      ),
      link('students/support/complaints', 'Complaints', '投诉'),
    ],
  },
];
