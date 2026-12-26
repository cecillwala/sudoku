'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { PATH, type StyleId } from '@/lib/levels';
import { TIPS } from '@/lib/tips';
import Masu from './Masu';
import Wall from './Wall';
import './interlude.css';

/** Masu comes along after every third level. */
export const SCENE_EVERY = 3;
const SCENE_MS = 2400; // the steps in interlude.css add up to this
/** There isn't long to read, so only the shorter tips take part. */
const SHORT = TIPS.filter((tip) => tip.length <= 70);

type InterludeProps = {
  level: number; // the one about to start
  style: StyleId; // its art style
  fixed: StyleId | null; // the style kept for every level, if there is one
  onDone: () => void;
};

/** A short scene on the way to the next level: Masu hops over the last three levels and onto the new one. Any tap or key skips it. */
export default function Interlude({ level, style, fixed, onDone }: InterludeProps) {
  const done = useRef(onDone), skip = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    skip.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => done.current(), SCENE_MS);
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      e.preventDefault();
      e.stopPropagation(); // it is not a move in the game
      done.current();
    };
    addEventListener('keydown', key, true);
    return () => {
      clearTimeout(timer);
      removeEventListener('keydown', key, true);
    };
  }, []);
  return (
    <div id="interlude" onClick={onDone}>
      <Wall style={style} still />
      <div className="inter-stage">
        <p className="inter-tip" role="status">{SHORT[(level / SCENE_EVERY | 0) % SHORT.length]}</p>
        <div className="inter-path" aria-hidden="true">
          {[3, 2, 1, 0].map((back, i) => (
            <span key={back} className={`step ${back ? 'done' : 'fresh'}`} data-style={fixed ?? PATH[level - back - 1].style} style={{ '--n': i } as CSSProperties}>
              <span className="face">{level - back}</span>
            </span>
          ))}
          <div className="inter-x"><div className="inter-y"><Masu move="hop" /><Masu move="wave" /></div></div>
        </div>
        <button className="btn" ref={skip}>Skip</button>
      </div>
    </div>
  );
}
