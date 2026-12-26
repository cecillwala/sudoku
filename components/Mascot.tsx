'use client';

import { useEffect, useRef, useState } from 'react';
import type { StyleId } from '@/lib/levels';
import type { Mood } from './mascot/acting';
import { STILLS, STILL_MOODS } from './mascot/stills';
import './mascot/mascot.css';

export type { Mood };

/** The 3D code is a big download, so it stays out of the page until it's needed. */
const loadStage = () => import('./mascot/stage');
const SLOW_MS = 900; // a still picture fills in if 3D takes longer than this

/** People who ask for less motion or less data get still pictures. */
function wants3D() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return !connection?.saveData && !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Gets the mascot ready in a quiet moment, so it can react at once. The answer calls that off. */
export function warmMascot(style: StyleId) {
  if (!wants3D()) return;
  const begin = () => loadStage().then((stage) => stage.warm(style)).catch(() => {}); // still pictures take over
  let idle = 0;
  const timer = setTimeout(() => {
    if ('requestIdleCallback' in window) idle = requestIdleCallback(begin, { timeout: 4000 });
    else begin();
  }, 1200); // the window at the start has settled by then
  return () => {
    clearTimeout(timer);
    if (idle) cancelIdleCallback(idle);
  };
}

type MascotProps = {
  mood: Mood;
  style: StyleId;
  digit?: number; // painted on its back, which it shows while it gives a hint
};

/** Masu, the living tile. It fills the width of whatever holds it. */
export default function Mascot({ mood, style, digit }: MascotProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<'none' | '3d' | 'still'>('none');

  useEffect(() => {
    const still = () => setView('still');
    if (!wants3D()) return still();
    let gone = false, leave: (() => void) | undefined;
    const timer = setTimeout(still, SLOW_MS);
    const ready = () => {
      clearTimeout(timer);
      setView('3d');
    };
    loadStage()
      .then((stage) => {
        if (!gone) leave = stage.show(canvas.current!, { mood, style, digit }, ready, still);
      })
      .catch(() => !gone && still());
    return () => {
      gone = true;
      clearTimeout(timer);
      leave?.();
    };
  }, [mood, style, digit]);

  return (
    <span className={`masu ${view === '3d' ? 'live' : ''}`} aria-hidden="true">
      <canvas ref={canvas} />
      {view === 'still' && (
        <i style={{ backgroundImage: `url(${STILLS[style].src})`, backgroundPositionX: `${STILL_MOODS.indexOf(mood) * 25}%` }} />
      )}
    </span>
  );
}
