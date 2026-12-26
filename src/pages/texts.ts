/** Every text of Unidock's own, in English and in 简体中文 (P-07, D-04). */

const en = {
  deadlines: 'Deadlines',
  syncNow: 'Sync now',
  updating: 'Updating…',
  lastUpdated: 'Last updated',
  neverUpdated:
    'Nothing has been read yet. Open Moodle with the link on this page, sign in, then come back and press “Sync now”.',
  openMoodle: 'Open Moodle',
  otherMoodle:
    'Unidock reads this Moodle only. Signing in to Monash’s older one, lms.monash.edu, does not count.',
  monthsRead: 'Months read from Moodle’s calendar',
  noLongerListed: 'No longer in Moodle’s calendar',
  noSubmitted:
    'This list does not know yet what you have handed in, so handed-in work is in it too.',
  signedOut:
    'You are signed out of Moodle. Open it with the link on this page, sign in, then come back and press “Sync now”. What was saved stays here.',
  notAllowed:
    'Moodle did not allow this to be read. What was saved stays here.',
  changed:
    'Moodle’s answer was incomplete or not in the form Unidock knows, so nothing was changed here. Check your deadlines on Moodle.',
  unreachable:
    'Moodle can’t be reached right now. What was saved stays here. Try again later.',
  otherAccount:
    'You are signed in to Moodle with a different account. The data saved here belongs to the other one, so it is hidden and nothing new was saved. It is back when that account is signed in and you press “Sync now”.',
  interrupted:
    'The update stopped before it was finished. Press “Sync now” again.',
  storeFailed:
    'The saved data on this computer cannot be opened. Close and open this page to try again.',
};

/** A text missing in one language does not pass the type check. */
export type Texts = Readonly<Record<keyof typeof en, string>>;

const zh: Texts = {
  deadlines: '截止日期',
  syncNow: '立即同步',
  updating: '正在更新…',
  lastUpdated: '上次更新',
  neverUpdated:
    '还没有读取任何内容。请用本页的链接打开 Moodle 并登录，再回来按“立即同步”。',
  openMoodle: '打开 Moodle',
  otherMoodle:
    'Unidock 只读取这个 Moodle。登录 Monash 旧版的 lms.monash.edu 不算。',
  monthsRead: '已读取的 Moodle 日历月份',
  noLongerListed: 'Moodle 日历中已没有这一项',
  noSubmitted: '这个列表还不知道你交了哪些作业，所以已提交的也在其中。',
  signedOut:
    '你已退出 Moodle。请用本页的链接打开并登录，再回来按“立即同步”。已保存的内容仍在这里。',
  notAllowed: 'Moodle 不允许读取这些内容。已保存的内容仍在这里。',
  changed:
    'Moodle 的回答不完整，或者不是 Unidock 认识的格式，所以这里没有做任何改动。请到 Moodle 上核对截止日期。',
  unreachable: '现在连接不上 Moodle。已保存的内容仍在这里，请稍后再试。',
  otherAccount:
    '你在 Moodle 上登录的是另一个账号。这里保存的数据属于原来的账号，所以已隐藏，也没有保存新内容。重新登录原来的账号并按“立即同步”后，数据会重新显示。',
  interrupted: '更新在完成前中断了。请再按一次“立即同步”。',
  storeFailed: '无法打开这台电脑上已保存的数据。请关闭并重新打开本页再试。',
};

export const texts = { en, 'zh-CN': zh } satisfies Record<string, Texts>;

export type Language = keyof typeof texts;
