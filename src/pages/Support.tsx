import { useId } from 'react';
import type { Language } from '../core/settings';
import type { Overview } from '../store/moodle';
import { SUPPORT } from '../university/support';
import { useLook } from './look';
import { MoodleLink, Panel } from './parts';

/**
 * Student support (S-10): the student's own pages on Moodle that are no units,
 * then the links that are the same for everybody. Nothing waits for them.
 */
export function Support({
  own,
  isLoading,
  language,
}: {
  /** Undefined before the first read of Moodle. */
  own: Overview['otherPages'];
  isLoading: boolean;
  language: Language;
}) {
  const { t } = useLook();
  const groups = SUPPORT.map(({ title, links }) => ({
    title: title[language],
    links: links.map(({ name, url }) => ({ name: name[language], url })),
  }));
  const mine = own?.map(({ id, name }) => ({
    name: name || t.noName,
    url: `/course/view.php?id=${id}`,
  }));
  return (
    <Panel className="support">
      {mine ? (
        mine.length > 0 && <Links title={t.onYourMoodle} links={mine} />
      ) : (
        <section aria-busy={isLoading}>
          <h2>{t.onYourMoodle}</h2>
          {isLoading ? (
            <div className="bars">
              <i />
              <i />
            </div>
          ) : (
            <p>{t.notReadYet}</p>
          )}
        </section>
      )}
      {groups.map((group) => (
        <Links key={group.title} {...group} />
      ))}
    </Panel>
  );
}

function Links({
  title,
  links,
}: {
  title: string;
  links: readonly Readonly<{ name: string; url: string }>[];
}) {
  const id = useId();
  return (
    <section>
      <h2 id={id}>{title}</h2>
      <ul aria-labelledby={id}>
        {links.map(({ name, url }) => (
          <li key={url}>
            <MoodleLink path={url} className="help">
              {name}
            </MoodleLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
