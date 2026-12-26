'use client';

import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { play } from '@/lib/sound';
import type { Row } from '@/lib/scoreboard';
import { clock, count, Crown, ordinal, Tile } from './shared';

type Props = {
  rows: Row[];
  /** What the middle column shows: how many levels a player has finished, or how long this one took. */
  show: 'levels' | 'seconds';
  /** Your place the last time you looked, so that a climb can be shown. */
  was: number | null;
  onPick: (row: Row) => void;
};

const detail = (row: Row, show: Props['show']) => (show === 'levels' ? count(row.levels, 'level') : clock(row.seconds));

/** The podium, who is next to beat, and everyone else. */
export default function Board({ rows, show, was, onPick }: Props) {
  const at = rows.findIndex((row) => row.you);
  const you = rows[at];
  const climbed = you && was ? Math.max(0, was - you.place) : 0;
  const list = useMoves(rows, climbed);
  const rest = rows.slice(3);

  return (
    <>
      <Podium rows={rows} show={show} climbed={climbed} onPick={onPick} />
      {you && <Chase rows={rows} at={at} />}
      {rest.length > 0 && (
        <ol className="players" ref={list}>
          {rest.map((row, i) => (
            <li key={row.id} data-id={row.id} className={row.you ? 'you' : undefined} style={{ '--n': Math.min(i, 9) } as CSSProperties}>
              <button onClick={() => onPick(row)}>
                <b className="place">{row.place}</b>
                <Tile id={row.you ? 'you' : row.id} name={row.name} />
                <span className="who">{row.name}{row.you && <span className="sr"> (you)</span>}<small>{detail(row, show)}</small></span>
                {row.you && climbed > 0 && <Climb by={climbed} />}
                <b className="points">{row.points.toLocaleString('en')}</b>
              </button>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

const Climb = ({ by }: { by: number }) => <span className="climb"><span className="sr">Up </span>▲ {by}</span>;

/** Third place rises first, then second, then the winner. Empty steps are there for the taking. */
function Podium({ rows, show, climbed, onPick }: Omit<Props, 'was'> & { climbed: number }) {
  useEffect(() => {
    const steps = Math.min(rows.length, 3);
    const timers = [3, 6, 9].slice(3 - steps).map((digit, i) => setTimeout(() => play('fit', { digit }), 520 + (3 - steps + i) * 170));
    return () => timers.forEach(clearTimeout);
    // Only when the podium first appears, not each time the scores refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="stage">
      <div className="beams" aria-hidden="true" />
      <ol className="podium">
        {[0, 1, 2].map((i) => {
          const row = rows[i];
          return (
            <li key={i} className={`step${i + 1}${row?.you ? ' you' : ''}`}>
              {row ? (
                <button onClick={() => onPick(row)} aria-label={`${ordinal(row.place)}: ${row.name}, ${count(row.points, 'point')}, ${detail(row, show)}`}>
                  <span className="stand">{i === 0 && <Crown />}<Tile key={row.id} id={row.you ? 'you' : row.id} name={row.name} /></span>
                  <span className="block"><b>{row.place}</b></span>
                  <span className="who">{row.name}{row.you && climbed > 0 && <Climb by={climbed} />}</span>
                  <b className="points">{row.points.toLocaleString('en')}</b>
                  <small>{detail(row, show)}</small>
                </button>
              ) : (
                <div className="free">
                  <span className="stand"><span className="tile">?</span></span>
                  <span className="block"><b>{i + 1}</b></span>
                  <span className="who">Free</span>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** How far it is to the next place up, or how safe the lead is. */
function Chase({ rows, at }: { rows: Row[]; at: number }) {
  const you = rows[at];
  const above = rows.slice(0, at).findLast((row) => row.place < you.place);
  if (!above) {
    const second = rows.find((row) => row.place > you.place);
    const lead = second && you.points - second.points;
    const over = second && (lead ? `, ${count(lead, 'point')} ahead of ${second.name}` : `. ${second.name} has the same points but was slower`);
    return <p className="chase"><b>You’re in the lead{over}.</b></p>;
  }
  const gap = above.points - you.points;
  return (
    <div className="chase">
      <p><b>{gap ? `${count(gap, 'point')} behind ${above.name}` : `Level with ${above.name}, who was faster`}</b><span>{ordinal(above.place)} place is next</span></p>
      <div className="gap-bar" aria-hidden="true"><i style={{ width: `${Math.max(6, (you.points / above.points) * 100)}%` }} /></div>
    </div>
  );
}

/** Rows slide to their new places when the order changes, and your own row climbs up to where it is now. */
function useMoves(rows: Row[], climbed: number) {
  const list = useRef<HTMLOListElement>(null);
  const tops = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    if (!list.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const before = tops.current;
    tops.current = new Map();
    for (const item of list.current.children as HTMLCollectionOf<HTMLElement>) {
      const id = item.dataset.id!, top = item.offsetTop, old = before.get(id);
      tops.current.set(id, top);
      if (old !== undefined && old !== top)
        item.animate([{ transform: `translateY(${old - top}px)` }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    }
    const mine = list.current.querySelector<HTMLElement>('.you');
    if (before.size || !mine) return;
    mine.scrollIntoView({ block: 'nearest' });
    if (!climbed) return;
    const from = `translateY(${Math.min(climbed, 5) * mine.offsetHeight}px)`;
    mine.animate([{ transform: from }, { transform: `${from} scale(1.04)`, offset: 0.4 }, { transform: 'scale(1.04)', offset: 0.85 }, { transform: 'none' }], { duration: 1500, easing: 'ease-in-out' });
  }, [rows, climbed]);
  return list;
}
