import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import type { Zones } from '../core/settings';
import { type PointInTime, pointInTime } from '../core/time';
import type { DateWriter } from './dates';
import type { Texts } from './texts';

/** What every part of a page needs to write its words and times. */
export type Look = Readonly<{
  t: Texts;
  now: PointInTime;
  write: DateWriter;
  zones: Zones;
  /** For the other clocks an opened deadline shows (P-16). */
  others: readonly DateWriter[];
  /** What people call a zone, such as "Melbourne time". */
  nameZone: (zone: string) => string;
  online: boolean;
  night: boolean;
}>;

const LookContext = createContext<Look | undefined>(undefined);
export const LookProvider = LookContext.Provider;

export function useLook(): Look {
  const look = useContext(LookContext);
  if (!look)
    throw new Error('a part of a page stands outside its LookProvider');
  return look;
}

/** Whether the computer has a network, as far as the browser knows. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    (changed) => {
      window.addEventListener('online', changed);
      window.addEventListener('offline', changed);
      return () => {
        window.removeEventListener('online', changed);
        window.removeEventListener('offline', changed);
      };
    },
    () => navigator.onLine,
  );
}

/** The time, kept right while the page stays open. */
export function useNow(): PointInTime {
  const [now, setNow] = useState(() => pointInTime(Date.now()));
  useEffect(() => {
    const look = () => setNow(pointInTime(Date.now()));
    const timer = setInterval(look, 15_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  return now;
}
