import { createHmac } from 'node:crypto';
import { CHAPTERS, PATH, STYLES, type StyleId } from './levels';

export type Daily = { day: string; given: string; style: StyleId; target: number; difficulty: string };

/** The day everyone is on, as a UTC date such as "2026-12-26". */
export const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);
export const DAY_MS = 86_400_000;

/** The chapter each weekday is as hard as, from Sunday. The week starts easy and ends with the hardest puzzle. */
const WEEK = [4, 1, 1, 2, 2, 3, 3];

/** Random numbers that are always the same for the same day. The secret keeps players from working out tomorrow's. */
function randomFor(day: string) {
  let count = 0;
  return (below: number) => {
    const bytes = createHmac('sha256', process.env.BETTER_AUTH_SECRET ?? '').update(`daily:${day}:${count++}`).digest();
    return bytes.readUInt32BE() % below;
  };
}

/**
 * A new puzzle for each day, made from one of the path's puzzles by swapping its digits, rows and columns around.
 * That keeps it exactly as hard, with one solution and no guessing, but nobody can recognise it.
 */
export function dailyPuzzle(day: string): Daily {
  const random = randomFor(day);
  const mixed = (list: number[]) => {
    const left = list.slice();
    return list.map(() => left.splice(random(left.length), 1)[0]);
  };
  /** An order for the nine rows or columns that keeps each group of three together. */
  const order = () => mixed([0, 1, 2]).flatMap((group) => mixed([0, 1, 2]).map((n) => group * 3 + n));

  const date = new Date(`${day}T00:00:00Z`);
  const chapter = WEEK[date.getUTCDay()];
  const choices = PATH.filter((level) => level.chapter === chapter);
  const base = choices[random(choices.length)];
  const digits = [0, ...mixed([1, 2, 3, 4, 5, 6, 7, 8, 9])], rows = order(), cols = order(), turned = random(2);
  const given = rows.flatMap((r) => cols.map((c) => digits[+base.given[turned ? c * 9 + r : r * 9 + c]])).join('');
  return {
    day, given,
    style: STYLES[(date.getTime() / DAY_MS) % STYLES.length].id,
    target: base.target,
    difficulty: CHAPTERS[chapter].name,
  };
}
