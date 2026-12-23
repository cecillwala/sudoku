'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CELLS, DIGITS, LEVELS, PEERS, UNITS, col, makePuzzle, row } from '@/lib/sudoku';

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
type Effect = { id: number; from: number; glow: Set<number> };

const GAME_KEY = 'sudoku.game';
const BEST_KEY = 'sudoku.best';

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
  const app = useRef<HTMLDivElement>(null);
  const red = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const effectId = useRef(0);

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
  }, []);

  useEffect(() => {
    // Puzzles are random and saves live in the browser, so this runs after the server HTML has loaded.
    setBest(load(BEST_KEY) ?? {});
    setCanFull('requestFullscreen' in document.documentElement);
    const saved = load<GameState>(GAME_KEY);
    if (saved?.sol?.length === 81 && saved.v?.length === 81 && !isSolved(saved)) return begin(saved);
    const { given, solution } = makePuzzle(0);
    begin(newGame(0, given, solution));
  }, [begin]);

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

  function start(level: number) {
    if (busy) return;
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
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm)
      app.current?.animate(
        [[0, 0, 0], [-11, 3, -0.6], [12, -3, 0.6], [-10, 2, -0.4], [8, -2, 0], [-5, 1, 0], [3, 0, 0], [0, 0, 0]].map(
          ([x, y, r]) => ({ transform: `translate(${x}px,${y}px) rotate(${r}deg)` }),
        ),
        { duration: 500, id: 'shake' },
      );
    red.current?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0 }], { duration: 600, easing: 'ease-out' });
    navigator.vibrate?.([60, 40, 60]);
  }

  const withHistory = (g: GameState): GameState => ({ ...g, v: g.v.slice(), n: g.n.slice(), u: [...g.u.slice(-149), [g.v, g.n]] });

  function enter(d: number) {
    if (locked) return;
    setStarted(true);
    const i = selected;
    if (isRight(game, i)) return setToast('That box is already right. Pick an empty one.');
    if (noting && game.v[i]) return setToast('Erase the red number first.');
    if (!noting && game.v[i] === d) return erase();

    const next = withHistory(game);
    if (noting) {
      next.n[i] ^= 1 << d;
      return setGame(next);
    }
    next.v[i] = d;
    if (d !== game.sol[i]) {
      next.m++;
      setGame(next);
      setStatus(`${d} is wrong here`);
      return shake();
    }
    next.n[i] = 0;
    for (const j of PEERS[i]) next.n[j] &= ~(1 << d);
    setGame(next);

    const finished = UNITS.filter((unit) => unit.includes(i) && unit.every((j) => isRight(next, j)));
    const won = isSolved(next);
    setEffect({ id: ++effectId.current, from: i, glow: new Set(won ? CELLS : finished.flat()) });
    if (finished.length) setStatus(finished.length > 1 ? `${finished.length} lines complete` : 'Line complete');
    if (won) recordWin(next);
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
    if (paused || busy) return;
    const step = { arrowup: [8, 0], arrowdown: [1, 0], arrowleft: [0, 8], arrowright: [0, 1] }[key];
    if (step) {
      e.preventDefault();
      const next = ((row(selected) + step[0]) % 9) * 9 + ((col(selected) + step[1]) % 9);
      setSelected(next);
      (board.current?.children[next] as HTMLElement).focus({ preventScroll: true });
    } else if (/^[1-9]$/.test(key)) enter(+key);
    else if (['backspace', 'delete', '0'].includes(key)) {
      e.preventDefault();
      erase();
    } else if (key === 'n') setNoting(!noting);
    else if (key === 'u') undo();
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
  const lit = useMemo(() => new Set(game ? UNITS.filter((unit) => unit.every((i) => isRight(game, i))).flat() : []), [game]);
  const chosen = game?.v[selected] ?? 0;

  function cell(i: number) {
    const d = game?.v[i] ?? 0, notes = game?.n[i] ?? 0;
    const bad = !!game && d > 0 && !isRight(game, i);
    const glowing = !!effect?.glow.has(i);
    const names = ['c'];
    if (col(i) % 3 === 2 && col(i) < 8) names.push('r3');
    if (row(i) % 3 === 2 && row(i) < 8) names.push('b3');
    if (col(i) === 8) names.push('r9');
    if (row(i) === 8) names.push('b9');
    if (game?.g[i]) names.push('given');
    if (bad) names.push('bad');
    if (lit.has(i)) names.push('lit');
    if (game && i === selected) names.push('sel');
    else if (game) {
      if (PEERS[selected].includes(i)) names.push('peer');
      if (d > 0 && d === chosen && !bad) names.push('same');
    }
    const delay = effect
      ? { '--d': `${Math.max(Math.abs(row(i) - row(effect.from)), Math.abs(col(i) - col(effect.from))) * 55}ms` } as CSSProperties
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
        onClick={() => {
          if (busy) return;
          setSelected(i);
          setStarted(true);
        }}
      >
        {glowing && <i key={`glow${effect!.id}`} className="glow" style={delay} />}
        {d > 0 && (
          <span
            key={glowing ? `lift${effect!.id}` : 'digit'}
            className={glowing ? 'lift' : effect?.from === i ? 'pop' : undefined}
            style={glowing ? delay : undefined}
          >
            {d}
          </span>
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
        </div>
        <div id="frame">
          <div id="board" ref={board} role="group" aria-label="Sudoku board" inert={paused}>{CELLS.map(cell)}</div>
          {paused && (
            <div id="cover">Paused<button className="main" id="resume" autoFocus onClick={togglePause}>Resume</button></div>
          )}
        </div>
        <div id="side">
          <div id="tools">
            <button id="undo" onClick={undo}><Icon d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4" /><span>Undo</span></button>
            <button id="erase" onClick={erase}><Icon d="M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4" /><span>Erase</span></button>
            <button id="notes" aria-pressed={noting} onClick={() => setNoting(!noting)}><Icon d="M5 19l1-4L16 5l3 3L9 18z" /><span>Notes</span></button>
          </div>
          <div id="pad">
            {DIGITS.map((d) => {
              const left = 9 - (game ? CELLS.filter((i) => game.v[i] === d && isRight(game, i)).length : 0);
              return (
                <button key={d} data-d={d} disabled={!left} aria-label={`${d}, ${left} left`} onClick={() => enter(d)}>
                  {d}<small>{left || '✓'}</small>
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
        <div className="row">
          <button id="see" onClick={() => setDialog(null)}>See board</button>
          <button className="main" id="next" onClick={() => setDialog('menu')}>New game</button>
        </div>
      </Dialog>
    </>
  );
}
