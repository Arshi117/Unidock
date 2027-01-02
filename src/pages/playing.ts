import { createContext, useContext } from 'react';

/** What the lists and the players on a page know of each other. */
export type Playing = Readonly<{
  /** Pressed on in a list, until its player has gone on with it. */
  asked: string | undefined;
  /** The one that the student started last, while it is on the page. */
  playing: string | undefined;
  ask: (video: string) => void;
  took: () => void;
  begins: (video: string) => void;
  ends: (video: string) => void;
}>;
const nothing = () => {};
export const PlayingContext = createContext<Playing>({
  asked: undefined,
  playing: undefined,
  ask: nothing,
  took: nothing,
  begins: nothing,
  ends: nothing,
});
export const usePlaying = () => useContext(PlayingContext);

/** The code of the unit that a video belongs to, for its cover. */
export const UnitCode = createContext<string | undefined>(undefined);
