'use client';

import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode,
} from 'react';
import '@fontsource/zilla-slab/latin-400.css';
import '@fontsource/fredoka/latin-400.css';
import '@fontsource/patrick-hand/latin-400.css';
import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/quicksand/latin-400.css';
import '@fontsource/cinzel/latin-400.css';
import '@fontsource/tilt-neon/latin-400.css';
import '@fontsource/sedgwick-ave-display/latin-400.css';
import '@fontsource/rubik-wet-paint/latin-400.css';
import Wall from './Wall';
import { CELLS, DIGITS, LEVELS, PEERS, UNITS, col, makePuzzle, row, solve } from '@/lib/sudoku';
import { CHAPTERS, LIVES, MISTAKES_FOR_STAR, PATH, STYLES, starsFor, type LevelResult, type StyleId } from '@/lib/levels';
import { play, setMuted, setSoundStyle, startSound } from '@/lib/sound';

type Moment = [values: number[], notes: number[]];
/** Short names keep the copy in localStorage small. */
type GameState = {
  l: number; // difficulty, for free play
  p?: number; // level on the path, from 1. Free play has none
  s?: StyleId; // art style of a free-play game
  g: number[]; // given numbers
  sol: number[]; // solution
  v: number[]; // current values
  n: number[]; // pencil notes, one bit per digit
  u: Moment[]; // undo history
  t: number; // seconds played
  m: number; // mistakes, which undo doesn't take back
};
type GameProps = {
  /** Called when a path level opens. `resumed` is true if it was already under way before the page loaded. */
  onLevelStart?: (level: number, options: { resumed: boolean }) => void;
  /** Called once when a path level is solved. Text it returns is shown in the win dialog. */
  onLevelComplete?: (result: LevelResult) => void | Promise<string | null | void>;
  /** Extra header buttons. */
  children?: ReactNode;
};
/** Finished path levels: stars and best time. */
type Progress = Record<number, { s: number; t: number }>;
type Effect = { id: number; from: number; cells: Set<number> };
/** A brick on its way from the number pad (the `from` rectangle) to box `i`. */
type Flight = { id: number; i: number; from: DOMRect; dragged: boolean };
/** A brick that has just touched down in box `i`. */
type Landing = { id: number; i: number };
type Drag = {
  brick: HTMLElement; startX: number; startY: number; home: DOMRect; boxes: DOMRect[];
  lift: number; moved: boolean; target: number | null;
};

const FLIGHT_MS = 420;
const LOST_MS = 1300; // time to see the last mistake before the window opens
const LANDING_MS = 1100; // the longest landing in globals.css
const DROP_MS = 150; // a dragged brick is already there, so it only has to settle
const NUDGE_MS = 10_000;
const BOXES = UNITS.slice(18); // the nine 3x3 boxes
const wantsCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const GAME_KEY = 'sudoku.game';
const BEST_KEY = 'sudoku.best';
const MUTE_KEY = 'sudoku.muted';
const TIP_KEY = 'sudoku.dragged';
const PATH_KEY = 'sudoku.path';
const STYLE_KEY = 'sudoku.style';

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
const newGame = (l: number, g: number[], sol: number[], p?: number, s?: StyleId): GameState => ({
  l, p, s, g, sol, v: g.slice(), n: Array(81).fill(0), u: [], t: 0, m: 0,
});
const newLevel = (level: number) => {
  const given = [...PATH[level - 1].given].map(Number);
  return newGame(0, given, solve(given, 1).solution, level);
};
const styleOf = (game: GameState | null): StyleId => (game?.p ? PATH[game.p - 1].style : game?.s) ?? 'bricks';
const styleName = (id: StyleId) => STYLES.find((style) => style.id === id)!.name;
/** Text that changes size with the art style would shift the layout, so this runs before the browser paints. */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function Icon({ d }: { d: string }) {
  return <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
}

function Stars({ count }: { count: number }) {
  return (
    <span className="stars" role="img" aria-label={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <svg key={n} viewBox="0 0 24 24" className={n <= count ? 'on' : undefined} aria-hidden="true">
          <path d="M12 2.5l2.9 6.1 6.7.9-4.9 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.4 9.5l6.7-.9z" />
        </svg>
      ))}
    </span>
  );
}

/** The bits that scatter when a brick lands. Each style in globals.css turns them into its own material. */
const BITS = Array.from({ length: 12 }, (_, i) => {
  const turn = (i + (i % 2) * 0.35) / 12, angle = turn * 2 * Math.PI;
  return { '--x': Math.cos(angle).toFixed(3), '--y': Math.sin(angle).toFixed(3), '--a': `${(turn * 360).toFixed()}deg`, '--r': ((i * 7) % 12) / 11 } as CSSProperties;
});

/** Two trays for a card in the Styles window. Between them they show every kind of tile. */
const SAMPLE: [digit: number, kind: string][][] = [
  [[7, 'lit'], [2, 'lit'], [5, 'lit'], [1, 'given'], [0, ''], [8, ''], [0, 'peer'], [4, 'given'], [6, 'given']],
  [[3, 'given'], [9, 'same'], [0, ''], [0, ''], [5, 'given'], [1, ''], [8, 'given'], [2, 'sel'], [0, 'peer']],
];

function StyleCard({ id, name, chosen, onPick }: { id: StyleId; name: string; chosen: boolean; onPick: () => void }) {
  return (
    <button className={`card s-${id}`} data-style={id} aria-pressed={chosen} aria-label={name} autoFocus={chosen} onClick={onPick}>
      <Wall style={id} still />
      <span className="mini" aria-hidden="true">
        <span className="trays">
          <span className="pair">
            {SAMPLE.map((cells, t) => (
              <span key={t} className={t ? 'tray alt' : 'tray'}>
                {cells.map(([digit, kind], i) => (
                  <span key={i} className={`c ${kind}`}>{digit > 0 && <span className="brick">{digit}</span>}</span>
                ))}
              </span>
            ))}
          </span>
        </span>
      </span>
      <span className="name">{name}</span>
    </button>
  );
}

function Dialog({ id, open, onClose, children }: { id: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);
  return <dialog id={id} ref={ref} onClose={onClose} aria-labelledby={`${id}-title`}>{children}</dialog>;
}

export default function Game({ onLevelStart, onLevelComplete, children }: GameProps) {
  const [game, setGame] = useState<GameState | null>(null);
  const [selected, setSelected] = useState(0);
  const [noting, setNoting] = useState(false);
  const [paused, setPaused] = useState(false);
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<'menu' | 'styles' | 'won' | 'lost' | null>(null);
  const [best, setBest] = useState<Record<string, number>>({});
  const [progress, setProgress] = useState<Progress>({});
  const [styleChoice, setStyleChoice] = useState<StyleId | null>(null); // null follows the level
  const [winText, setWinText] = useState('');
  const [winNote, setWinNote] = useState(''); // what onLevelComplete answered
  const [won, setWon] = useState(0); // stars for the level just solved
  const [toast, setToast] = useState('');
  const [status, setStatus] = useState('');
  const [effect, setEffect] = useState<Effect | null>(null);
  const [landings, setLandings] = useState<Landing[]>([]);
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
  const lives = Math.max(0, LIVES - (game?.m ?? 0));
  const lost = !!game && !solved && !lives;
  const locked = !game || busy || paused || solved || lost;
  const style = styleChoice ?? styleOf(game);
  const open = Math.min(PATH.length, Math.max(0, ...Object.keys(progress).map(Number)) + 1); // the furthest level you can play
  const callbacks = useRef({ onLevelStart, onLevelComplete });
  const round = useRef(0); // tells a late answer that its game is over
  useEffect(() => {
    callbacks.current = { onLevelStart, onLevelComplete };
  });

  useBeforePaint(() => {
    // The style lives on the page itself, so dialogs and anything else on the page can use its colours.
    document.documentElement.dataset.style = style;
    setSoundStyle(style);
    const page = getComputedStyle(document.documentElement).getPropertyValue('--page').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', page);
  }, [style]);

  /* ---------- starting and saving ---------- */
  const begin = useCallback((next: GameState, resumed = false) => {
    round.current++;
    setWinNote('');
    if (next.p) callbacks.current.onLevelStart?.(next.p, { resumed });
    setGame(next);
    setSelected(Math.max(0, next.v.indexOf(0)));
    setNoting(false);
    setPaused(false);
    setStarted(false);
    setEffect(null);
    setLandings([]);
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
    const path = load<Progress>(PATH_KEY);
    setProgress(path ?? {});
    const choice = load<StyleId>(STYLE_KEY);
    if (STYLES.some(({ id }) => id === choice)) setStyleChoice(choice);
    if (saved?.sol?.length === 81 && saved.v?.length === 81 && !isSolved(saved) && (!saved.p || PATH[saved.p - 1]?.given === saved.g.join(''))) {
      begin(saved, true);
      if (!path && !saved.p) setDialog('menu'); // a game from before there were levels
      return;
    }
    const done = Math.max(0, ...Object.keys(path ?? {}).map(Number));
    begin(newLevel(Math.min(PATH.length, done + 1)));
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

  const running = started && !locked && dialog !== 'menu' && dialog !== 'styles';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (!document.hidden && !document.querySelector('dialog[open]')) setGame((g) => g && { ...g, t: g.t + 1 });
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 1500 + toast.length * 35);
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
    if (!lost) return;
    const timer = setTimeout(() => {
      play('lost');
      setDialog('lost');
    }, LOST_MS);
    return () => clearTimeout(timer);
  }, [lost]);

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

  function startLevel(level: number) {
    if (busy || level > open) return;
    setSoundStyle(styleChoice ?? PATH[level - 1].style); // the new level's fanfare uses its own instruments
    play('level');
    setDialog(null);
    begin(newLevel(level));
  }

  function pickStyle(next: StyleId | null) {
    setDialog(null);
    setStyleChoice(next);
    store(STYLE_KEY, next);
    setSoundStyle(next ?? styleOf(game));
    play('intro');
  }

  /** The same puzzle from the beginning, with a fresh clock and all lives. */
  function restart() {
    setDialog(null);
    if (game) begin(newGame(game.l, game.g, game.sol, game.p, game.s));
  }

  /** Free play: a random puzzle at a chosen difficulty. */
  function start(level: number) {
    if (busy) return;
    const others = STYLES.filter(({ id }) => id !== style), look = others[Math.floor(Math.random() * others.length)].id;
    setSoundStyle(styleChoice ?? look);
    play('level');
    setDialog(null);
    setBusy(true);
    setToast('Setting up a new puzzle');
    setTimeout(() => {
      const { given, solution } = makePuzzle(level);
      begin(newGame(level, given, solution, undefined, look));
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

  /** The brick settles into box `i` in the way of its art style. */
  function settle(i: number) {
    if (wantsCalm()) return;
    const id = ++nextId.current;
    setLandings((all) => [...all.filter((landing) => landing.i !== i), { id, i }]);
    timers.current.push(setTimeout(() => setLandings((all) => all.filter((landing) => landing.id !== id)), LANDING_MS));
  }

  useLayoutEffect(() => {
    if (!flight) return;
    const brick = board.current?.querySelector(`[data-i="${flight.i}"] .brick`);
    if (!brick) return;
    const to = brick.getBoundingClientRect(), { from } = flight;
    const x = from.left + from.width / 2 - to.left - to.width / 2;
    const y = from.top + from.height / 2 - to.top - to.height / 2;
    const size = Math.min(1.8, Math.max(0.6, from.width / to.width));
    const high = `0 ${to.height * 0.4}px ${to.height * 0.35}px #04182880`;
    const low = `0 ${to.height * 0.08}px ${to.height * 0.08}px #04182880`;
    const start = `translate(${x}px,${y}px) scale(${size})`;
    const down = { transform: 'none', boxShadow: low }; // `settle` takes over from here
    const animation = brick.animate(
      flight.dragged
        ? [{ transform: start, boxShadow: high, easing: 'ease-in' }, down]
        : [
            { transform: start, boxShadow: low, easing: 'ease-out' },
            { transform: `translate(${x}px,${y - to.height * 0.16}px) scale(${size})`, boxShadow: high, offset: 0.18, easing: 'cubic-bezier(.45,0,.3,1)' },
            { transform: `translateY(${-to.height * 0.3}px) scale(1.1)`, boxShadow: high, offset: 0.8, easing: 'ease-in' },
            down,
          ],
      { duration: flight.dragged ? DROP_MS : FLIGHT_MS, id: 'flight' },
    );
    return () => animation.cancel();
  }, [flight]);

  /** Puts `d` in box `i`. Returns true if a brick was placed. */
  function enter(d: number, i = selected, dropped?: DOMRect): boolean {
    if (lost) setDialog('lost');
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
        const left = LIVES - next.m;
        setStatus(`${d} is wrong here. ${left === 1 ? '1 life' : `${left} lives`} left`);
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
      settle(i);
      if (!finished.length) return;
      play('line', { lines: won ? 3 : finished.length });
      setEffect({ id: ++nextId.current, from: i, cells: new Set(won ? CELLS : finished.flat()) });
      setStatus(finished.length > 1 ? `${finished.length} lines complete` : 'Line complete');
    });
    return true;
  }

  function recordLevel(level: number, { t, m, v }: GameState) {
    const stars = starsFor(level, t, m), old = progress[level];
    setWon(stars);
    setWinText(
      !old ? `Target time ${clock(PATH[level - 1].target)}, at most ${MISTAKES_FOR_STAR} mistake.`
        : t < old.t ? `New best time. The old one was ${clock(old.t)}.`
          : `Your best time is ${clock(old.t)}.`,
    );
    const next = { ...progress, [level]: { s: Math.max(stars, old?.s ?? 0), t: Math.min(t, old?.t ?? t) } };
    setProgress(next);
    store(PATH_KEY, next);
    const id = round.current;
    Promise.resolve(callbacks.current.onLevelComplete?.({ level, seconds: t, mistakes: m, stars, values: v.slice() })).then(
      (text) => {
        if (text && id === round.current) setWinNote(text);
      },
      () => {}, // the game doesn't depend on whoever is listening
    );
  }

  function recordWin(finished: GameState) {
    if (finished.p) return recordLevel(finished.p, finished);
    const { l, t } = finished;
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
    if (game && !busy && !solved && !lost) setPaused(!paused);
  }

  async function toggleFull() {
    const page = document.documentElement;
    try {
      if (document.fullscreenElement) return await document.exitFullscreen();
      if (!document.fullscreenEnabled) throw new Error('blocked');
      // Some embedded windows never answer, so don't wait for them forever.
      await Promise.race([page.requestFullscreen(), new Promise((done) => setTimeout(done, 1500))]);
      if (!document.fullscreenElement) throw new Error('ignored');
    } catch {
      setToast('This window blocks full screen. Open the game in its own browser tab, or press F11.');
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
    if (dialog || !game || document.querySelector('dialog[open]')) return;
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
    else if (key === 's') setDialog('styles');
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
  const level = game?.p;
  const heading = level ? `Level ${level}` : LEVELS[game?.l ?? 0].name;
  const nextLevel = Math.min((game?.l ?? 0) + 1, LEVELS.length - 1);

  function cell(i: number) {
    const d = game?.v[i] ?? 0, notes = game?.n[i] ?? 0;
    const bad = !!game && d > 0 && !isRight(game, i);
    const flying = i === airborne;
    const landing = flying ? undefined : landings.find((l) => l.i === i);
    const hopping = !!effect?.cells.has(i) && i !== effect.from; // that one is busy landing
    const names = ['c'];
    if (game?.g[i]) names.push('given');
    if (bad && !flying) names.push('bad');
    if (flying) names.push('flying');
    if (landing) names.push('landed');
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
        {landing && <span key={landing.id} className="fx">{BITS.map((bit, n) => <i key={n} style={bit} />)}</span>}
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
      {game && <Wall style={style} />}
      <main id="app" className={`s-${style}`} ref={app}>
        <header>
          <h1>Sudoku</h1>
          <button id="sound" className="ic" aria-label="Sound" aria-pressed={!quiet} title="Sound (M)" onClick={toggleSound}>
            <Icon d={quiet ? 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6' : 'M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12'} />
          </button>
          <button id="new" onClick={() => !busy && setDialog('menu')}>Levels</button>
          <button id="look" className="ic" aria-label="Art styles" title="Art styles (S)" onClick={() => !busy && setDialog('styles')}>
            <Icon d="M12 3a9 9 0 1 0 0 18c1.7 0 2.200-1.200 1.600-2.400-.7-1.400.2-2.800 1.800-2.800H18a3 3 0 0 0 3-3C21 7 17 3 12 3zM7.500 11.500h.01M10.500 7.500h.01M15.500 8h.01" />
          </button>
          <button id="pause" className="ic" aria-label={paused ? 'Resume' : 'Pause'} onClick={togglePause}><Icon d="M8 5v14M16 5v14" /></button>
          {canFull && (
            <button id="full" className="ic" aria-label="Full screen" title="Full screen (F)" onClick={toggleFull}>
              <Icon d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
            </button>
          )}
          {children && <div id="extra">{children}</div>}
        </header>
        <div id="stats">
          <b id="time">{clock(game?.t ?? 0)}</b>
          <span id="lvl">{game && `${heading}, ${styleName(style)}`}</span>
          <span id="lives" role="img" aria-label={`${lives} of ${LIVES} lives left`} title="A mistake costs a life">
            {Array.from({ length: LIVES }, (_, i) => (
              <svg key={i} className={i < lives ? undefined : 'gone'} viewBox="0 0 24 24"><path d="M12 20C5 15 3 11.5 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 11.5 19 15 12 20z" /></svg>
            ))}
          </span>
          {tip && <p id="tip" className={tip}>Drag a number onto a box, or pick a box and then a number.</p>}
        </div>
        <div id="frame">
          <div id="board" className={dragging !== null || paused ? 'still' : undefined} ref={board} role="group" aria-label="Sudoku board" inert={paused}>
            {BOXES.map((cells, b) => (
              <div
                key={b}
                className={`tray${b % 2 ? ' alt' : ''}${cells.some((i) => i === airborne || landings.some((l) => l.i === i)) ? ' up' : ''}`}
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
        <h2 id="menu-title">Levels</h2>
        <p>Every level has its own look and sounds. Solve one to open the next. You have {LIVES} lives, and every mistake costs one.</p>
        {CHAPTERS.map((chapter, c) => (
          <section key={chapter.name}>
            <h3>{chapter.name}</h3>
            <div className="path">
              {PATH.filter((step) => step.chapter === c).map((step) => {
                const done = progress[step.level], shut = step.level > open;
                return (
                  <button
                    key={step.level}
                    className={`step${done ? ' done' : ''}`}
                    data-style={step.style}
                    data-level={step.level}
                    disabled={shut}
                    autoFocus={step.level === (level ?? open)}
                    aria-current={step.level === level || undefined}
                    aria-label={`Level ${step.level}, ${styleName(step.style)}${shut ? ', locked' : done ? `, ${done.s} of 3 stars, best ${clock(done.t)}` : ''}`}
                    onClick={() => startLevel(step.level)}
                  >
                    <span className="face">{step.level}</span>
                    {shut ? <Icon d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z" /> : <Stars count={done?.s ?? 0} />}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        <h3>Free play</h3>
        <div id="levels">
          {LEVELS.map(({ name, about }, l) => (
            <button key={name} data-l={l} aria-current={(!level && l === game?.l) || undefined} onClick={() => start(l)}>
              <b>{name}</b><small>{about}</small><i>{best[name] !== undefined && `Best ${clock(best[name])}`}</i>
            </button>
          ))}
        </div>
        <div className="row">
          <button
            id="again"
            onClick={restart}
          >
            Restart this puzzle
          </button>
          <button id="cancel" onClick={() => setDialog(null)}>{solved || lost ? 'Close' : 'Keep playing'}</button>
        </div>
        <p className="legal"><a href="/privacy">Privacy</a></p>
      </Dialog>

      <Dialog id="styles" open={dialog === 'styles'} onClose={() => setDialog((d) => (d === 'styles' ? null : d))}>
        <h2 id="styles-title">Art styles</h2>
        <div className="cards">
          {dialog === 'styles' && STYLES.map(({ id, name }) => (
            <StyleCard key={id} id={id} name={name} chosen={id === style} onPick={() => pickStyle(id)} />
          ))}
        </div>
        <div className="row">
          <button aria-pressed={!styleChoice} onClick={() => pickStyle(null)}>Change with each level</button>
          <button onClick={() => setDialog(null)}>Close</button>
        </div>
      </Dialog>

      <Dialog id="lost" open={dialog === 'lost'} onClose={() => setDialog((d) => (d === 'lost' ? null : d))}>
        <h2 id="lost-title">Out of lives</h2>
        <p>That was mistake number {LIVES}{level ? ` on level ${level}` : ''}. Try the same puzzle again with a fresh clock and {LIVES} new lives.</p>
        <button className="main" id="retry" onClick={restart}>Try again</button>
        <div className="row">
          <button onClick={() => setDialog(null)}>See board</button>
          <button onClick={() => setDialog('menu')}>All levels</button>
        </div>
      </Dialog>

      <Dialog id="won" open={dialog === 'won'} onClose={() => setDialog((d) => (d === 'won' ? null : d))}>
        <h2 id="won-title">{level ? `Level ${level} solved!` : 'Solved!'}</h2>
        {level && <Stars count={won} />}
        <p>{winText}</p>
        <dl>
          <div><dt>Time</dt><dd>{clock(game?.t ?? 0)}</dd></div>
          <div><dt>Mistakes</dt><dd>{game?.m ?? 0}</dd></div>
        </dl>
        {winNote && <p id="note" role="status">{winNote}</p>}
        {level === PATH.length ? (
          <button className="main" id="next" onClick={() => setDialog('menu')}>That was the last level. See them all</button>
        ) : level ? (
          <button className="main" id="next" onClick={() => startLevel(level + 1)}>
            Next: level {level + 1}, {styleName(PATH[level].style)}
          </button>
        ) : (
          <button className="main" id="next" onClick={() => start(nextLevel)}>
            {nextLevel === game?.l ? `Play ${LEVELS[nextLevel].name} again` : `Next: ${LEVELS[nextLevel].name}`}
          </button>
        )}
        <div className="row">
          <button id="see" onClick={() => setDialog(null)}>See board</button>
          <button id="choose" onClick={() => setDialog('menu')}>All levels</button>
        </div>
      </Dialog>
    </>
  );
}
