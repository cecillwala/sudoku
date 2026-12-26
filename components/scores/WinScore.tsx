'use client';

import { useEffect, useState } from 'react';
import type { Saved } from '@/app/api/scores/route';
import { count, ordinal } from './shared';

/** What a finished level did for you, shown in the win window. */
export default function WinScore({ saved, onOpen }: { saved: Saved; onOpen: () => void }) {
  const shown = useCountUp(saved.points);
  const { first, place, was, overall, next } = saved;
  const climbed = first && was !== null && was > overall;
  return (
    <button className="win-score" onClick={onOpen}>
      <span className="sr">{count(saved.points, 'point')}, {ordinal(place)} on this level</span>
      <span aria-hidden="true"><b>{shown.toLocaleString('en')}</b> points</span>
      <span aria-hidden="true"><b>{ordinal(place)}</b> on this level</span>
      <span className={climbed ? 'climbed' : undefined}>
        {climbed ? `Up from ${ordinal(was)} to ${ordinal(overall)} overall` : `${ordinal(overall)} overall`}
        {next ? `, ${next.points ? `${count(next.points, 'point')} behind` : 'level with'} ${next.name}` : ''}
      </span>
      {!first && <small>Your first finish is the one that counts.</small>}
    </button>
  );
}

function useCountUp(to: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setN(to);
    const from = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const part = Math.min(1, (now - from) / 1100);
      setN(Math.round(to * (1 - (1 - part) ** 3)));
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return n;
}
