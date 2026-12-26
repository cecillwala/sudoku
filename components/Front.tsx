'use client';

import { useEffect, useLayoutEffect, useState, type ComponentType } from 'react';
import Landing from './Landing';
import Loader from './Loader';

type Play = ComponentType<{ begin?: boolean }>;
const loadPlay = () => import('./Play');
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const { dataset } = typeof document === 'undefined' ? { dataset: {} as DOMStringMap } : document.documentElement;

// Someone on the way to the game needs its code now. Failing here is fine, because it is asked for again below.
if ('skip' in dataset) loadPlay().catch(() => {});

/** The first page. lib/arrival.ts has decided what opens: the welcome page, or the game with a loading screen until it's up. */
export default function Front() {
  const [playing, setPlaying] = useState(false);
  const [begin, setBegin] = useState(false); // a new player's first level starts without another window
  const [Play, setPlay] = useState<Play | null>(null);

  useBeforePaint(() => {
    if ('skip' in dataset) setPlaying(true);
  }, []);
  useEffect(() => {
    if (!playing) return;
    let tries = 0, timer: ReturnType<typeof setTimeout>;
    const fetchIt = () =>
      loadPlay().then(
        (code) => setPlay(() => code.default),
        () => (timer = setTimeout(fetchIt, 1000 * 2 ** Math.min(4, tries++))), // the connection may come back
      );
    void fetchIt();
    return () => clearTimeout(timer);
  }, [playing]);

  function start(fresh: boolean) {
    dataset.skip = ''; // swaps the welcome page for the loading screen
    if (location.search) history.replaceState(null, '', '/'); // a reload goes on with the game
    setBegin(fresh);
    setPlaying(true);
  }

  return (
    <>
      {!playing && <Landing onPlay={start} onNear={() => void loadPlay().catch(() => {})} />}
      {Play && <Play begin={begin} />}
      <Loader active={playing} />
    </>
  );
}
