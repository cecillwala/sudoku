'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { play } from '@/lib/sound';
import Bits from './Bits';

const at = (radius: number, turn: number) => {
  const angle = (turn - 0.25) * 2 * Math.PI;
  return [50 + radius * Math.cos(angle), 50 + radius * Math.sin(angle)] as const;
};
const POINTS = Array.from({ length: 10 }, (_, i) => at(i % 2 ? 23 : 40, i / 10));
const OUTLINE = `M${POINTS.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}z`;
/** Ten sloping faces, lit from the top left. Each leans away from the ridge that runs out to its tip. */
const FACES = POINTS.map((p, i) => {
  const next = POINTS[(i + 1) % 10];
  const tip = (i % 2 ? i + 1 : i) / 10, lean = tip - 0.25 + (i % 2 ? -0.25 : 0.25);
  const light = (1 + Math.cos((lean - 0.62) * 2 * Math.PI)) / 2;
  return { d: `M50 50L${p.join(' ')}L${next.join(' ')}z`, fill: `color-mix(in srgb,#fff3a6 ${(light * 100).toFixed()}%,#e58a00)` };
});

/** A solid gold star, 1em wide. When `on` is false it is the empty hollow for one. */
export function Star3D({ on = true }: { on?: boolean }) {
  if (!on) return <svg className="star-hollow" viewBox="0 0 100 100" aria-hidden="true"><path d={OUTLINE} /></svg>;
  const face = (side: string) => (
    <svg key={side} className={side} viewBox="0 0 100 100">
      <path className="rim" d={OUTLINE} />
      {FACES.map(({ d, fill }) => <path key={d} d={d} fill={fill} stroke={fill} strokeWidth=".5" />)}
      <path className="shine" d="M27 41q9-3 15-4l5-12" />
    </svg>
  );
  return (
    <span className="star3" aria-hidden="true">
      {face('back')}
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <svg key={n} viewBox="0 0 100 100" style={{ '--n': n } as CSSProperties}><path className="edge" d={OUTLINE} /></svg>
      ))}
      {face('front')}
    </span>
  );
}

export type Goal = { text: string; met: boolean };
const FIRST = 650, GAP = 520, FLY = 420, REST = 420; // milliseconds

/** One star for each goal. They land from left to right, then glow and bounce together. */
export function WinStars({ goals, onLanded }: { goals: Goal[]; onLanded: () => void }) {
  const [dancing, setDancing] = useState(false);
  const landed = useRef(onLanded);
  const order = [...goals].sort((a, b) => Number(b.met) - Number(a.met));
  const won = order.filter((goal) => goal.met).length;

  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timers = Array.from({ length: won }, (_, i) => setTimeout(() => play('star', { digit: i + 1 }), FIRST + i * GAP + FLY));
    timers.push(
      setTimeout(() => {
        setDancing(true);
        play('stars', { lines: won });
        landed.current();
      }, calm ? 0 : FIRST + (won - 1) * GAP + FLY + REST),
    );
    return () => timers.forEach(clearTimeout);
  }, [won]);

  return (
    <div className={`win-stars${dancing ? ' dancing' : ''}`} role="img" aria-label={`${won} of ${goals.length} stars`}>
      <span className="rays" />
      {order.map(({ text, met }, i) => (
        <span key={text} className={met ? 'got' : 'missed'} style={{ '--at': `${FIRST + i * GAP}ms`, '--hit': `${FIRST + i * GAP + FLY}ms` } as CSSProperties}>
          <span className="spot">
            <Star3D on={false} />
            {met && <><span className="halo" /><Bits className="burst" /><span className="fly"><Star3D /></span></>}
          </span>
          <small>{text}</small>
        </span>
      ))}
    </div>
  );
}
