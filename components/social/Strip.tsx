import { useMemo, type CSSProperties } from 'react';
import { CELLS } from '@/lib/sudoku';
import { boxesAt, clock, type Challenge } from '@/lib/race';

/** The race against a friend: how far each of you is, and which boxes the friend had filled by now. Never the numbers. */
export default function Strip({ race, seconds, filled }: { race: Challenge; seconds: number; filled: number }) {
  const total = useMemo(() => [...race.given].filter((d) => d === '0').length, [race]);
  const theirs = useMemo(() => boxesAt(race.steps, seconds), [race, seconds]);
  const done = seconds >= race.seconds;
  const lane = (count: number) => ({ '--at': count / total }) as CSSProperties;
  return (
    <div
      className="race" role="img"
      aria-label={`You have filled ${filled} of ${total} boxes. ${race.name} ${done ? `finished in ${clock(race.seconds)}` : `had filled ${theirs.size}`}.`}
    >
      <span className="who">You</span>
      <span className="lane mine" style={lane(filled)}><i /></span>
      <b>{filled}/{total}</b>
      <span className="who">{race.name}</span>
      <span className="lane rival" style={lane(theirs.size)}><i /></span>
      <b>{done ? clock(race.seconds) : `${theirs.size}/${total}`}</b>
      <span className="map">
        {CELLS.map((i) => <i key={i} className={race.given[i] !== '0' ? 'given' : theirs.has(i) ? 'on' : undefined} />)}
      </span>
    </div>
  );
}
