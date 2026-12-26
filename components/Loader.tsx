'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import type { StyleId } from '@/lib/levels';
import { useLoaded } from '@/lib/loading';
import { TIPS } from '@/lib/tips';
import Masu from './Masu';
import Wall from './Wall';
import './loader.css';

const LEAVE_MS = 450;
const DIGITS = [5, 3, 8, 1, 9, 4, 7, 2, 6];

/** A tip every seven seconds. `--from` is the tip to begin with, which lib/arrival.ts picks at random. */
function Tips() {
  return (
    <ol className="tips" style={{ '--tips': TIPS.length } as CSSProperties}>
      {TIPS.map((tip, n) => <li key={tip} style={{ '--n': n } as CSSProperties}>{tip}</li>)}
    </ol>
  );
}

/**
 * The loading screen: Masu walks in, hops onto its tip to explain it, and leaves on the other side. All of it is HTML and
 * CSS, because it has to work before the page's code arrives. It shows up only if that takes a moment, and it goes as soon as
 * the game is ready. `active` is false while the welcome page is up, and only saves drawing what nobody sees.
 */
export default function Loader({ active = true }: { active?: boolean }) {
  const loaded = useLoaded();
  const [gone, setGone] = useState(false);
  const [wall, setWall] = useState<StyleId | null>(null); // the painting is too big for the HTML, so it follows with the code
  useEffect(() => {
    if (active) setWall((document.documentElement.dataset.style as StyleId | undefined) ?? 'bricks');
  }, [active]);
  useEffect(() => {
    if (!loaded) return;
    const timer = setTimeout(() => setGone(true), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [loaded]);
  if (gone) return null;
  return (
    <div id="loader" className={loaded ? 'leaving' : undefined}>
      {wall && <div className="loader-wall"><Wall style={wall} still /></div>}
      <div className="loader-stage">
        <p className="sr" role="status">Loading the game</p>
        <div className="tip-card">
          <div className="along"><div className="over">
            <Masu move="walk" /><Masu move="hop" /><Masu move="tell" /><Masu move="wave" />
          </div></div>
          <Tips />
        </div>
        <div className="ledge" aria-hidden="true">
          {DIGITS.map((d, i) => <span key={d} className={`c loose ${i % 3 === 1 ? 'mine' : 'given'}`} style={{ '--n': i } as CSSProperties}><span className="brick">{d}</span></span>)}
        </div>
        <p className="late">This is taking a while. <a href="">Try again</a></p>
      </div>
    </div>
  );
}

/** The same idea inside a window, for lists that come from the server. It stays out of sight for a quick answer. */
export function Waiting({ children }: { children: string }) {
  const [n] = useState(() => Math.floor(Math.random() * TIPS.length)); // only ever drawn in the browser
  return (
    <div className="waiting" role="status">
      <Masu move="walk" />
      <p><b>{children}</b>{TIPS[n]}</p>
    </div>
  );
}
