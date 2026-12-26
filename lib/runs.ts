import { createHmac, timingSafeEqual } from 'node:crypto';
import { getSecret } from './auth';
import { LIVES, PATH } from './levels';
import { solve } from './sudoku';

/**
 * A run is a signed note of when a puzzle was opened. The browser keeps it and hands it back with the result.
 * It can't be edited, so nobody can send a result for a puzzle they opened a moment ago.
 * The subject says which puzzle: a level number, or a name of its own without dots.
 */
const sign = (text: string) => createHmac('sha256', getSecret()).update(`run:${text}`).digest('base64url');

export function startRun(subject: number | string): string {
  const text = `${subject}.${Date.now()}`;
  return `${text}.${sign(text)}`;
}

export function readRun(run: unknown): { subject: string; startedAt: number } | null {
  if (typeof run !== 'string') return null;
  const [subject, startedAt, signature = ''] = run.split('.');
  const given = Buffer.from(signature), expected = Buffer.from(sign(`${subject}.${startedAt}`));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return { subject, startedAt: +startedAt };
}

const FASTEST_MOVE = 0.6; // seconds per empty box; quicker than this isn't a person solving it
const solutions = new Map<string, string>();
const MOST_REMEMBERED = 200;

function solutionOf(given: string): string {
  let solution = solutions.get(given);
  if (!solution) {
    if (solutions.size >= MOST_REMEMBERED) solutions.clear();
    solutions.set(given, (solution = solve([...given].map(Number), 1).solution.join('')));
  }
  return solution;
}

export const isLevel = (level: unknown): level is number => Number.isInteger(level) && !!PATH[(level as number) - 1];
const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 1e7;

/** What the browser reports about a finished puzzle. */
export type Finish = { values: number[]; seconds: number; mistakes: number; hints?: number };
export type Checked = { seconds: number; mistakes: number; hints: number };

/** Returns the checked result, or null if it can't be a real finish of this puzzle. */
export function checkFinish(given: string, startedAt: number, body: Partial<Finish> | null): Checked | null {
  if (!body || !Array.isArray(body.values)) return null;
  const { values, seconds, mistakes, hints = 0 } = body; // pages opened before there were hints don't send any
  if (!isCount(seconds) || !isCount(mistakes) || !isCount(hints) || mistakes >= LIVES) return null;
  if (values.join('') !== solutionOf(given)) return null;

  const least = [...given].filter((d) => d === '0').length * FASTEST_MOVE;
  if (seconds < least || Date.now() - startedAt < least * 1000) return null;
  return { seconds, mistakes, hints };
}

/** The same for a level on the path, which the run names. */
export function checkLevel(body: (Partial<Finish> & { run?: unknown }) | null): (Checked & { level: number }) | null {
  const run = readRun(body?.run);
  const level = Number(run?.subject);
  if (!run || !isLevel(level)) return null;
  const checked = checkFinish(PATH[level - 1].given, run.startedAt, body);
  return checked && { level, ...checked };
}
