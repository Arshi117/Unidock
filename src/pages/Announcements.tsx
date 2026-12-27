import { type RefObject, useEffect, useId, useRef, useState } from 'react';
import type {
  AnnouncementRow,
  Announcements as Saved,
} from '../core/announcements';
import type { Site } from '../core/units';
import { Cleaned } from './Cleaned';
import { useLook } from './look';
import { MoodleLink, Panel } from './parts';
import { fill } from './texts';

const NAMES: Record<Site, string> = { moodle: 'Moodle', ed: 'Ed' };
/** So many stand there before "Show more", and so many more with each press. */
const SHOWN = 25;

/**
 * The staff announcements (S-05): the list on the left, the opened one on the
 * right. Opening one never marks it read (P-06).
 */
export function Announcements({ saved }: { saved: Saved | undefined }) {
  const { t, write } = useLook();
  const [openId, setOpenId] = useState<string>();
  const [most, setMost] = useState(SHOWN);
  const title = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  /** Where the focus goes after the next change: the text, or a line. */
  const goTo = useRef<'title' | number>(undefined);
  useEffect(() => {
    const to = goTo.current;
    goTo.current = undefined;
    if (to === 'title') title.current?.focus();
    else if (to !== undefined)
      list.current?.children[to]?.querySelector('button')?.focus();
  });

  if (!saved)
    return (
      <Panel className="notices empty">
        <p>{t.notReadYet}</p>
      </Panel>
    );
  const { rows, notRead, elsewhere } = saved;
  const open = rows.find((row) => row.id === openId) ?? rows[0];
  const missing = (notRead.length > 0 || elsewhere.length > 0) && (
    <>
      {notRead.length > 0 && (
        <p className="missing">
          {fill(t.unitsNotRead, { units: notRead.join(t.comma) })}
        </p>
      )}
      {/* Unidock does not open these, so that it changes nothing there. */}
      {elsewhere.length > 0 && (
        <p className="missing">
          {t.onlyOnMoodle}{' '}
          {elsewhere.map(({ unit, name, path }, n) => (
            <span key={path}>
              {n > 0 && t.comma}
              <MoodleLink path={path}>
                {unit} {name ?? t.forums}
              </MoodleLink>
            </span>
          ))}
        </p>
      )}
    </>
  );
  if (!open)
    return (
      <Panel className="notices empty">
        {missing || <p>{t.noAnnouncements}</p>}
      </Panel>
    );

  const show = (row: AnnouncementRow) => {
    // In one column the text stands above the list, out of sight.
    if (matchMedia('(width < 1000px)').matches) {
      if (row === open) title.current?.focus();
      else goTo.current = 'title';
    }
    setOpenId(row.id);
  };
  const showMore = () => {
    // The button may be gone: go on with the first new line.
    goTo.current = most;
    setMost(most + SHOWN);
  };
  const left = rows.length - most;
  return (
    <div className="feed">
      <Panel className="notices">
        {missing}
        <ul ref={list}>
          {rows.slice(0, most).map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className={row.read ? 'notice' : 'notice unread'}
                aria-current={row === open}
                onClick={() => show(row)}
              >
                <span>
                  <b>{row.title || t.noTitle}</b>
                  <small>
                    {!row.read && (
                      <>
                        <em>{t.unread}</em>
                        {t.comma}
                      </>
                    )}
                    {NAMES[row.site]}
                    {t.comma}
                    {write.dayAndTime(row.postedAt)}
                  </small>
                </span>
                <span className="unit">{row.unit}</span>
              </button>
            </li>
          ))}
        </ul>
        {left > 0 && (
          <button type="button" className="button more" onClick={showMore}>
            {fill(t.showMore, { n: Math.min(left, SHOWN) })}
          </button>
        )}
      </Panel>
      <Reader key={open.id} row={open} title={title} />
    </div>
  );
}

function Reader({
  row,
  title,
}: {
  row: AnnouncementRow;
  title: RefObject<HTMLHeadingElement | null>;
}) {
  const { t, write } = useLook();
  const id = useId();
  const site = NAMES[row.site];
  return (
    <Panel className="reader">
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a long text is scrolled by keyboard */}
      <section className="scroll" aria-labelledby={id} tabIndex={0}>
        <p className="from">
          {site}
          {t.comma}
          {row.unit} {row.unitName}
        </p>
        <h2 id={id} ref={title} tabIndex={-1}>
          {row.title || t.noTitle}
        </h2>
        <p className="posted">
          {fill(t.posted, {
            time: write.full(row.postedAt),
            state: row.read ? t.read : t.unread,
          })}
          {row.gone && (
            <>
              <br />
              {fill(t.noLongerOn, { site })}
            </>
          )}
        </p>
        <Cleaned html={row.html} link={row.link} site={site} />
        <div className="actions">
          <MoodleLink path={row.link} className="button">
            {fill(t.openOn, { site })}
          </MoodleLink>
        </div>
      </section>
    </Panel>
  );
}
