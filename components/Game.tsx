'use client';

import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode,
} from 'react';
import { CELLS, DIGITS, LEVELS, PEERS, UNITS, col, makePuzzle, row } from '@/lib/sudoku';
import { play, setMuted, startSound } from '@/lib/sound';

type Moment = [values: number[], notes: number[]];
/** Short names keep the copy in localStorage small. */
type GameState = {
  l: number; // level
  g: number[]; // given numbers
  sol: number[]; // solution
  v: number[]; // current values
  n: number[]; // pencil notes, one bit per digit
  u: Moment[]; // undo history
  t: number; // seconds played
  m: number; // mistakes
};
type Effect = { id: number; from: number; cells: Set<number> };
/** A brick on its way from the number pad (the `from` rectangle) to box `i`. */
type Flight = { id: number; i: number; from: DOMRect; dragged: boolean };
type Drag = {
  brick: HTMLElement; startX: number; startY: number; home: DOMRect; boxes: DOMRect[];
  lift: number; moved: boolean; target: number | null;
};

const FLIGHT_MS = 480;
const DROP_MS = 260; // a dragged brick is already there, so it only has to settle
const NUDGE_MS = 10_000;
const BOXES = UNITS.slice(18); // the nine 3x3 boxes
const wantsCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const GAME_KEY = 'sudoku.game';
const BEST_KEY = 'sudoku.best';
const MUTE_KEY = 'sudoku.muted';
const TIP_KEY = 'sudoku.dragged';

function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}
function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private windows can refuse storage. The game still works without it.
  }
}

function clock(total: number) {
  const h = Math.floor(total / 3600), m = Math.floor(total / 60) % 60;
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
const isRight = (game: GameState, i: number) => game.v[i] === game.sol[i];
const isSolved = (game: GameState) => game.v.every((d, i) => d === game.sol[i]);
const newGame = (l: number, g: number[], sol: number[]): GameState => ({
  l, g, sol, v: g.slice(), n: Array(81).fill(0), u: [], t: 0, m: 0,
});

function Icon({ d }: { d: string }) {
  return <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
}

function Dialog({ id, open, onClose, children }: { id: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);
  return <dialog id={id} ref={ref} onClose={onClose} aria-labelledby={`${id}-title`}>{children}</dialog>;
}

export default function Game() {
  const [game, setGame] = useState<GameState | null>(null);
  const [selected, setSelected] = useState(0);
  const [noting, setNoting] = useState(false);
  const [paused, setPaused] = useState(false);
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<'menu' | 'won' | null>(null);
  const [best, setBest] = useState<Record<string, number>>({});
  const [winText, setWinText] = useState('');
  const [toast, setToast] = useState('');
  const [status, setStatus] = useState('');
  const [effect, setEffect] = useState<Effect | null>(null);
  const [canFull, setCanFull] = useState(true);
  const [quiet, setQuiet] = useState(false);
  const [activity, setActivity] = useState(0); // counts clicks, taps and key presses
  const [nudge, setNudge] = useState<number | null>(null); // an empty box that glows when nothing happens
  const [tip, setTip] = useState<'show' | 'done' | null>(null); // shown until the first drag
  const app = useRef<HTMLDivElement>(null);
  const red = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const pad = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const drag = useRef<Drag | null>(null);
  const cellAt = (i: number) => board.current?.querySelector<HTMLElement>(`[data-i="${i}"]`);
  const skipClick = useRef(false);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [held, setHeld] = useState<number | null>(null); // a lifted number waiting for a box
  const [dragging, setDragging] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null); // box under the dragged brick

  const solved = !!game && isSolved(game);
  const locked = !game || busy || paused || solved;

  /* ---------- starting and saving ---------- */
  const begin = useCallback((next: GameState) => {
    setGame(next);
    setSelected(Math.max(0, next.v.indexOf(0)));
    setNoting(false);
    setPaused(false);
    setStarted(false);
    setEffect(null);
    setFlight(null);
    setHeld(null);
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  useEffect(() => {
    // Puzzles are random and saves live in the browser, so this runs after the server HTML has loaded.
    setBest(load(BEST_KEY) ?? {});
    setTip(load(TIP_KEY) ? null : 'show');
    setCanFull('requestFullscreen' in document.documentElement);
    const saved = load<GameState>(GAME_KEY);
    if (saved?.sol?.length === 81 && saved.v?.length === 81 && !isSolved(saved)) return begin(saved);
    const { given, solution } = makePuzzle(0);
    begin(newGame(0, given, solution));
  }, [begin]);

  useEffect(() => {
    const saved = load<boolean>(MUTE_KEY) === true;
    setMuted(saved);
    setQuiet(saved);
    return startSound();
  }, []);

  function toggleSound() {
    setMuted(!quiet);
    store(MUTE_KEY, !quiet);
    setQuiet(!quiet);
    if (quiet) play('fit', { digit: 5 });
  }

  useEffect(() => {
    if (game) store(GAME_KEY, game);
  }, [game]);

  const running = started && !locked && dialog !== 'menu';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (!document.hidden) setGame((g) => g && { ...g, t: g.t + 1 });
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 1900);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!effect) return;
    const timer = setTimeout(() => setEffect(null), 1500);
    return () => clearTimeout(timer);
  }, [effect]);

  useEffect(() => {
    if (!solved) return;
    const timer = setTimeout(() => setDialog((d) => d ?? 'won'), 1500);
    return () => clearTimeout(timer);
  }, [solved]);

  useEffect(() => {
    const bump = () => setActivity((n) => n + 1);
    addEventListener('pointerdown', bump, true);
    addEventListener('keydown', bump, true);
    return () => {
      removeEventListener('pointerdown', bump, true);
      removeEventListener('keydown', bump, true);
    };
  }, []);

  const values = game?.v; // keeps its identity while the clock ticks
  const idle = !locked && !dialog && dragging === null;
  useEffect(() => {
    setNudge(null);
    if (!idle || !values) return;
    const timer = setTimeout(() => {
      const empty = CELLS.filter((i) => !values[i]);
      setNudge(empty[Math.floor(Math.random() * empty.length)] ?? null);
    }, NUDGE_MS);
    return () => clearTimeout(timer);
  }, [activity, idle, values]);

  function start(level: number) {
    if (busy) return;
    play('level');
    setDialog(null);
    setBusy(true);
    setToast('Setting up a new puzzle');
    setTimeout(() => {
      const { given, solution } = makePuzzle(level);
      begin(newGame(level, given, solution));
      setBusy(false);
      setToast('');
    }, 60);
  }

  /* ---------- moves ---------- */
  function shake() {
    if (!wantsCalm())
      app.current?.animate(
        [0, -7, 7, -5, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 420, id: 'shake' },
      );
    red.current?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0 }], { duration: 600, easing: 'ease-out' });
    navigator.vibrate?.([60, 40, 60]);
  }

  const withHistory = (g: GameState): GameState => ({ ...g, v: g.v.slice(), n: g.n.slice(), u: [...g.u.slice(-149), [g.v, g.n]] });

  /** Sends a brick from the pad to its box, then runs `land`. */
  function fly(i: number, d: number, dropped: DOMRect | undefined, land: () => void) {
    if (!dropped && held === null) play('pick', { digit: d }); // a held or dragged brick was picked up earlier
    const source = pad.current?.children[d - 1]?.firstElementChild;
    if (wantsCalm() || !source) return land();
    const id = ++nextId.current;
    setFlight({ id, i, from: dropped ?? source.getBoundingClientRect(), dragged: !!dropped });
    const time = dropped ? DROP_MS : FLIGHT_MS;
    // A fresh brick fades into the space the flying one left.
    source.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], { duration: time });
    timers.current.push(
      setTimeout(() => {
        setFlight((f) => (f?.id === id ? null : f));
        land();
      }, time),
    );
  }

  useLayoutEffect(() => {
    if (!flight) return;
    const brick = board.current?.querySelector(`[data-i="${flight.i}"] .brick`);
    if (!brick) return;
    const to = brick.getBoundingClientRect(), { from } = flight;
    const x = from.left + from.width / 2 - to.left - to.width / 2;
    const y = from.top + from.height / 2 - to.top - to.height / 2;
    const size = Math.min(1.8, Math.max(0.6, from.width / to.width));
    const side = to.width * (x < 0 ? -0.16 : 0.16); // it touches down slightly to the side, then slides home
    const high = `0 ${to.height * 0.4}px ${to.height * 0.35}px #04182880`;
    const low = `0 ${to.height * 0.08}px ${to.height * 0.08}px #04182880`;
    const start = `translate(${x}px,${y}px) scale(${size})`;
    const above = { transform: `translate(${side}px,${-to.height * 0.22}px) scale(1.06)`, boxShadow: high, easing: 'ease-in-out' };
    const down = { transform: `translate(${side}px,0)`, boxShadow: low, easing: 'ease-out' };
    const animation = brick.animate(
      flight.dragged
        ? [{ transform: start, boxShadow: high, easing: 'ease-in-out' }, { ...down, offset: 0.55 }, { transform: 'none' }]
        : [
            { transform: start, boxShadow: low, easing: 'ease-out' },
            { transform: `translate(${x}px,${y - to.height * 0.16}px) scale(${size})`, boxShadow: high, offset: 0.16, easing: 'cubic-bezier(.45,0,.3,1)' },
            { ...above, offset: 0.68 },
            { ...down, offset: 0.85 },
            { transform: 'none' },
          ],
      { duration: flight.dragged ? DROP_MS : FLIGHT_MS, id: 'flight' },
    );
    return () => animation.cancel();
  }, [flight]);

  /** Puts `d` in box `i`. Returns true if a brick was placed. */
  function enter(d: number, i = selected, dropped?: DOMRect): boolean {
    if (locked) return false;
    setStarted(true);
    if (isRight(game, i)) {
      setToast('That box is already filled. Pick an empty one.');
      return false;
    }
    if (noting && game.v[i]) {
      setToast('Erase the red number first.');
      return false;
    }
    if (!noting && game.v[i] === d) {
      if (!dropped) erase();
      return false;
    }

    const next = withHistory(game);
    if (noting) {
      next.n[i] ^= 1 << d;
      setGame(next);
      return false;
    }
    next.v[i] = d;
    if (d !== game.sol[i]) {
      next.m++;
      setGame(next);
      fly(i, d, dropped, () => {
        setStatus(`${d} is wrong here`);
        play('wrong');
        shake();
      });
      return true;
    }
    next.n[i] = 0;
    for (const j of PEERS[i]) next.n[j] &= ~(1 << d);
    setGame(next);

    const finished = UNITS.filter((unit) => unit.includes(i) && unit.every((j) => isRight(next, j)));
    const won = isSolved(next);
    if (won) recordWin(next);
    fly(i, d, dropped, () => {
      play('fit', { digit: d });
      if (!finished.length) return;
      play('line', { lines: won ? 3 : finished.length });
      setEffect({ id: ++nextId.current, from: i, cells: new Set(won ? CELLS : finished.flat()) });
      setStatus(finished.length > 1 ? `${finished.length} lines complete` : 'Line complete');
    });
    return true;
  }

  function recordWin({ l, t }: GameState) {
    const { name } = LEVELS[l];
    const old = best[name];
    if (old && t >= old) return setWinText(`Your best ${name} time is ${clock(old)}.`);
    setWinText(old ? `New best time for ${name}. The old one was ${clock(old)}.` : `That is your first ${name} time to beat.`);
    const times = { ...best, [name]: t };
    setBest(times);
    store(BEST_KEY, times);
  }

  function erase() {
    if (locked || isRight(game, selected) || !(game.v[selected] || game.n[selected])) return;
    const next = withHistory(game);
    next.v[selected] = 0;
    next.n[selected] = 0;
    setGame(next);
  }

  function undo() {
    if (locked) return;
    const last = game.u.at(-1);
    if (!last) return setToast('Nothing to undo yet.');
    setGame({ ...game, v: last[0], n: last[1], u: game.u.slice(0, -1) });
  }

  function togglePause() {
    if (game && !busy && !solved) setPaused(!paused);
  }

  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setToast('Full screen is blocked here. Open the game in its own tab.');
    }
  }

  /* ---------- picking bricks up ---------- */
  function tapNumber(d: number) {
    if (skipClick.current || locked) return;
    if (held === d) return setHeld(null);
    // With a filled box selected, the number lifts and waits for you to tap the box it belongs in.
    if (held !== null || isRight(game, selected)) {
      play('pick', { digit: d });
      return setHeld(d);
    }
    enter(d);
  }

  function tapBox(i: number) {
    if (busy) return;
    setSelected(i);
    setStarted(true);
    if (held === null || !game || isRight(game, i)) return;
    if (game.v[i] !== held) enter(held, i);
    setHeld(null);
  }

  function dragStart(e: ReactPointerEvent<HTMLButtonElement>) {
    if (locked || e.button || !board.current) return;
    const brick = e.currentTarget.firstElementChild as HTMLElement;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      brick, startX: e.clientX, startY: e.clientY, home: e.currentTarget.getBoundingClientRect(),
      boxes: CELLS.map((i) => cellAt(i)!.getBoundingClientRect()),
      lift: e.pointerType === 'touch' ? 56 : 0, // keeps the brick visible above a finger
      moved: false, target: null,
    };
  }

  /** The box at a point, or the closest one if the point is only just outside it. */
  function boxAt(boxes: DOMRect[], x: number, y: number): number | null {
    let closest: number | null = null, shortest = boxes[0].width * 0.45;
    boxes.forEach((r, i) => {
      const away = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (away < shortest) [closest, shortest] = [i, away];
    });
    return closest;
  }

  function dragMove(e: ReactPointerEvent, d: number) {
    const g = drag.current;
    if (!g) return;
    if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < 5) return;
    if (!g.moved) {
      g.moved = true;
      g.brick.getAnimations().forEach((animation) => animation.cancel());
      setHeld(null);
      setDragging(d);
      play('pick', { digit: d });
    }
    // The brick centres itself on the pointer, so what you point at is where it goes.
    const x = e.clientX, y = e.clientY - g.lift, { home, boxes } = g;
    const size = (boxes[0].width * 1.08) / home.width;
    g.brick.style.transform = `translate(${x - home.left - home.width / 2}px,${y - home.top - home.height / 2}px) scale(${size})`;
    g.target = boxAt(boxes, x, y);
    setTarget(g.target);
  }

  function dragEnd(d: number, cancelled = false) {
    const g = drag.current;
    drag.current = null;
    if (!g?.moved) return;
    skipClick.current = true; // the browser sends a click after a drag
    setTimeout(() => (skipClick.current = false));
    const dropped = g.brick.getBoundingClientRect(), lifted = g.brick.style.transform;
    g.brick.style.transform = '';
    setTarget(null);
    if (g.target !== null && !cancelled) {
      setSelected(g.target);
      if (tip === 'show') {
        setTip('done'); // keeps its space, so nothing jumps
        store(TIP_KEY, true);
      }
      if (enter(d, g.target, dropped)) return setDragging(null);
    }
    const back = g.brick.animate([{ transform: lifted }, { transform: 'none' }], { duration: wantsCalm() ? 0 : 240, easing: 'ease-out' });
    back.onfinish = back.oncancel = () => setDragging(null);
  }

  /* ---------- keyboard ---------- */
  function onKey(e: KeyboardEvent) {
    if (dialog || !game) return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === 'z') {
      e.preventDefault();
      return undo();
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (key === 'f' && canFull) return void toggleFull();
    if (key === 'p') return togglePause();
    if (key === 'escape') return setHeld(null);
    if (paused || busy) return;
    const step = { arrowup: [8, 0], arrowdown: [1, 0], arrowleft: [0, 8], arrowright: [0, 1] }[key];
    if (step) {
      e.preventDefault();
      const next = ((row(selected) + step[0]) % 9) * 9 + ((col(selected) + step[1]) % 9);
      setSelected(next);
      cellAt(next)?.focus({ preventScroll: true });
    } else if (/^[1-9]$/.test(key)) enter(+key);
    else if (['backspace', 'delete', '0'].includes(key)) {
      e.preventDefault();
      erase();
    } else if (key === 'n') setNoting(!noting);
    else if (key === 'u') undo();
    else if (key === 'm') toggleSound();
  }
  const keyHandler = useRef(onKey);
  useEffect(() => {
    keyHandler.current = onKey;
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keyHandler.current(e);
    addEventListener('keydown', listen);
    return () => removeEventListener('keydown', listen);
  }, []);

  /* ---------- drawing ---------- */
  // Colours wait for a flying brick to land.
  const airborne = flight?.i;
  const lit = useMemo(
    () => new Set(game ? UNITS.filter((unit) => unit.every((i) => i !== airborne && isRight(game, i))).flat() : []),
    [game, airborne],
  );
  const chosen = game?.v[selected] ?? 0;
  const nextLevel = Math.min((game?.l ?? 0) + 1, LEVELS.length - 1);

  function cell(i: number) {
    const d = game?.v[i] ?? 0, notes = game?.n[i] ?? 0;
    const bad = !!game && d > 0 && !isRight(game, i);
    const flying = i === airborne;
    const hopping = !!effect?.cells.has(i);
    const names = ['c'];
    if (game?.g[i]) names.push('given');
    if (bad && !flying) names.push('bad');
    if (flying) names.push('flying');
    if (i === target) names.push('target');
    if (i === nudge) names.push('nudge');
    if (lit.has(i)) names.push('lit');
    if (game && i === selected) names.push('sel');
    else if (game) {
      if (PEERS[selected].includes(i)) names.push('peer');
      if (d > 0 && d === chosen && !bad) names.push('same');
    }
    const wave = hopping
      ? ({ '--d': `${Math.max(Math.abs(row(i) - row(effect!.from)), Math.abs(col(i) - col(effect!.from))) * 55}ms` } as CSSProperties)
      : undefined;
    const label = d ? `${d}${bad ? ', wrong' : game?.g[i] ? ', given' : ''}` : 'empty';
    return (
      <button
        key={i}
        className={names.join(' ')}
        data-i={i}
        tabIndex={i === selected ? 0 : -1}
        aria-label={`Row ${row(i) + 1}, column ${col(i) + 1}, ${label}`}
        aria-current={i === selected || undefined}
        onClick={() => tapBox(i)}
      >
        {d > 0 && (
          <span key={hopping ? `hop${effect!.id}` : 'brick'} className={hopping ? 'brick hop' : 'brick'} style={wave}>{d}</span>
        )}
        {!d && notes > 0 && (
          <div className="n">
            {DIGITS.map((x) => <span key={x} className={x === chosen ? 'hi' : undefined}>{(notes >> x) & 1 ? x : ''}</span>)}
          </div>
        )}
      </button>
    );
  }

  return (
    <>
      <main id="app" ref={app}>
        <header>
          <h1>Sudoku</h1>
          <button id="sound" className="ic" aria-label="Sound" aria-pressed={!quiet} title="Sound (M)" onClick={toggleSound}>
            <Icon d={quiet ? 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6' : 'M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12'} />
          </button>
          <button id="new" onClick={() => !busy && setDialog('menu')}>New game</button>
          <button id="pause" className="ic" aria-label={paused ? 'Resume' : 'Pause'} onClick={togglePause}><Icon d="M8 5v14M16 5v14" /></button>
          {canFull && (
            <button id="full" className="ic" aria-label="Full screen" title="Full screen (F)" onClick={toggleFull}>
              <Icon d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
            </button>
          )}
        </header>
        <div id="stats">
          <b id="time">{clock(game?.t ?? 0)}</b>
          <span id="lvl">{LEVELS[game?.l ?? 0].name}</span>
          <span id="mist">{game?.m === 1 ? '1 mistake' : `${game?.m ?? 0} mistakes`}</span>
          {tip && <p id="tip" className={tip}>Drag a number onto a box, or pick a box and then a number.</p>}
        </div>
        <div id="frame">
          <div id="board" className={dragging !== null || paused ? 'still' : undefined} ref={board} role="group" aria-label="Sudoku board" inert={paused}>
            {BOXES.map((cells, b) => (
              <div
                key={b}
                className={`tray${b % 2 ? ' alt' : ''}${airborne !== undefined && cells.includes(airborne) ? ' up' : ''}`}
              >
                {cells.map(cell)}
              </div>
            ))}
          </div>
          {paused && (
            <div id="cover">Paused<button className="main" id="resume" autoFocus onClick={togglePause}>Resume</button></div>
          )}
        </div>
        <div id="side" className={dragging !== null ? 'dragging' : undefined}>
          <div id="tools">
            <button id="undo" onClick={undo}><Icon d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4" /><span>Undo</span></button>
            <button id="erase" onClick={erase}><Icon d="M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4" /><span>Erase</span></button>
            <button id="notes" aria-pressed={noting} onClick={() => setNoting(!noting)}><Icon d="M5 19l1-4L16 5l3 3L9 18z" /><span>Notes</span></button>
          </div>
          <div id="pad" ref={pad}>
            {DIGITS.map((d) => {
              const left = 9 - (game ? CELLS.filter((i) => game.v[i] === d && isRight(game, i)).length : 0);
              return (
                <button
                  key={d}
                  data-d={d}
                  className={d === dragging ? 'drag' : d === held ? 'held' : undefined}
                  disabled={!left}
                  aria-label={`${d}, ${left} left`}
                  aria-pressed={d === held}
                  onClick={() => tapNumber(d)}
                  onPointerDown={dragStart}
                  onPointerMove={(e) => dragMove(e, d)}
                  onPointerUp={() => dragEnd(d)}
                  onPointerCancel={() => dragEnd(d, true)}
                >
                  <span className="brick">{d}<small>{left || '✓'}</small></span>
                </button>
              );
            })}
          </div>
        </div>
      </main>
      <div id="red" ref={red} />
      <div id="toast" className={toast ? 'on' : undefined}>{toast}</div>
      <div className="sr" aria-live="polite">{status}</div>

      <Dialog id="menu" open={dialog === 'menu'} onClose={() => setDialog((d) => (d === 'menu' ? null : d))}>
        <h2 id="menu-title">New game</h2>
        <p>Pick a level. This replaces the puzzle you have open.</p>
        <div id="levels">
          {LEVELS.map(({ name, about }, l) => (
            <button key={name} data-l={l} aria-current={l === game?.l || undefined} onClick={() => start(l)}>
              <b>{name}</b><small>{about}</small><i>{best[name] !== undefined && `Best ${clock(best[name])}`}</i>
            </button>
          ))}
        </div>
        <div className="row">
          <button
            id="again"
            onClick={() => {
              setDialog(null);
              if (game) begin(newGame(game.l, game.g, game.sol));
            }}
          >
            Restart this puzzle
          </button>
          <button id="cancel" onClick={() => setDialog(null)}>{solved ? 'Close' : 'Keep playing'}</button>
        </div>
      </Dialog>

      <Dialog id="won" open={dialog === 'won'} onClose={() => setDialog((d) => (d === 'won' ? null : d))}>
        <h2 id="won-title">Solved!</h2>
        <p>{winText}</p>
        <dl>
          <div><dt>Time</dt><dd>{clock(game?.t ?? 0)}</dd></div>
          <div><dt>Mistakes</dt><dd>{game?.m ?? 0}</dd></div>
        </dl>
        <button className="main" id="next" onClick={() => start(nextLevel)}>
          {nextLevel === game?.l ? `Play ${LEVELS[nextLevel].name} again` : `Next level: ${LEVELS[nextLevel].name}`}
        </button>
        <div className="row">
          <button id="see" onClick={() => setDialog(null)}>See board</button>
          <button id="choose" onClick={() => setDialog('menu')}>Pick a level</button>
        </div>
      </Dialog>
    </>
  );
}
