'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Bits from './Bits';
import Masu from './Masu';
import { Bricks } from './Window';
import Wall from './Wall';
import { StyleCard } from './Windows';
import { Flame } from './social/Results';
import Strip from './social/Strip';
import { CHAPTERS, HINTS, PATH, STYLES, type StyleId } from '@/lib/levels';
import type { Challenge } from '@/lib/race';
import { CELLS, UNITS, solve } from '@/lib/sudoku';
import { TIPS } from '@/lib/tips';
import './fonts';
import './landing.css';
import './social/social.css';

const BOXES = UNITS.slice(18);
const GIVEN = [...PATH[0].given].map(Number);
const SOLVED = solve(GIVEN, 1).solution;
/** The order the board on this page fills up in: box by box, so that one is finished every few seconds. */
const ORDER = [4, 0, 8, 2, 6, 1, 3, 5, 7].flatMap((b) => BOXES[b].filter((i) => !GIVEN[i]));
const START = 3; // how many are filled in to begin with
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Level 1, playing itself. */
function Demo({ onBox }: { onBox: () => void }) {
  const [filled, setFilled] = useState(START);
  const finished = filled === ORDER.length;
  const report = useRef(onBox);
  useEffect(() => {
    report.current = onBox;
  });
  useEffect(() => {
    if (calm()) return;
    const timer = setInterval(() => !document.hidden && setFilled((n) => (n === ORDER.length ? START : n + 1)), finished ? 4200 : 850);
    return () => clearInterval(timer);
  }, [finished]);

  const mine = new Set(ORDER.slice(0, filled)), last = filled > START ? ORDER[filled - 1] : -1;
  const isFull = (cells: number[]) => cells.every((i) => GIVEN[i] || mine.has(i));
  const lit = finished ? CELLS : BOXES.find((cells) => cells.includes(last) && isFull(cells)) ?? [];
  const hop = lit.length > 0;
  useEffect(() => {
    if (hop) report.current();
  }, [hop]);
  return (
    <div className="demo" aria-hidden="true">
      <div className="demo-board">
        {BOXES.map((cells, b) => (
          <div key={b} className={`tray${b % 2 ? ' alt' : ''}${cells.includes(last) ? ' up' : ''}`}>
            {cells.map((i, n) => {
              const shown = GIVEN[i] > 0 || mine.has(i), glows = lit.includes(i);
              return (
                <span key={i} className={`c${GIVEN[i] ? ' given' : ''}${i === last ? ' landed' : ''}${glows ? ' lit' : ''}`}>
                  {i === last && <Bits />}
                  {shown && <span key={glows ? 'hop' : 'brick'} className={glows ? 'brick hop' : 'brick'} style={{ '--d': `${n * 45}ms` } as CSSProperties}>{SOLVED[i]}</span>}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

const TELL_MS = 6200, WALK_MS = 1700, HOP_MS = 1440;

/** Masu walks along the top of the board, stops at either end and gives a tip. Tapping it brings the next one. */
function Guide({ cheer }: { cheer: number }) {
  const [side, setSide] = useState<-1 | 0 | 1>(-1); // off to the left, then at the left or right end
  const [walking, setWalking] = useState(true);
  const [arriving, setArriving] = useState(true);
  const [tip, setTip] = useState(0);
  const [hops, setHops] = useState(0);
  const [hopping, setHopping] = useState(false);
  const still = useRef(false);

  useEffect(() => {
    still.current = calm();
    if (still.current) setWalking(false);
    const timer = setTimeout(() => setSide(0), 60); // the first walk is onto the board
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (side < 0) return;
    if (walking) {
      const timer = setTimeout(() => {
        setWalking(false);
        setArriving(false);
      }, WALK_MS);
      return () => clearTimeout(timer);
    }
    if (still.current) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      setTip((n) => (n + 1) % TIPS.length);
      setSide((s) => (s ? 0 : 1));
      setWalking(true);
    }, TELL_MS);
    return () => clearInterval(timer);
  }, [side, walking, tip]);
  useEffect(() => {
    if (!hops && !cheer) return;
    setHopping(true);
    const timer = setTimeout(() => setHopping(false), HOP_MS);
    return () => clearTimeout(timer);
  }, [hops, cheer]);

  function poke() {
    if (walking) return;
    setHops((n) => n + 1);
    setTip((n) => (n + 1) % TIPS.length);
  }
  return (
    <div className={`guide ${side === 1 ? 'right' : 'left'}${walking ? ' walking' : ''}${arriving ? ' arriving' : ''}`} style={{ '--side': side } as CSSProperties}>
      <button className="guide-masu" onClick={poke} aria-label="Next tip">
        <Masu move={walking ? 'walk' : hopping ? 'hop' : side ? 'tell' : 'wave'} />
      </button>
      {!walking && <p key={tip} className="bubble">{TIPS[tip]}</p>}
    </div>
  );
}

/** A made-up race, to show what one looks like. */
const RIVAL = { name: 'Sam', given: PATH[0].given, seconds: 40, steps: ORDER.map((i, n) => [Math.round((n + 1) * 1.28), i, 1]) } as unknown as Challenge;
function Race() {
  const [now, setNow] = useState(14);
  useEffect(() => {
    if (calm()) return;
    const timer = setInterval(() => !document.hidden && setNow((n) => (n > 42 ? 0 : n + 1)), 700);
    return () => clearInterval(timer);
  }, []);
  return <Strip race={RIVAL} seconds={now} filled={Math.min(ORDER.length, Math.floor(now * 0.84))} />;
}

/** Draws its nine paintings only in the browser and only when they come near, which keeps the first download small. */
function Styles({ style, onPick }: { style: StyleId; onPick: (id: StyleId) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: '600px' });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <div className="welcome-cards" ref={box}>
      {near && STYLES.map(({ id, name }) => <StyleCard key={id} id={id} name={name} chosen={id === style} onPick={() => onPick(id)} />)}
    </div>
  );
}

type LandingProps = {
  /** `fresh` is true for someone who hasn't played here before. */
  onPlay: (fresh: boolean) => void;
  /** Called when the page has settled, which is a good time to fetch the game. */
  onNear: () => void;
};

/** The welcome page. It is made of the game's own pieces, so all of it changes with the art style. */
export default function Landing({ onPlay, onNear }: LandingProps) {
  const [style, setStyle] = useState<StyleId>('bricks');
  const [known, setKnown] = useState(false);
  const [boxes, setBoxes] = useState(0);
  const near = useRef(onNear);

  useEffect(() => {
    if ('skip' in document.documentElement.dataset) return; // this page is about to make way for the game
    const chosen = STYLES.find(({ id }) => id === document.documentElement.dataset.style);
    if (chosen) setStyle(chosen.id);
    try {
      setKnown(!!(localStorage.getItem('sudoku.game') ?? localStorage.getItem('sudoku.path')));
    } catch {
      // Storage can be blocked. Then everyone is new.
    }
    const timer = setTimeout(near.current, 1500);
    return () => clearTimeout(timer);
  }, []);

  function pick(id: StyleId) {
    document.documentElement.dataset.style = id;
    setStyle(id);
  }
  const wall = useMemo(() => <Wall style={style} />, [style]);
  const button = <button className="btn main welcome-play" onClick={() => onPlay(!known)}>{known ? 'Continue playing' : 'Play now'}</button>;

  return (
    <div id="welcome" className={`s-${style}`}>
      {wall}
      <main>
        <section className="hero">
          <div className="hero-words">
            <h1 className="hero-title"><span className="sr">Sudoku</span><Bricks key={style} text="Sudoku" tone="lit" burst /></h1>
            <p className="lede">Every level looks and sounds different from the last.</p>
            <p className="rule">Fill every row, column and 3x3 box with the numbers 1 to 9, using each one once.</p>
            <div className="hero-play">{button}<p>Free, with no account needed</p></div>
          </div>
          <div className="hero-board">
            <Guide cheer={boxes} />
            <Demo onBox={() => setBoxes((n) => n + 1)} />
          </div>
        </section>

        <section className="looks">
          <h2>Nine worlds to play in</h2>
          <p>The art, the sounds and Masu change with every level. Pick one to see this page in it.</p>
          <Styles style={style} onPick={pick} />
        </section>

        <section className="plates">
          <article className="plate">
            <div className="plate-show"><Path /></div>
            <h2>{PATH.length} levels</h2>
            <p>{CHAPTERS.length} chapters, from {CHAPTERS[0].name} to {CHAPTERS.at(-1)!.name}. None of them needs a guess, and each has three stars to win.</p>
          </article>
          <article className="plate">
            <div className="plate-show hinting">
              <p className="bubble">This is the last empty spot in this 3x3 box. The only number missing there is 7.</p>
              <Masu move="tell" />
            </div>
            <h2>Hints that teach</h2>
            <p>Masu points at a box and explains why only one number fits. You get {HINTS} free hints for each puzzle.</p>
          </article>
          <article className="plate">
            <div className="plate-show social" aria-hidden="true">
              <p className="run-days"><Flame days={5} /><b>5-day streak</b></p>
              <ol className="week">{[...'MTWTFSS'].map((day, i) => <li key={i} className={i < 5 ? `on${i === 4 ? ' now' : ''}` : undefined}>{day}</li>)}</ol>
            </div>
            <h2>A new puzzle every day</h2>
            <p>Everyone gets the same one. Come back each day to keep your streak going.</p>
          </article>
          <article className="plate">
            <div className="plate-show"><Race /></div>
            <h2>Race your friends</h2>
            <p>Finish a level and send the link. Your friend races a replay of your game, and neither of you needs an account.</p>
          </article>
        </section>

        <footer>
          <Masu move="hop" />
          {button}
          <p><a href="/privacy">Privacy</a></p>
        </footer>
      </main>
    </div>
  );
}

/** The first stretch of the path, in the style of each level. */
function Path() {
  return (
    <div className="path-show" aria-hidden="true">
      {PATH.slice(0, 5).map(({ level, style }) => (
        <span key={level} className={`step ${level < 4 ? 'done' : level === 4 ? 'next' : ''}`} data-style={style}><span className="face">{level}</span></span>
      ))}
    </div>
  );
}
