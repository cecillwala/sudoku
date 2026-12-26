'use client';

import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode,
} from 'react';
import './fonts';
import Bits from './Bits';
import Interlude, { SCENE_EVERY } from './Interlude';
import Mascot, { warmMascot } from './Mascot';
import { VolumeBar, VolumeButton, useVolume } from './Volume';
import Wall from './Wall';
import { StyleContext } from './Window';
import { Hearts, ICONS, Icon, IntroWindow, LevelsWindow, LostWindow, PauseWindow, StylesWindow, WonWindow, clock, styleName, type Progress } from './Windows';
import { findHint, type Hint } from '@/lib/hints';
import { CELLS, DIGITS, LEVELS, PEERS, UNITS, col, makePuzzle, row, solve } from '@/lib/sudoku';
import {
  CHAPTERS, HINTS, LIVES, MISTAKES_FOR_STAR, PATH, STYLES, starsFor,
  type ExtraPuzzle, type LevelResult, type Move, type StyleId,
} from '@/lib/levels';
import { finishLoading } from '@/lib/loading';
import { play, setSoundStyle, startSound } from '@/lib/sound';

type Moment = [values: number[], notes: number[]];
/** Short names keep the copy in localStorage small. */
type GameState = {
  l: number; // difficulty, for free play
  p?: number; // level on the path, from 1. Free play has none
  s?: StyleId; // art style of a free-play game or an extra puzzle
  x?: { key: string; title: string; target: number }; // an extra puzzle, from outside the path
  g: number[]; // given numbers
  sol: number[]; // solution
  v: number[]; // current values
  n: number[]; // pencil notes, one bit per digit
  u: Moment[]; // undo history
  t: number; // seconds played
  m: number; // mistakes, which undo doesn't take back
  h?: number; // hints used
  k?: number; // box of the last hint, which can be read again for free
  w?: Move[]; // every change so far
};
type Result = Omit<LevelResult, 'level'>;
/** For the parts of the site around the game. `level` is null outside the path, and `unlocked` is the furthest level open. */
export type GameLinks = {
  level: number | null; unlocked: number; openLevel: (level: number) => void;
  /** Starts an extra puzzle, or carries on if it was under way. The path keeps its own saved game. */
  openExtra: (puzzle: ExtraPuzzle) => void;
};
/** What a race needs to know. `key` is that of an extra puzzle, and `filled` counts right numbers the player put in. */
export type Now = { key: string | null; seconds: number; filled: number; running: boolean };
type GameProps = {
  /** Starts a new player's first level at once, because the welcome page has already introduced it. */
  begin?: boolean;
  /** Called when a path level opens. `resumed` is true if it was already under way before the page loaded. */
  onLevelStart?: (level: number, options: { resumed: boolean }) => void;
  /** Called once when a path level is solved. What it returns is shown in the win window, once the stars have landed. */
  onLevelComplete?: (result: LevelResult) => void | Promise<ReactNode | void>;
  onExtraComplete?: (key: string, result: Result) => void | Promise<ReactNode | void>;
  /** Shown by the buttons of the win window, for path levels and extra puzzles. */
  winExtra?: (result: Result, puzzle: { level: number | null; key: string | null }) => ReactNode;
  menuTop?: ReactNode; // top of the Levels window
  strip?: (now: Now) => ReactNode; // a slim row by the clock. It takes no space when this returns null
  children?: ReactNode | ((links: GameLinks) => ReactNode); // buttons for the header
};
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
const OUCH_MS = 2400; // how long the mascot reacts to a mistake
const LANDING_MS = 1100; // the longest landing in globals.css
const DROP_MS = 150; // a dragged brick is already there, so it only has to settle
const NUDGE_MS = 10_000;
const BOXES = UNITS.slice(18); // the nine 3x3 boxes
const wantsCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const GAME_KEY = 'sudoku.game';
const BEST_KEY = 'sudoku.best';
const TIP_KEY = 'sudoku.dragged';
const PATH_KEY = 'sudoku.path';
const STYLE_KEY = 'sudoku.style';
const OPEN_KEY = 'sudoku.open'; // the extra puzzle that was open, if any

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

const isRight = (game: GameState, i: number) => game.v[i] === game.sol[i];
const isSolved = (game: GameState) => game.v.every((d, i) => d === game.sol[i]);
const newGame = (l: number, g: number[], sol: number[], p?: number, s?: StyleId): GameState => ({
  l, p, s, g, sol, v: g.slice(), n: Array(81).fill(0), u: [], t: 0, m: 0, h: 0, w: [],
});
const newLevel = (level: number) => {
  const given = [...PATH[level - 1].given].map(Number);
  return newGame(0, given, solve(given, 1).solution, level);
};
/** Extra puzzles are saved one by one, so they never replace the game on the path. */
const saveKey = (key?: string) => (key ? `${GAME_KEY}:${key}` : GAME_KEY);
/** Loads a game that can still be played. */
function loadGame(key?: string): GameState | null {
  const saved = load<GameState>(saveKey(key));
  const good = saved?.sol?.length === 81 && saved.v?.length === 81 && !isSolved(saved);
  return good && (!saved.p || PATH[saved.p - 1]?.given === saved.g.join('')) ? saved : null;
}
/** Adds the boxes that differ from `old` to the list of moves. */
const logged = (old: GameState, next: GameState): GameState => ({
  ...next, w: [...(old.w ?? []), ...CELLS.filter((i) => old.v[i] !== next.v[i]).map((i): Move => [old.t, i, next.v[i]])],
});
const resultOf = (game: GameState): Result => ({
  seconds: game.t, mistakes: game.m, hints: game.h ?? 0, values: game.v.slice(), moves: game.w ?? [],
  stars: starsFor(game.x?.target ?? (game.p ? PATH[game.p - 1].target : Infinity), game.t, game.m),
});
const styleOf = (game: GameState | null): StyleId => (game?.p ? PATH[game.p - 1].style : game?.s) ?? 'bricks';
/** Text that changes size with the art style would shift the layout, so this runs before the browser paints. */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Paper, sprinkles or sparks over the whole screen, in the colours and shape of the art style. */
function Confetti() {
  return (
    <div id="confetti" aria-hidden="true">
      {Array.from({ length: 54 }, (_, i) => (
        <i key={i} style={{ '--x': `${(i * 37) % 100}vw`, '--wait': `${((i * 13) % 54) / 45}s`, '--turn': `${(i % 2 ? 1 : -1) * (300 + ((i * 71) % 500))}deg`, '--size': 0.7 + ((i * 7) % 10) / 14, '--sway': `${((i * 29) % 17) - 8}vw` } as CSSProperties} />
      ))}
    </div>
  );
}

export default function Game({ onLevelStart, onLevelComplete, onExtraComplete, winExtra, menuTop, strip, children, begin: startsAtOnce = false }: GameProps) {
  const [game, setGame] = useState<GameState | null>(null);
  const [selected, setSelected] = useState(0);
  const [noting, setNoting] = useState(false);
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<'intro' | 'paused' | 'menu' | 'styles' | 'won' | 'lost' | null>(null);
  const [scene, setScene] = useState<number | null>(null); // the level that Masu is hopping to
  const [best, setBest] = useState<Record<string, number>>({});
  const [progress, setProgress] = useState<Progress>({});
  const [styleChoice, setStyleChoice] = useState<StyleId | null>(null); // null follows the level
  const [winText, setWinText] = useState('');
  const [winNote, setWinNote] = useState<ReactNode>(null); // what onLevelComplete answered
  const [party, setParty] = useState(false);
  const [ouch, setOuch] = useState(0); // counts lost lives while the mascot reacts to one
  const [hint, setHint] = useState<Hint | null>(null);
  const [toast, setToast] = useState('');
  const [status, setStatus] = useState('');
  const [effect, setEffect] = useState<Effect | null>(null);
  const [landings, setLandings] = useState<Landing[]>([]);
  const [canFull, setCanFull] = useState(true);
  const volume = useVolume();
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

  const paused = dialog === 'paused';
  const solved = !!game && isSolved(game);
  const lives = Math.max(0, LIVES - (game?.m ?? 0));
  const lost = !!game && !solved && !lives;
  const locked = !game || busy || paused || solved || lost;
  const style = styleChoice ?? styleOf(game);
  const open = Math.min(PATH.length, Math.max(0, ...Object.keys(progress).map(Number)) + 1); // the furthest level you can play
  const callbacks = useRef({ onLevelStart, onLevelComplete, onExtraComplete });
  const skipIntro = useRef(startsAtOnce);
  const round = useRef(0); // tells a late answer that its game is over
  useEffect(() => {
    callbacks.current = { onLevelStart, onLevelComplete, onExtraComplete };
  });

  const ready = !!game;
  useBeforePaint(() => {
    if (!ready) return; // until then the page keeps the style that lib/arrival.ts gave it
    // The style lives on the page itself, so dialogs and anything else on the page can use its colours.
    document.documentElement.dataset.style = style;
    setSoundStyle(style);
    const page = getComputedStyle(document.documentElement).getPropertyValue('--page').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', page);
  }, [style, ready]);
  useEffect(() => {
    if (ready) finishLoading();
  }, [ready]);

  /* ---------- starting and saving ---------- */
  const begin = useCallback((next: GameState, resumed = false) => {
    round.current++;
    setWinNote(null);
    setParty(false);
    setOuch(0);
    setHint(null);
    store(OPEN_KEY, next.x?.key ?? null);
    if (next.p) callbacks.current.onLevelStart?.(next.p, { resumed });
    setGame(next);
    setSelected(Math.max(0, next.v.indexOf(0)));
    setNoting(false);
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
    const path = load<Progress>(PATH_KEY);
    setProgress(path ?? {});
    const choice = load<StyleId>(STYLE_KEY);
    if (STYLES.some(({ id }) => id === choice)) setStyleChoice(choice);
    const saved = loadGame(load<string>(OPEN_KEY) ?? undefined) ?? loadGame();
    if (saved) {
      begin(saved, true);
      if (!path && !saved.p && !saved.x) setDialog('menu'); // a game from before there were levels
      return;
    }
    const done = Math.max(0, ...Object.keys(path ?? {}).map(Number));
    begin(newLevel(Math.min(PATH.length, done + 1)));
    if (!skipIntro.current) setDialog('intro');
  }, [begin]);

  useEffect(() => startSound(), []);

  useEffect(() => {
    if (game) store(saveKey(game.x?.key), game);
  }, [game]);

  const running = started && !locked && !dialog;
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
    if (!ouch) return;
    const timer = setTimeout(() => setOuch(0), OUCH_MS);
    return () => clearTimeout(timer);
  }, [ouch]);

  useEffect(() => (ready ? warmMascot(style) : undefined), [ready, style]);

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

  function startLevel(level: number, withScene = false) {
    if (busy || level > open) return;
    setSoundStyle(styleChoice ?? PATH[level - 1].style); // the new level's fanfare uses its own instruments
    play('level');
    begin(newLevel(level));
    if (withScene) {
      setDialog(null);
      setScene(level);
    } else setDialog('intro');
  }

  function pickStyle(next: StyleId | null) {
    setDialog(null);
    setStyleChoice(next);
    store(STYLE_KEY, next);
    setSoundStyle(next ?? styleOf(game));
    play('intro');
  }

  /** Leaves an extra puzzle for the path, where it was left. */
  function backToPath() {
    const saved = loadGame(), next = saved ?? newLevel(open);
    setSoundStyle(styleChoice ?? styleOf(next));
    begin(next, !!saved);
    setDialog(saved ? null : 'intro');
  }

  function openExtra({ key, title, given, style, target }: ExtraPuzzle) {
    if (busy) return;
    const saved = loadGame(key), grid = [...given].map(Number);
    setSoundStyle(styleChoice ?? style);
    play('level');
    begin(saved ?? { ...newGame(0, grid, solve(grid, 1).solution, undefined, style), x: { key, title, target } });
    setDialog(saved ? null : 'intro');
  }

  /** The same puzzle from the beginning, with all lives. The clock of an extra puzzle keeps running, because others race it. */
  function restart() {
    if (!game) return;
    const fresh = newGame(game.l, game.g, game.sol, game.p, game.s);
    setDialog(null);
    begin(game.x ? { ...fresh, x: game.x, t: game.t } : fresh);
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
      setDialog('intro');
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

  useLayoutEffect(() => {
    const coach = document.getElementById('coach'), box = hint && cellAt(hint.cell)?.getBoundingClientRect();
    if (!coach || !box) return;
    // It is still sliding in, so its final place comes from the panel it lies on.
    const { left, right } = coach.getBoundingClientRect(), top = coach.offsetParent!.getBoundingClientRect().bottom - coach.offsetHeight;
    const beside = box.right <= left || box.left >= right;
    board.current?.style.setProperty('--up', `${beside ? 0 : Math.max(0, Math.ceil(box.bottom + 6 - top))}`);
  }, [hint]);

  /** Puts `d` in box `i`. Returns true if a brick was placed. */
  function enter(d: number, i = selected, dropped?: DOMRect, asNote = noting): boolean {
    if (lost) setDialog('lost');
    if (locked) return false;
    setStarted(true);
    if (isRight(game, i)) {
      setToast('That box is already filled. Pick an empty one.');
      return false;
    }
    if (asNote && game.v[i]) {
      setToast('Erase the red number first.');
      return false;
    }
    if (!asNote && game.v[i] === d) {
      if (!dropped) erase();
      return false;
    }

    let next = withHistory(game);
    if (asNote) {
      next.n[i] ^= 1 << d;
      setGame(next);
      return false;
    }
    setHint(null);
    next.v[i] = d;
    next = logged(game, next);
    if (d !== game.sol[i]) {
      next.m++;
      setGame(next);
      fly(i, d, dropped, () => {
        const left = LIVES - next.m;
        setStatus(`${d} is wrong here. ${left === 1 ? '1 life' : `${left} lives`} left`);
        play('wrong');
        setOuch(++nextId.current);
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
      if (won) celebrate(i);
      if (!finished.length) return;
      play('line', { lines: won ? 3 : finished.length });
      setEffect({ id: ++nextId.current, from: i, cells: new Set(won ? CELLS : finished.flat()) });
      setStatus(finished.length > 1 ? `${finished.length} lines complete` : 'Line complete');
    });
    return true;
  }

  /** The trays jump in a wave from the last brick, and confetti falls. */
  function celebrate(from: number) {
    if (wantsCalm()) return;
    setParty(true);
    board.current?.querySelectorAll('.tray').forEach((tray, b) => {
      const away = Math.hypot(Math.floor(b / 3) - Math.floor(row(from) / 3), (b % 3) - Math.floor(col(from) / 3));
      const tilt = b % 2 ? -2.5 : 2.5;
      tray.animate(
        [
          { transform: 'none', easing: 'cubic-bezier(.2,.7,.4,1)' },
          { transform: `translateY(-7%) rotate(${tilt}deg) scale(1.03)`, offset: 0.35, easing: 'cubic-bezier(.5,0,.8,.5)' },
          { transform: 'translateY(1.5%) scale(1.01,.98)', offset: 0.7, easing: 'ease-out' },
          { transform: 'none' },
        ],
        { duration: 620, delay: 120 + away * 170 },
      );
    });
  }

  /** Shows what the site around the game answers, unless another game has started by then. */
  function showNote(answer: void | Promise<ReactNode | void>) {
    const id = round.current;
    Promise.resolve(answer).then(
      (note) => {
        if (note && id === round.current) setWinNote(note);
      },
      () => {}, // the game doesn't depend on whoever is listening
    );
  }

  function recordWin(finished: GameState) {
    const { l, t, p, x } = finished;
    const result = resultOf(finished);
    if (x) {
      setWinText('');
      return showNote(callbacks.current.onExtraComplete?.(x.key, result));
    }
    if (p) {
      const old = progress[p];
      setWinText(!old ? '' : t < old.t ? `New best time! The old one was ${clock(old.t)}.` : `Your best time is ${clock(old.t)}.`);
      const next = { ...progress, [p]: { s: Math.max(result.stars, old?.s ?? 0), t: Math.min(t, old?.t ?? t) } };
      setProgress(next);
      store(PATH_KEY, next);
      return showNote(callbacks.current.onLevelComplete?.({ level: p, ...result }));
    }
    const { name } = LEVELS[l], old = best[name];
    if (old && t >= old) return setWinText(`Your best ${name} time is ${clock(old)}.`);
    setWinText(old ? `New best time for ${name}! The old one was ${clock(old)}.` : `That is your first ${name} time to beat.`);
    const times = { ...best, [name]: t };
    setBest(times);
    store(BEST_KEY, times);
  }

  /** Works out the next number and explains it. The last hint can be read again without using another. */
  function askHint() {
    if (locked) return;
    if (hint) return setHint(null);
    const again = game.k !== undefined && !isRight(game, game.k), used = game.h ?? 0;
    if (!again && used >= HINTS) return setToast('You have used all your hints for this puzzle.');
    const right = game.v.map((d, i) => (d === game.sol[i] ? d : 0));
    const found = findHint(right, game.sol);
    if (!again || found.cell !== game.k) setGame({ ...game, h: Math.min(HINTS, used + 1), k: found.cell });
    setStarted(true);
    setHeld(null);
    setSelected(found.cell);
    setHint(found);
    setStatus(found.text);
    play('hint');
  }

  function erase() {
    if (locked || isRight(game, selected) || !(game.v[selected] || game.n[selected])) return;
    const next = withHistory(game);
    next.v[selected] = 0;
    next.n[selected] = 0;
    setGame(logged(game, next));
  }

  function undo() {
    if (locked) return;
    const last = game.u.at(-1);
    if (!last) return setToast('Nothing to undo yet.');
    setGame(logged(game, { ...game, v: last[0], n: last[1], u: game.u.slice(0, -1) }));
  }

  function togglePause() {
    if (!locked) setDialog('paused');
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
    if (key === 'escape') return hint ? setHint(null) : setHeld(null);
    if (busy) return;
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
    else if (key === 'm') volume.toggle();
    else if (key === 's') setDialog('styles');
    else if (key === 'h') askHint();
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
  const heading = game?.x?.title ?? (level ? `Level ${level}` : LEVELS[game?.l ?? 0].name);
  const limit = game?.x?.target ?? (level ? PATH[level - 1].target : null);
  const empty = CELLS.filter((i) => !game?.g[i]);
  const filled = game ? empty.filter((i) => isRight(game, i)).length : 0;
  const hintsLeft = HINTS - (game?.h ?? 0);
  const result = solved ? resultOf(game) : null;
  const goals = [
    { text: 'Solve it', met: true },
    { text: `At most ${MISTAKES_FOR_STAR} mistake`, met: (game?.m ?? 0) <= MISTAKES_FOR_STAR },
    ...(limit ? [{ text: `Within ${clock(limit)}`, met: (game?.t ?? 0) <= limit }] : [{ text: 'No hints', met: !game?.h }]),
  ];
  const backLabel = dialog && game?.x ? `Back to level ${loadGame()?.p ?? open}` : '';
  const nextLevel = Math.min((game?.l ?? 0) + 1, LEVELS.length - 1);

  const close = (which: typeof dialog) => () => setDialog((d) => (d === which ? null : d));
  const race = game && strip?.({ key: game.x?.key ?? null, seconds: game.t, filled, running });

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
    if (hint) names.push(i === hint.cell ? 'aim' : hint.why.includes(i) ? 'why' : hint.look.includes(i) ? 'look' : 'dim');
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
        {landing && <Bits key={landing.id} />}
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
    <StyleContext value={style}>
      {game && <Wall style={style} />}
      <main id="app" className={`s-${style}${race ? ' has-strip' : ''}`} ref={app}>
        <header>
          <h1>Sudoku</h1>
          <VolumeButton volume={volume} />
          <button id="new" onClick={() => !busy && setDialog('menu')}>Levels</button>
          <button id="look" className="ic" aria-label="Art styles" title="Art styles (S)" onClick={() => !busy && setDialog('styles')}>
            <Icon d={ICONS.look} />
          </button>
          <button id="pause" className="ic" aria-label="Pause" title="Pause (P)" onClick={togglePause}><Icon d="M8 5v14M16 5v14" /></button>
          {canFull && (
            <button id="full" className="ic" aria-label="Full screen" title="Full screen (F)" onClick={toggleFull}>
              <Icon d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
            </button>
          )}
          {children && (
            <div id="extra">
              {typeof children === 'function' ? children({ level: level ?? null, unlocked: open, openLevel: (next) => startLevel(next), openExtra }) : children}
            </div>
          )}
        </header>
        <div id="stats">
          <b id="time">{clock(game?.t ?? 0)}</b>
          <span id="lvl">{game && `${heading}, ${styleName(style)}`}</span>
          <span id="lives" role="img" aria-label={`${lives} of ${LIVES} lives left`} title="A mistake costs a life">
            <Hearts left={lives} />
            {ouch > 0 && !dialog && <span key={ouch} className="ouch"><Mascot mood="hurt" style={style} /></span>}
          </span>
          {tip && <p id="tip" className={tip}>Drag a number onto a box, or pick a box and then a number.</p>}
        </div>
        {race && <div id="strip">{race}</div>}
        <div id="frame">
          <div id="board" className={[dragging !== null || dialog ? 'still' : '', paused ? 'covered' : '', hint ? 'hinting' : ''].join(' ').trim() || undefined} ref={board} role="group" aria-label="Sudoku board" inert={paused}>
            {BOXES.map((cells, b) => (
              <div
                key={b}
                className={`tray${b % 2 ? ' alt' : ''}${cells.some((i) => i === airborne || landings.some((l) => l.i === i)) ? ' up' : ''}`}
              >
                {cells.map(cell)}
              </div>
            ))}
          </div>
        </div>
        <div id="side" className={dragging !== null ? 'dragging' : undefined}>
          <div id="tools">
            <button id="undo" onClick={undo}><Icon d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4" /><span>Undo</span></button>
            <button id="erase" onClick={erase}><Icon d="M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4" /><span>Erase</span></button>
            <button id="notes" aria-pressed={noting} onClick={() => setNoting(!noting)}><Icon d="M5 19l1-4L16 5l3 3L9 18z" /><span>Notes</span></button>
            <button id="hint" aria-label={`Hint, ${hintsLeft} left`} aria-pressed={!!hint} title="Hint (H)" onClick={askHint}>
              <Icon d={ICONS.hint} /><span>Hint</span><em>{hintsLeft}</em>
            </button>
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
          {hint && (
            <div id="coach" role="group" aria-label="Hint">
              <div className="coach-mascot"><Mascot mood="think" style={style} digit={hint.digit} /></div>
              <p>{hint.text}</p>
              <div className="btns">
                <button className="btn" onClick={() => setHint(null)}>I’ll do it</button>
                <button className="btn" aria-pressed="true" onClick={() => enter(hint.digit, hint.cell, undefined, false)}>Place {hint.digit}</button>
              </div>
            </div>
          )}
        </div>
      </main>
      <div id="red" ref={red} />
      <div id="toast" className={toast ? 'on' : undefined}>{toast}</div>
      <div className="sr" aria-live="polite">{status}</div>

      {party && <Confetti />}
      {solved && level && level < PATH.length && level % SCENE_EVERY === 0 && (
        <span className="mover-ahead" data-style={styleChoice ?? PATH[level].style} aria-hidden="true" />
      )}
      {scene && (
        <Interlude
          level={scene} style={style} fixed={styleChoice}
          onDone={() => {
            setScene(null);
            setDialog('intro');
          }}
        />
      )}

      <IntroWindow
        open={dialog === 'intro'} onClose={close('intro')} title={heading} style={style} first={level === 1 && !progress[1]}
        about={game?.x ? 'A puzzle outside the path' : level ? `${CHAPTERS[PATH[level - 1].chapter].name}, ${empty.length} spots to fill` : LEVELS[game?.l ?? 0].about}
        goals={goals.map((goal) => goal.text)} best={level ? progress[level] : undefined}
        onPlay={() => setDialog(null)} onLevels={() => setDialog('menu')}
      />
      <PauseWindow
        open={paused} onClose={close('paused')} heading={`${heading}, ${styleName(style)}`} seconds={game?.t ?? 0} lives={lives} hints={hintsLeft}
        filled={filled} total={empty.length} sound={<VolumeBar volume={volume} />} onRestart={restart}
        onLevels={() => setDialog('menu')} onStyles={() => setDialog('styles')}
      />
      <LevelsWindow
        open={dialog === 'menu'} onClose={close('menu')} level={level} free={level || game?.x ? null : game?.l ?? null} unlocked={open}
        progress={progress} best={best} top={menuTop} back={game?.x ? { label: backLabel, onClick: backToPath } : null}
        onLevel={(next) => startLevel(next)} onFree={start}
      />
      <StylesWindow open={dialog === 'styles'} onClose={close('styles')} style={style} fixed={!!styleChoice} onPick={pickStyle} />
      <LostWindow
        open={dialog === 'lost'} onClose={close('lost')} heading={heading} filled={filled} total={empty.length} keepsClock={!!game?.x}
        onRetry={restart} onLevels={() => setDialog('menu')}
      />
      <WonWindow
        open={dialog === 'won'} onClose={close('won')} heading={heading} goals={goals} seconds={game?.t ?? 0} lives={lives} hints={game?.h ?? 0}
        text={winText} note={winNote}
        extra={result && (level || game?.x) ? winExtra?.(result, { level: level ?? null, key: game?.x?.key ?? null }) : null}
        next={
          game?.x ? { label: backLabel, onClick: backToPath }
            : level === PATH.length ? { label: 'That was the last level!', onClick: () => setDialog('menu') }
              : level ? { label: 'Next level', number: level + 1, style: PATH[level].style, onClick: () => startLevel(level + 1, level % SCENE_EVERY === 0 && !wantsCalm()) }
                : { label: nextLevel === game?.l ? `Play ${LEVELS[nextLevel].name} again` : `Next: ${LEVELS[nextLevel].name}`, onClick: () => start(nextLevel) }
        }
        back={{ label: 'All levels', onClick: () => setDialog('menu') }}
      />
    </StyleContext>
  );
}
