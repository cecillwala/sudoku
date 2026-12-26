'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { CHAPTERS, HINTS, LIVES, PATH, STYLES, type StyleId } from '@/lib/levels';
import { LEVELS } from '@/lib/sudoku';
import { Star3D, WinStars, type Goal } from './Stars';
import Wall from './Wall';
import Window, { Bricks } from './Window';

export type Progress = Record<number, { s: number; t: number }>; // by level: stars and best time
export const styleName = (id: StyleId) => STYLES.find((style) => style.id === id)!.name;

export function clock(total: number) {
  const h = Math.floor(total / 3600), m = Math.floor(total / 60) % 60;
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function Icon({ d }: { d: string }) {
  return <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
}
export const ICONS = {
  hint: 'M9.500 21h5M9 17.500h6c0-2.500 3-4 3-7.500a6 6 0 0 0-12 0c0 3.500 3 5 3 7.500z',
  look: 'M12 3a9 9 0 1 0 0 18c1.7 0 2.200-1.200 1.600-2.400-.7-1.400.2-2.800 1.800-2.800H18a3 3 0 0 0 3-3C21 7 17 3 12 3zM7.500 11.500h.01M10.500 7.500h.01M15.500 8h.01',
  sound: 'M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12',
  quiet: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6',
  again: 'M4 5v5h5M4.800 10A8 8 0 1 1 4 13',
  levels: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z',
};

export function Hearts({ left }: { left: number }) {
  return Array.from({ length: LIVES }, (_, i) => (
    <svg key={i} className={i < left ? undefined : 'gone'} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 20C5 15 3 11.500 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 11.500 19 15 12 20z" />
    </svg>
  ));
}

function Stars({ count }: { count: number }) {
  return (
    <span className="stars" aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <svg key={n} viewBox="0 0 24 24" className={n <= count ? 'on' : undefined}>
          <path d="M12 2.5l2.9 6.1 6.7.9-4.9 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.4 9.5l6.7-.9z" />
        </svg>
      ))}
    </span>
  );
}

/** Counts up to `to`, starting when `on` turns true. */
function CountUp({ to, on }: { to: number; on: boolean }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!on) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const done = Math.min(1, Math.max(0, now - start) / 700);
      setShown(Math.round(to * (1 - (1 - done) ** 3)));
      if (done < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [on, to]);
  return clock(shown);
}

type Base = { open: boolean; onClose: () => void };

/* ---------- before a puzzle ---------- */
type IntroProps = Base & {
  title: string; style: StyleId; about: string; goals: string[]; best?: { s: number; t: number }; first: boolean; onPlay: () => void; onLevels: () => void;
};
export function IntroWindow({ open, onClose, title, style, about, goals, best, first, onPlay, onLevels }: IntroProps) {
  return (
    <Window
      id="intro" title={title} open={open} onClose={onClose}
      foot={
        <>
          <button className="btn main" id="play" data-focus onClick={onPlay}>Play</button>
          <div className="btns"><button className="btn" onClick={onLevels}><Icon d={ICONS.levels} />Levels</button></div>
        </>
      }
    >
      {open && (
        <div className="scene" aria-hidden="true">
          <Wall style={style} still />
          <span className="scene-bricks">
            {[5, 3, 8].map((n, i) => <span key={n} className={`c loose ${['given', 'lit', 'mine'][i]}`}><span className="brick">{n}</span></span>)}
          </span>
        </div>
      )}
      <p className="about"><b>{styleName(style)}</b><span>{about}</span></p>
      {first && <p className="how">Fill every row, column and 3x3 box with the numbers 1 to 9, using each one once.</p>}
      <ul className="goals">
        {goals.map((goal) => <li key={goal}><Star3D />{goal}</li>)}
      </ul>
      <p className="kit">
        <span className="chip"><span className="hearts"><Hearts left={LIVES} /></span>{LIVES} lives</span>
        <span className="chip"><Icon d={ICONS.hint} />{HINTS} hints</span>
        {best && <span className="chip">Best {clock(best.t)}</span>}
      </p>
    </Window>
  );
}

/* ---------- pause ---------- */
type PauseProps = Base & {
  heading: string; seconds: number; lives: number; hints: number; filled: number; total: number; sound: ReactNode;
  onRestart: () => void; onLevels: () => void; onStyles: () => void;
};
export function PauseWindow({ open, onClose, heading, seconds, lives, hints, filled, total, sound, onRestart, onLevels, onStyles }: PauseProps) {
  return (
    <Window
      id="paused" title="Paused" open={open} onClose={onClose} mascot="sleep"
      onKeyDown={(e) => e.key.toLowerCase() === 'p' && onClose()}
      foot={
        <>
          <button className="btn main" id="resume" data-focus onClick={onClose}>Resume</button>
          <div className="btns icons">
            <button className="btn" id="again" onClick={onRestart}><Icon d={ICONS.again} />Restart</button>
            <button className="btn" onClick={onLevels}><Icon d={ICONS.levels} />Levels</button>
            <button className="btn" onClick={onStyles}><Icon d={ICONS.look} />Styles</button>
          </div>
        </>
      }
    >
      <p className="sub">{heading}</p>
      <Bar filled={filled} total={total} />
      <dl className="facts well">
        <div><dt>Time</dt><dd>{clock(seconds)}</dd></div>
        <div><dt>Lives</dt><dd aria-label={`${lives}`}><span className="hearts"><Hearts left={lives} /></span></dd></div>
        <div><dt>Hints left</dt><dd>{hints}</dd></div>
      </dl>
      {sound}
    </Window>
  );
}

function Bar({ filled, total }: { filled: number; total: number }) {
  return (
    <div className="bar">
      <span className="well"><i style={{ '--full': filled / total } as CSSProperties} /></span>
      <small>{filled} of {total} spots filled</small>
    </div>
  );
}

/* ---------- winning ---------- */
type WonProps = Base & {
  heading: string; goals: Goal[]; seconds: number; lives: number; hints: number; text: string; note: ReactNode; extra: ReactNode;
  next: { label: string; number?: number; style?: StyleId; onClick: () => void }; back: { label: string; onClick: () => void };
};
export function WonWindow({ open, onClose, ...rest }: WonProps) {
  return (
    <Window
      id="won" title="Solved" tone="lit" burst size="medium" open={open} onClose={onClose} mascot="cheer"
      foot={
        <>
          <button className="btn main" id="next" data-focus onClick={rest.next.onClick}>
            {rest.next.number && (
              <span className={`c loose given s-${rest.next.style}`} data-style={rest.next.style} aria-hidden="true"><span className="brick">{rest.next.number}</span></span>
            )}
            {rest.next.label}
          </button>
          <div className="btns">
            <button className="btn" id="see" onClick={onClose}>See board</button>
            <button className="btn" id="choose" onClick={rest.back.onClick}>{rest.back.label}</button>
          </div>
        </>
      }
    >
      {open && <WonBody {...rest} />}
    </Window>
  );
}
function WonBody({ heading, goals, seconds, lives, hints, text, note, extra }: Omit<WonProps, keyof Base | 'next' | 'back'>) {
  const [landed, setLanded] = useState(false);
  return (
    <>
      <p className="sub">{heading}</p>
      <WinStars goals={goals} onLanded={() => setLanded(true)} />
      <dl className="facts well">
        <div><dt>Time</dt><dd><CountUp to={seconds} on={landed} /></dd></div>
        <div><dt>Lives left</dt><dd aria-label={`${lives}`}><span className="hearts"><Hearts left={lives} /></span></dd></div>
        <div><dt>Hints used</dt><dd>{hints}</dd></div>
      </dl>
      <p className="win-text">{text}</p>
      {landed && note && <div id="note" role="status">{note}</div>}
      {landed && extra}
    </>
  );
}

/* ---------- losing ---------- */
type LostProps = Base & { heading: string; filled: number; total: number; keepsClock: boolean; onRetry: () => void; onLevels: () => void };
export function LostWindow({ open, onClose, heading, filled, total, keepsClock, onRetry, onLevels }: LostProps) {
  return (
    <Window
      id="lost" title="Out of lives" tone="bad" size="medium" open={open} onClose={onClose} mascot="sad"
      foot={
        <>
          <button className="btn main" id="retry" data-focus onClick={onRetry}><Icon d={ICONS.again} />Try again</button>
          <div className="btns">
            <button className="btn" onClick={onClose}>See board</button>
            <button className="btn" onClick={onLevels}>Levels</button>
          </div>
        </>
      }
    >
      <p className="sub">{heading}</p>
      {open && (
        <div className="broken" aria-hidden="true">
          {Array.from({ length: LIVES }, (_, i) => (
            <svg key={i} viewBox="0 0 24 24" style={{ '--at': `${0.75 + i * 0.28}s` } as CSSProperties}>
              <path className="left" d="M12 20C5 15 3 11.500 3 8.500A4.500 4.500 0 0 1 12 7l-2 3.500 3.500 2.500z" />
              <path className="right" d="M12 20C19 15 21 11.500 21 8.500A4.500 4.500 0 0 0 12 7l-2 3.500 3.500 2.500z" />
            </svg>
          ))}
        </div>
      )}
      <Bar filled={filled} total={total} />
      <p className="win-text">
        {filled / total > 0.6 ? 'So close! ' : ''}Try the same puzzle again with {LIVES} new lives{keepsClock ? '. The clock keeps running.' : ' and a fresh clock.'}
      </p>
    </Window>
  );
}

/* ---------- levels ---------- */
type LevelsProps = Base & {
  level?: number; free: number | null; unlocked: number; progress: Progress; best: Record<string, number>; top: ReactNode;
  back: { label: string; onClick: () => void } | null; onLevel: (level: number) => void; onFree: (l: number) => void;
};
export function LevelsWindow({ open, onClose, level, free, unlocked, progress, best, top, back, onLevel, onFree }: LevelsProps) {
  const [tab, setTab] = useState<'path' | 'free'>('path');
  const stars = (steps: typeof PATH) => steps.reduce((sum, step) => sum + (progress[step.level]?.s ?? 0), 0);
  return (
    <Window
      id="menu" title="Levels" size="large" open={open} onClose={onClose}
      foot={back && <button className="btn main" onClick={back.onClick}>{back.label}</button>}
    >
      {top}
      <div className="menu-head">
        <div className="tabs well" role="group" aria-label="Kind of game">
          <button className="btn" aria-pressed={tab === 'path'} onClick={() => setTab('path')}>The path</button>
          <button className="btn" aria-pressed={tab === 'free'} onClick={() => setTab('free')}>Free play</button>
        </div>
        <span className="total" aria-label={`${stars(PATH)} of ${PATH.length * 3} stars`}><Star3D />{stars(PATH)}<small>/ {PATH.length * 3}</small></span>
      </div>
      <div hidden={tab !== 'path'}>
        {CHAPTERS.map((chapter, c) => {
          const steps = PATH.filter((step) => step.chapter === c);
          return (
            <section key={chapter.name} className="chapter well">
              <h3>{chapter.name}<small>{stars(steps)} of {steps.length * 3} stars</small></h3>
              <div className="path">
                {steps.map((step) => {
                  const done = progress[step.level], shut = step.level > unlocked, next = step.level === unlocked && !done;
                  return (
                    <button
                      key={step.level}
                      className={`step s-${step.style}${done ? ' done' : next ? ' next' : ''}`}
                      data-style={step.style}
                      data-level={step.level}
                      data-focus={step.level === (level ?? unlocked) || undefined}
                      disabled={shut}
                      aria-current={step.level === level || undefined}
                      aria-label={`Level ${step.level}, ${styleName(step.style)}${shut ? ', locked' : done ? `, ${done.s} of 3 stars, best ${clock(done.t)}` : ''}`}
                      onClick={() => onLevel(step.level)}
                    >
                      <span className="face">{step.level}</span>
                      {shut ? <Icon d={ICONS.lock} /> : <Stars count={done?.s ?? 0} />}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      <div id="levels" hidden={tab !== 'free'}>
        {LEVELS.map(({ name, about }, l) => (
          <button key={name} className="btn" data-l={l} aria-current={free === l || undefined} onClick={() => onFree(l)}>
            <span className="pips" aria-hidden="true">{LEVELS.map((_, n) => <i key={n} className={n <= l ? 'on' : undefined} />)}</span>
            <span><b>{name}</b><small>{about}</small></span>
            {best[name] !== undefined && <em>Best {clock(best[name])}</em>}
          </button>
        ))}
      </div>
      <p className="legal"><a href="/?welcome">About the game</a><a href="/privacy">Privacy</a></p>
    </Window>
  );
}

/* ---------- art styles ---------- */
/** Two trays for a card in the Styles window. Between them they show every kind of tile. */
const SAMPLE: [digit: number, kind: string][][] = [
  [[7, 'lit'], [2, 'lit'], [5, 'lit'], [1, 'given'], [0, ''], [8, ''], [0, 'peer'], [4, 'given'], [6, 'given']],
  [[3, 'given'], [9, 'same'], [0, ''], [0, ''], [5, 'given'], [1, ''], [8, 'given'], [2, 'sel'], [0, 'peer']],
];

/** An art style on a card. */
export function StyleCard({ id, name, chosen, onPick }: { id: StyleId; name: string; chosen: boolean; onPick: () => void }) {
  return (
    <button className={`card s-${id}`} data-style={id} aria-pressed={chosen} aria-label={name} data-focus={chosen || undefined} onClick={onPick}>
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

export function StylesWindow({ open, onClose, style, fixed, onPick }: Base & { style: StyleId; fixed: boolean; onPick: (id: StyleId | null) => void }) {
  return (
    <Window
      id="styles" title="Art styles" size="large" open={open} onClose={onClose}
      foot={<button className="btn main" aria-pressed={!fixed} onClick={() => onPick(null)}>{fixed ? 'Change with each level' : 'Changing with each level'}</button>}
    >
      <div className="cards">
        {open && STYLES.map(({ id, name }) => <StyleCard key={id} id={id} name={name} chosen={id === style} onPick={() => onPick(id)} />)}
      </div>
    </Window>
  );
}
