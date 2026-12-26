/** Every text of Unidock's own, in English and in 简体中文 (P-07, D-04). */

const en = {
  nothingRead: 'Unidock is installed. It does not read Moodle yet.',
  storeOpening: 'Opening the saved data…',
  storeReady: 'The place for saved data on this computer is ready.',
  storeFailed:
    'The saved data on this computer cannot be opened. Close and open this page to try again.',
  version: 'Version',
};

/** A text missing in one language does not pass the type check. */
export type Texts = Readonly<Record<keyof typeof en, string>>;

const zh: Texts = {
  nothingRead: 'Unidock 已安装，目前还不会读取 Moodle。',
  storeOpening: '正在打开已保存的数据…',
  storeReady: '这台电脑上存放数据的位置已准备好。',
  storeFailed: '无法打开这台电脑上已保存的数据。请关闭并重新打开本页再试。',
  version: '版本',
};

export const texts = { en, 'zh-CN': zh } satisfies Record<string, Texts>;

export type Language = keyof typeof texts;
