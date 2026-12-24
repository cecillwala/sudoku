'use client';

import { useCallback, useEffect, useState } from 'react';
import Game from '@/components/Game';
import Scoreboard, { ordinal, type Me } from '@/components/Scoreboard';
import type { LevelResult } from '@/lib/levels';
import { finishLevel, openLevel, sendWaiting } from '@/lib/results';

/** The game, joined up with sign-in and the scoreboard. */
export default function Play() {
  const [me, setMe] = useState<Me | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/me');
      if (!response.ok) return;
      const next: Me = await response.json();
      if (next.name) await sendWaiting();
      setMe(next);
    } catch {
      // Offline: the game still works, and results wait in this browser.
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);

  async function onLevelComplete(result: LevelResult): Promise<string | null> {
    const saved = await finishLevel(result);
    if (!saved) return me?.ready && !me.name ? 'Sign in from the scoreboard to put this on it.' : null;
    const score = `${saved.points.toLocaleString('en')} points, ${ordinal(saved.place)} place`;
    return saved.first ? score : `Your first finish counts: ${score}`;
  }

  return (
    <Game
      onLevelStart={(level: number, options?: { resumed?: boolean }) => openLevel(level, !!options?.resumed)}
      onLevelComplete={onLevelComplete}
    >
      <Scoreboard me={me} onChange={refresh} />
    </Game>
  );
}
