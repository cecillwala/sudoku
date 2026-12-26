'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { play, setVolume } from '@/lib/sound';
import { Icon, ICONS } from './Windows';
import './volume.css';

const MUTE_KEY = 'sudoku.muted', VOLUME_KEY = 'sudoku.volume';
const STEP = 5, SAMPLE_GAP = 130; // percent, and milliseconds between the sounds heard while dragging

function load(key: string): unknown {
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
    // Private windows can refuse storage. The volume then lasts until the page closes.
  }
}

export type Volume = { percent: number; quiet: boolean; toggle: () => void; change: (percent: number) => void };

/** How loud the game is, kept in this browser. Muting keeps the level for later. */
export function useVolume(): Volume {
  const [percent, setPercent] = useState(100);
  const [quiet, setQuiet] = useState(false);
  const sample = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const saved = load(VOLUME_KEY), level = typeof saved === 'number' ? Math.min(100, Math.max(0, saved)) : 100;
    const muted = load(MUTE_KEY) === true || !level;
    setPercent(level);
    setQuiet(muted);
    setVolume(muted ? 0 : level / 100);
    return () => clearTimeout(sample.current);
  }, []);

  function set(level: number, muted: boolean) {
    setPercent(level);
    setQuiet(muted);
    setVolume(muted ? 0 : level / 100);
    store(VOLUME_KEY, level);
    store(MUTE_KEY, muted);
    // One sound at a time while dragging, always ending on the level that was picked.
    sample.current ??= setTimeout(() => {
      sample.current = undefined;
      play('fit', { digit: 5 });
    }, SAMPLE_GAP);
  }

  return {
    percent, quiet,
    toggle: () => set(percent || 50, !quiet),
    change: (level) => set(level, level === 0),
  };
}

/** A mute button and a slider. */
export function VolumeBar({ volume: { percent, quiet, toggle, change } }: { volume: Volume }) {
  const shown = quiet ? 0 : percent;
  return (
    <div className="volume">
      <button className="volume-mute" aria-label="Mute" aria-pressed={quiet} title={quiet ? 'Turn sound on' : 'Mute'} onClick={toggle}>
        <Icon d={quiet ? ICONS.quiet : ICONS.sound} />
      </button>
      <input
        type="range" min={0} max={100} step={STEP} value={shown} aria-label="Volume" aria-valuetext={`${shown}%`}
        style={{ '--v': shown / 100 } as CSSProperties} onChange={(e) => change(+e.target.value)}
      />
      <output>{shown}%</output>
    </div>
  );
}

/** The header's sound button, which opens the volume bar below it. */
export function VolumeButton({ volume }: { volume: Volume }) {
  const button = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  function place() {
    const from = button.current!.getBoundingClientRect(), box = panel.current!;
    const left = from.left + from.width / 2 - box.offsetWidth / 2;
    box.style.left = `${Math.max(10, Math.min(left, innerWidth - box.offsetWidth - 10))}px`;
    box.style.top = `${from.bottom + 12}px`;
  }
  useEffect(() => {
    const close = () => panel.current?.hidePopover?.();
    addEventListener('resize', close);
    return () => removeEventListener('resize', close);
  }, []);
  return (
    <>
      <button id="sound" className="ic" ref={button} popoverTarget="volume" aria-label="Volume" title="Volume (M mutes)">
        <Icon d={volume.quiet ? ICONS.quiet : ICONS.sound} />
      </button>
      <div
        id="volume" ref={panel} popover="auto" role="group" aria-label="Volume"
        onToggle={(e) => {
          if (e.newState !== 'open') return;
          place();
          panel.current?.querySelector('input')?.focus();
        }}
        onKeyDown={(e) => e.key !== 'Escape' && e.key.toLowerCase() !== 'm' && e.stopPropagation()} // arrows move the slider, not the board
      >
        <VolumeBar volume={volume} />
      </div>
    </>
  );
}
