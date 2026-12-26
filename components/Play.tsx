'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Game from '@/components/Game';
import Scoreboard, { type Tab } from '@/components/Scoreboard';
import type { Me } from '@/components/scores/Account';
import WinScore from '@/components/scores/WinScore';
import { useSocial } from '@/components/social/useSocial';
import type { LevelResult } from '@/lib/levels';
import { finishLevel, openLevel, sendWaiting } from '@/lib/results';
import type { Incoming } from '@/lib/social-store';

/**
 * The game, joined up with sign-in, the scoreboard, the daily puzzle and challenges. `incoming` is the challenge a link opened,
 * and `begin` starts a new player's first level at once.
 */
export default function Play({ incoming, begin }: { incoming?: Incoming | 'gone'; begin?: boolean }) {
  const [me, setMe] = useState<Me | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);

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
  useEffect(() => {
    const back = new URLSearchParams(location.search).has('scores'); // back from signing in
    // The game opens a window of its own at the start. Waiting for the player's details puts the scoreboard on top of it.
    void refresh().then(() => back && setTab('overall'));
  }, [refresh]);

  async function onLevelComplete(result: LevelResult): Promise<ReactNode> {
    const saved = await finishLevel(result);
    if (saved) return <WinScore saved={saved} onOpen={() => setTab('overall')} />;
    if (!me?.ready || me.name) return null;
    return <button className="btn save-score" onClick={() => setTab('overall')}>Sign in to save this score</button>;
  }

  const { tools, playToday, ...social } = useSocial({ me, incoming, onShowScores: () => setTab('today') });
  return (
    <Game begin={begin} onLevelStart={(level, { resumed }) => openLevel(level, resumed)} onLevelComplete={onLevelComplete} {...social}>
      {(game) => (
        <>
          {tools(game.openExtra)}
          <Scoreboard me={me} tab={tab} onTab={setTab} onChange={refresh} onPlayToday={playToday} {...game} />
        </>
      )}
    </Game>
  );
}
