import { createHmac, timingSafeEqual } from 'node:crypto';
import { getSecret } from './auth';
import { LIVES, PATH } from './levels';
import { solve } from './sudoku';

/**
 * A run is a signed note of when a level was opened. The browser keeps it and hands it back with the result.
 * It can't be edited, so nobody can send a result for a level they opened a moment ago.
 */
const sign = (text: string) => createHmac('sha256', getSecret()).update(`run:${text}`).digest('base64url');

export function startRun(level: number): string {
  const text = `${level}.${Date.now()}`;
  return `${text}.${sign(text)}`;
}

function readRun(run: string): { level: number; startedAt: number } | null {
  const [level, startedAt, signature = ''] = run.split('.');
  const given = Buffer.from(signature), expected = Buffer.from(sign(`${level}.${startedAt}`));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return { level: +level, startedAt: +startedAt };
}

const FASTEST_MOVE = 0.6; // seconds per empty box; quicker than this isn't a person solving it
const solutions = new Map<number, string>();

export const isLevel = (level: unknown): level is number => Number.isInteger(level) && !!PATH[(level as number) - 1];
const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 1e7;

export type Result = { run: string; values: number[]; seconds: number; mistakes: number };

/** Returns the checked result, or null if it can't be a real finish. */
export function checkResult(body: Partial<Result> | null): { level: number; seconds: number; mistakes: number } | null {
  if (typeof body?.run !== 'string' || !Array.isArray(body.values) || !isCount(body.seconds) || !isCount(body.mistakes)) return null;
  const run = readRun(body.run);
  if (!run || !isLevel(run.level) || body.mistakes >= LIVES) return null;

  const given = [...PATH[run.level - 1].given].map(Number);
  if (!solutions.has(run.level)) solutions.set(run.level, solve(given, 1).solution.join(''));
  if (body.values.join('') !== solutions.get(run.level)) return null;

  const least = given.filter((d) => !d).length * FASTEST_MOVE;
  if (body.seconds < least || Date.now() - run.startedAt < least * 1000) return null;
  return { level: run.level, seconds: body.seconds, mistakes: body.mistakes };
}
