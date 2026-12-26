'use client';

import { useEffect, useState } from 'react';
import { Waiting } from '@/components/Loader';
import { PATH } from '@/lib/levels';
import type { Duel, Rival } from '@/lib/scoreboard';
import { count, ordinal, Tile } from './shared';

type Props = {
  id: string; name: string; you: string | null;
  /** The highest level you may open. */
  unlocked: number;
  onPlay: (level: number) => void;
};

function result(duel: Duel | undefined, signedIn: boolean) {
  if (!duel) return 'none';
  if (!signedIn) return 'theirs';
  if (duel.yours === null) return 'theirs';
  if (duel.theirs === null) return 'yours';
  return duel.yours === duel.theirs ? 'even' : duel.yours > duel.theirs ? 'ahead' : 'behind';
}

/** You against another player, level by level. Each tile is a level. */
export default function RivalView({ id, name, you, unlocked, onPlay }: Props) {
  const [rival, setRival] = useState<Rival | 'loading' | 'failed' | 'none'>('loading');
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    let current = true;
    fetch(`/api/players/${id}`)
      .then((response) => (response.ok ? response.json() : response.status === 404 ? 'none' : Promise.reject()))
      .then((body) => current && setRival(body))
      .catch(() => current && setRival('failed'));
    return () => {
      current = false;
    };
  }, [id]);

  if (rival === 'loading') return <Waiting>{`Loading ${name}’s levels`}</Waiting>;
  if (rival === 'none') return <p className="message">{name} hasn’t finished any levels yet.</p>; // only daily puzzles
  if (rival === 'failed') return <p className="message">{name}’s levels can’t be reached right now.</p>;

  const duels = new Map(rival.duels.map((duel) => [duel.level, duel]));
  const tally = (kind: string) => rival.duels.filter((duel) => result(duel, !!you) === kind).length;
  // The best level to play next is the first one they have finished and you haven't.
  const chance = you ? rival.duels.find((duel) => duel.yours === null && duel.level <= unlocked)?.level : undefined;
  const level = picked ?? chance ?? null;

  return (
    <div className="rival">
      <div className="versus">
        {you && <div><Tile id="you" name={you} /><b>{tally('ahead')}</b><small>{tally('ahead') === 1 ? 'level' : 'levels'} you lead</small></div>}
        {you && <span aria-hidden="true">VS</span>}
        <div><Tile id={id} name={rival.name} /><b>{you ? tally('behind') : ordinal(rival.place)}</b><small>{you ? `${tally('behind') === 1 ? 'level' : 'levels'} ${rival.name} leads` : count(rival.points, 'point')}</small></div>
      </div>
      <div className="duels" role="group" aria-label="Levels">
        {PATH.map(({ level: n }) => {
          const kind = result(duels.get(n), !!you);
          return (
            <button key={n} className={kind} aria-pressed={n === level} aria-label={`Level ${n}, ${LABELS[kind]}`} onClick={() => setPicked(n)}>{n}</button>
          );
        })}
      </div>
      {you && (
        <ul className="key">
          {(['ahead', 'behind', 'theirs', 'yours'] as const).map((kind) => <li key={kind} className={kind}>{LABELS[kind]}</li>)}
        </ul>
      )}
      {level === null && <p className="message">Pick a level to see the scores.</p>}
      {level !== null && <Picked level={level} duel={duels.get(level)} them={rival.name} signedIn={!!you} open={level <= unlocked} onPlay={onPlay} />}
    </div>
  );
}

const LABELS = { ahead: 'You lead', behind: 'They lead', even: 'Even', theirs: 'Only they finished', yours: 'Only you finished', none: 'Not finished' };

function Picked({ level, duel, them, signedIn, open, onPlay }: { level: number; duel?: Duel; them: string; signedIn: boolean; open: boolean; onPlay: Props['onPlay'] }) {
  const theirs = duel?.theirs, yours = duel?.yours;
  return (
    <div className="picked">
      <p>
        <b>Level {level}</b>
        <span>{theirs ? `${them}: ${theirs.toLocaleString('en')}` : `${them} hasn’t finished it`}{signedIn && yours ? `. You: ${yours.toLocaleString('en')}` : ''}</span>
      </p>
      {!yours && (open ? <button className="btn main" onClick={() => onPlay(level)}>Play level {level}</button> : <small>Finish level {level - 1} to open it</small>)}
    </div>
  );
}
