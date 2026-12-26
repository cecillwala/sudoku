import type { Move, StyleId } from './levels';

export type { Move };

/** A move of a rival's, without saying which number it was. `right` is 0 when a right number was taken out again. */
export type Step = [seconds: number, box: number, right: 0 | 1];

export const MOST_MOVES = 1000;

/** The finished board if these moves can really be played on this puzzle, or null. */
export function playMoves(given: string, moves: unknown, seconds: number): number[] | null {
  if (!Array.isArray(moves) || moves.length > MOST_MOVES) return null;
  const board = [...given].map(Number);
  let time = 0;
  for (const move of moves) {
    if (!Array.isArray(move) || move.length !== 3 || !move.every(Number.isInteger)) return null;
    const [t, box, digit] = move as Move;
    if (t < time || t > seconds || given[box] !== '0' || digit < 0 || digit > 9) return null;
    time = t;
    board[box] = digit;
  }
  return board;
}

export function toSteps(moves: Move[], solution: number[]): Step[] {
  const right = new Set<number>();
  const steps: Step[] = [];
  for (const [t, box, digit] of moves) {
    const now = digit === solution[box];
    if (now === right.has(box)) continue;
    if (now) right.add(box);
    else right.delete(box);
    steps.push([t, box, now ? 1 : 0]);
  }
  return steps;
}

/** The boxes a rival had right after this many seconds. */
export function boxesAt(steps: Step[], seconds: number): Set<number> {
  const boxes = new Set<number>();
  for (const [t, box, right] of steps) {
    if (t > seconds) break;
    if (right) boxes.add(box);
    else boxes.delete(box);
  }
  return boxes;
}

export function clock(total: number) {
  const h = Math.floor(total / 3600), m = Math.floor(total / 60) % 60, s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export type RaceResult = { name: string; seconds: number; mistakes: number; hints: number };
/** A challenge as a friend's browser gets it. */
export type Challenge = RaceResult & {
  id: string;
  subject: string; // "12" for a level, or "d2026-12-26" for a daily puzzle
  title: string;
  day: string | null; // set if it is a daily puzzle
  given: string;
  style: StyleId;
  target: number;
  steps: Step[];
  results: RaceResult[]; // friends who have finished it, fastest first
};
