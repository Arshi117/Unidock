import { useId, useState } from 'react';
import type { Command } from '../core/commands';
import {
  type Settings as Chosen,
  LANGUAGES,
  type Language,
  SAME_AS_MOODLE,
  type SettingChange,
} from '../core/settings';
import { atClockTime, clocksDiffer, clockTime } from '../core/time';
import { useLook } from './look';
import { Panel } from './parts';
import { fill, LANGUAGE_NAMES } from './texts';

type Props = {
  settings: Chosen;
  send: (command: Command) => Promise<void>;
};
type Change = (to: SettingChange) => void;

/** Settings (S-09), as one sheet. Only the parts that work are in it. */
export function Settings({ settings, send }: Props) {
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
        <TimeZone zone={settings.zone} change={change} />
        <Appearance language={settings.language} change={change} />
        <Pictures />
      </Panel>
    </>
  );
}

/** Who is asked for the pictures of videos, before any press (P-37). */
function Pictures() {
  const { t } = useLook();
  return (
    <div className="part">
      <h2>{t.videoPictures}</h2>
      <p>{t.videoPicturesFrom}</p>
    </div>
  );
}

/** Where Monash's students mostly are. The computer's own joins them. */
const PLACES = [
  'Australia/Melbourne',
  'Asia/Kuala_Lumpur',
  'Asia/Jakarta',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Kolkata',
  'Australia/Perth',
  'Europe/London',
];

/** The zone of Moodle, or of a place (P-16, A-18). */
function TimeZone({ zone, change }: { zone: string; change: Change }) {
  const { t, now, zones, nameZone } = useLook();
  const name = useId();
  const { moodle, computer } = zones;
  const isPlace = zone !== SAME_AS_MOODLE;
  const differs = (a: string, b: string) => clocksDiffer(a, b, now);
  // Browsers still use old names, such as Asia/Calcutta beside Asia/Kolkata.
  const isSame = (a: string, b: string) =>
    nameZone(a) === nameZone(b) && !differs(a, b);
  const places = [...PLACES, computer, ...(isPlace ? [zone] : [])].filter(
    (one, n, all) => all.findIndex((other) => isSame(other, one)) === n,
  );
  const choose = (value: string) => change({ name: 'zone', value });
  const firstPlace = () =>
    moodle && !differs(computer, moodle)
      ? (places.find((place) => differs(place, moodle)) ?? computer)
      : computer;

  return (
    <div className="part">
      <h2 id={name}>{t.timeZone}</h2>
      <div>
        <div role="radiogroup" aria-labelledby={name}>
          <label className="option">
            <input
              type="radio"
              name={name}
              checked={!isPlace}
              onChange={() => choose(SAME_AS_MOODLE)}
            />
            <span>
              <b>{t.sameAsMoodle}</b>
              <em>{t.recommended}</em>
              <small>
                {moodle
                  ? fill(t.zoneOfMoodle, { zone: nameZone(moodle) })
                  : fill(t.zoneNotRead, { zone: nameZone(computer) })}
              </small>
            </span>
          </label>
          <label className="option">
            <input
              type="radio"
              name={name}
              checked={isPlace}
              onChange={() => choose(firstPlace())}
            />
            <span>
              <b>{t.choosePlace}</b>
              <small>
                {fill(t.zoneOfComputer, { zone: nameZone(computer) })}
              </small>
            </span>
          </label>
        </div>
        {isPlace && (
          <select
            aria-label={t.place}
            value={places.find((place) => isSame(place, zone))}
            onChange={(event) => choose(event.target.value)}
          >
            {places.map((place) => (
              <option key={place} value={place}>
                {nameZone(place)}
              </option>
            ))}
          </select>
        )}
        <p>
          {t.onlyShown}
          <Example />
        </p>
      </div>
    </div>
  );
}

/** What a deadline of today looks like on the other clock, if there is one. */
function Example() {
  const { t, now, write, others, zones, nameZone } = useLook();
  const { moodle, shown, computer } = zones;
  if (!moodle || others.length === 0) return null;
  const isAsMoodle = !clocksDiffer(shown, moodle, now);
  const other = isAsMoodle ? computer : shown;
  const lateToday = { ...clockTime(now, moodle), hour: 23, minute: 55 };
  const at = atClockTime(lateToday, moodle);
  if (at === undefined) return null;
  /** A number for its date on the clock there, to compare. */
  const date = (zone: string) => {
    const { year, month, day } = clockTime(at, zone);
    return Date.UTC(year, month - 1, day);
  };
  const days = date(other) - date(moodle);
  const text =
    days > 0
      ? t.zoneExampleNextDay
      : days < 0
        ? t.zoneExampleDayBefore
        : t.zoneExample;
  const clock = isAsMoodle ? others[0]?.clock : write.clock;
  return fill(text, {
    moodle: nameZone(moodle),
    time: clock?.(at) ?? '',
    other: nameZone(other),
  });
}

function Appearance({
  language,
  change,
}: {
  language: Language;
  change: Change;
}) {
  const { t } = useLook();
  const name = useId();
  return (
    <div className="part">
      <h2>{t.appearance}</h2>
      <div className="setting">
        <span id={name}>{t.language}</span>
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms */}
        <div role="group" className="choice" aria-labelledby={name}>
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
  );
}
