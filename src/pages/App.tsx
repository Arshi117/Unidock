import { useEffect, useState } from 'react';
import { type Language, texts } from './texts';

type StoreState = 'storeOpening' | 'storeReady' | 'storeFailed';

type Props = {
  language: Language;
  version: string;
  openStore: () => Promise<{ close: () => void }>;
};

/** The first page: it says what is there and what is not read yet. */
export function App({ language, version, openStore }: Props) {
  const [store, setStore] = useState<StoreState>('storeOpening');
  const t = texts[language];

  useEffect(() => {
    let left = false;
    openStore().then(
      (database) => {
        database.close();
        if (!left) setStore('storeReady');
      },
      () => {
        if (!left) setStore('storeFailed');
      },
    );
    return () => {
      left = true;
    };
  }, [openStore]);

  return (
    <main>
      <img src="/icon/128.png" width="64" height="64" alt="" />
      <h1>Unidock</h1>
      <p>{t.nothingRead}</p>
      <p role="status">{t[store]}</p>
      <p>
        {t.version} {version}
      </p>
    </main>
  );
}
