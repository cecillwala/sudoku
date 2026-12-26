'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PATH } from '@/lib/levels';
import type { Row } from '@/lib/scoreboard';
import type { Streak } from '@/lib/streak';
import { Profile, SignIn, type Me } from './scores/Account';
import Board from './scores/Board';
import RivalView from './scores/RivalView';
import StreakView from './scores/StreakView';
import { Tile } from './scores/shared';
import { Waiting } from './Loader';
import Window from './Window';
import './scoreboard.css';

const REFRESH_MS = 20_000;
const PLACE_KEY = 'sudoku.place';

export type Tab = 'overall' | 'today' | 'level';

type Props = {
  me: Me | null;
  /** The tab the window is open on, or null while it is closed. */
  tab: Tab | null;
  onTab: (tab: Tab | null) => void;
  onChange: () => Promise<void>;
  /** The path level in play, and the highest one the player may open. */
  level: number | null;
  unlocked: number;
  openLevel: (level: number) => void;
  /** Opens today's puzzle. */
  onPlayToday?: () => void;
};

/** The header button, and the window with the scoreboard and the player's account. */
export default function Scoreboard({ tab, ...rest }: Props) {
  return (
    <>
      <button id="scores" className="ic" aria-label="Scoreboard" title="Scoreboard" onClick={() => rest.onTab('overall')}>
        <Icon d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 3 1.5 5 4 5M16 6h4c0 3-1.5 5-4 5M12 14v5M8 20h8" />
      </button>
      {tab && createPortal(<Panel tab={tab} {...rest} />, document.body)}
    </>
  );
}

const TABS: [Tab, string][] = [['overall', 'Overall'], ['today', 'Today'], ['level', 'By level']];
const EMPTY: Record<Tab, (level: number) => string> = {
  overall: () => 'Nobody is here yet. Finish a level to go first.',
  today: () => 'Nobody has solved today’s puzzle yet.',
  level: (level) => `Nobody has finished level ${level} yet.`,
};

type Page = 'board' | 'profile' | { id: string; name: string };

function Panel({ me, tab, onTab, onChange, level: playing, unlocked, openLevel, onPlayToday }: Props & { tab: Tab }) {
  const [page, setPage] = useState<Page>('board');
  const [level, setLevel] = useState(playing ?? 1);
  const [problem, setProblem] = useState('');
  const { rows, was, streak } = useRows(tab, level, me);

  useEffect(() => {
    // Google sends the player back to /?scores, with an error added if it didn't work.
    if (new URLSearchParams(location.search).has('error')) setProblem('Sign-in was not finished. You can try again.');
    if (location.search) history.replaceState(null, '', location.pathname);
  }, []);
  useEffect(() => {
    if (!me?.name) setPage((now) => (now === 'profile' ? 'board' : now));
  }, [me?.name]);

  const close = () => onTab(null);
  const pick = (row: Row) => setPage(row.you ? 'profile' : row);
  const back = <button className="btn to-board" onClick={() => setPage('board')}><Icon d="M15 5l-7 7 7 7" />All players</button>;

  if (page === 'profile' && me?.name)
    return (
      <Window id="scoreboard" title="You" tone="lit" size="medium" open onClose={close}>
        {back}
        <Profile name={me.name} onChange={onChange} />
      </Window>
    );
  if (typeof page === 'object')
    return (
      <Window id="scoreboard" title={me?.name ? 'Versus' : 'Player'} tone="lit" size="medium" mascot="think" open onClose={close}>
        {back}
        <RivalView id={page.id} name={page.name} you={me?.name ?? null} unlocked={unlocked} onPlay={(n) => { close(); openLevel(n); }} />
      </Window>
    );

  return (
    <Window id="scoreboard" title="Scores" tone="lit" size="medium" open onClose={close}>
      <div className="score-tabs" role="group" aria-label="Which scores">
        {TABS.map(([id, label]) => <button key={id} aria-pressed={tab === id} onClick={() => onTab(id)}>{label}</button>)}
        {me?.name && <button className="self" aria-label="Your name and account" title={me.name} onClick={() => setPage('profile')}><Tile id="you" name={me.name} /></button>}
      </div>
      {tab === 'level' && (
        <div className="stepper">
          <button aria-label="Previous level" disabled={level < 2} onClick={() => setLevel(level - 1)}><Icon d="M15 6l-6 6 6 6" /></button>
          <b aria-live="polite">Level {level}</b>
          <button aria-label="Next level" disabled={level === PATH.length} onClick={() => setLevel(level + 1)}><Icon d="M9 6l6 6-6 6" /></button>
        </div>
      )}
      {tab === 'today' && streak && <StreakView streak={streak} onPlay={onPlayToday && (() => { close(); onPlayToday(); })} />}
      {rows === 'loading' ? <Waiting>Loading scores</Waiting>
        : rows === 'failed' ? <p className="message">The scoreboard can’t be reached right now.</p>
        : <Board key={tab === 'level' ? level : tab} rows={rows} show={tab === 'overall' ? 'levels' : 'seconds'} was={was} onPick={pick} />}
      {Array.isArray(rows) && !rows.length && me?.ready && <p className="message">{EMPTY[tab](level)}</p>}
      {me && !me.ready && <p className="message">Sign-in isn’t set up yet, so scores aren’t being saved.</p>}
      {me?.ready && !me.name && <SignIn key={problem} problem={problem} />}
    </Window>
  );
}

const Icon = ({ d }: { d: string }) => <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

type Scores = { rows: Row[] | 'loading' | 'failed'; was: number | null; streak: Streak | null };
const LOADING: Scores = { rows: 'loading', was: null, streak: null };

/** The scores on one tab, kept up to date while the window is open. */
function useRows(tab: Tab, level: number, me: Me | null) {
  const [state, setState] = useState(LOADING);
  const url = tab === 'overall' ? '/api/scores' : tab === 'today' ? '/api/daily/scores' : `/api/scores?level=${level}`;

  useEffect(() => {
    let current = true;
    const load = async (): Promise<{ rows: Row[]; streak?: Streak | null } | null> => {
      try {
        const response = await fetch(url);
        return response.ok ? await response.json() : null;
      } catch {
        return null;
      }
    };
    setState(LOADING);
    load().then((body) => {
      if (!current) return;
      const place = tab === 'overall' ? body?.rows.find((row) => row.you)?.place : undefined;
      setState({ rows: body?.rows ?? 'failed', was: place ? lastPlace(place) : null, streak: body?.streak ?? null });
    });
    const timer = setInterval(async () => {
      const body = document.hidden ? null : await load();
      if (current && body) setState((now) => ({ ...now, rows: body.rows, streak: body.streak ?? null }));
    }, REFRESH_MS);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [tab, url, me?.name]);
  return state;
}

/** Your overall place the last time you looked. Remembers the new one. */
function lastPlace(place: number): number | null {
  try {
    const was = Number(localStorage.getItem(PLACE_KEY)) || null;
    localStorage.setItem(PLACE_KEY, String(place));
    return was;
  } catch {
    return null; // private windows can refuse storage
  }
}
