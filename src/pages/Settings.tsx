import { useState } from 'react';
import type { Command } from '../core/commands';
import { LANGUAGES, type Language, type SettingChange } from '../core/settings';
import { useLook } from './look';
import { Panel } from './parts';
import { LANGUAGE_NAMES } from './texts';

type Props = {
  language: Language;
  send: (command: Command) => Promise<void>;
};

/** Settings (S-09), as one sheet. Only the parts that work are in it. */
export function Settings({ language, send }: Props) {
  const { t } = useLook();
  const [failed, setFailed] = useState(false);

  const change = async (to: SettingChange) => {
    setFailed(false);
    try {
      await send({ type: 'changeSetting', ...to });
    } catch {
      setFailed(true);
    }
  };

  return (
    <>
      <div role="status">
        {failed && <p className="banner">{t.settingFailed}</p>}
      </div>
      <Panel className="settings">
        <div className="part">
          <h2>{t.appearance}</h2>
          <div className="setting">
            <span id="language">{t.language}</span>
            {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms */}
            <div role="group" className="choice" aria-labelledby="language">
              {LANGUAGES.map((one) => (
                <button
                  key={one}
                  type="button"
                  lang={one}
                  aria-pressed={one === language}
                  onClick={() => change({ name: 'language', value: one })}
                >
                  {LANGUAGE_NAMES[one]}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Panel>
    </>
  );
}
