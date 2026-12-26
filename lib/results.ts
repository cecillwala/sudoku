import type { Saved } from '@/app/api/scores/route';
import type { LevelResult } from './levels';

/**
 * Browser side of the scoreboard: remembers when a level was opened, and sends finished levels in.
 * A result waits in localStorage until the player is signed in and online.
 */
type Run = { level: number; run: string };
type Waiting = Pick<LevelResult, 'level' | 'seconds' | 'mistakes' | 'hints' | 'values'> & Run;

const RUN_KEY = 'sudoku.run';
const WAITING_KEY = 'sudoku.waiting';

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
    // Private windows can refuse storage. Results are then sent straight away or not at all.
  }
}

const send = (url: string, body: unknown) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

let current: Promise<Run | null> = Promise.resolve(null);

export function openLevel(level: number, resumed: boolean) {
  const kept = resumed ? load<Run>(RUN_KEY) : null;
  if (kept?.level === level) {
    current = Promise.resolve(kept);
    return;
  }
  current = send('/api/runs', { level })
    .then(async (response) => {
      const token = response.ok && (await response.json()).run;
      if (!token) return null; // the scoreboard isn't set up
      const run: Run = { level, run: token };
      store(RUN_KEY, run);
      return run;
    })
    .catch(() => null);
}

/** Sends one result. Returns null if it should be tried again later, or 'refused' if it never will count. */
async function submit(result: Waiting): Promise<Saved | 'refused' | null> {
  try {
    const response = await send('/api/scores', result);
    if (response.ok) return await response.json();
    return response.status === 422 ? 'refused' : null;
  } catch {
    return null;
  }
}

const isWaitingFor = (level: number) => (result: Waiting) => result.level === level;

/** Saves a finished level. Returns null if the server didn't take it, in which case it may be waiting. */
export async function finishLevel({ level, seconds, mistakes, hints, values }: LevelResult): Promise<Saved | null> {
  const run = await current;
  if (run?.level !== level) return null;
  const waiting = load<Waiting[]>(WAITING_KEY) ?? [];
  // Only the first finish of a level counts, so a later one never replaces it.
  const result = waiting.find(isWaitingFor(level)) ?? { level, seconds, mistakes, hints, values, run: run.run };
  if (!waiting.includes(result)) store(WAITING_KEY, [...waiting, result]);
  const saved = await submit(result);
  if (saved) forget(level);
  return saved === 'refused' ? null : saved;
}

const forget = (level: number) =>
  store(WAITING_KEY, (load<Waiting[]>(WAITING_KEY) ?? []).filter((result) => !isWaitingFor(level)(result)));

/** Sends in everything that was finished while signed out or offline. */
export async function sendWaiting() {
  for (const result of load<Waiting[]>(WAITING_KEY) ?? []) {
    if (await submit(result)) forget(result.level);
  }
}
