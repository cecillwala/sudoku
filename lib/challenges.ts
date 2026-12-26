import { randomInt } from 'node:crypto';
import { sql } from 'kysely';
import { getAuth } from './auth';
import { dailyPuzzle } from './daily-puzzle';
import { dailyDb, openDay } from './daily';
import { PATH, type StyleId } from './levels';
import { toSteps, type Challenge, type Move } from './race';
import { solve } from './sudoku';

const LETTERS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // none that look alike
export const newId = () => Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const isId = (id: string) => /^[a-zA-Z0-9]{10}$/.test(id);

/** How long a link works, in days. */
export const KEPT = 60;
/** How many friends can put a time on one challenge. */
export const MOST_RESULTS = 100;

/** The puzzle a challenge can be made from: a path level, or a daily puzzle that is still open. */
export function puzzleFor(subject: unknown): { given: string; style: StyleId; target: number } | null {
  if (typeof subject !== 'string') return null;
  const day = openDay(subject);
  return day ? dailyPuzzle(day) : /^\d+$/.test(subject) ? (PATH[+subject - 1] ?? null) : null;
}

export async function getChallenge(id: string): Promise<Challenge | null> {
  if (!isId(id)) return null;
  await getAuth(); // creates the tables on a new database
  const db = dailyDb();
  const found = await db
    .selectFrom('challenge').selectAll()
    .where('id', '=', id).where(sql<boolean>`created_at > now() - ${KEPT} * interval '1 day'`)
    .executeTakeFirst();
  if (!found) return null;
  const results = await db
    .selectFrom('challenge_result').select(['name', 'seconds', 'mistakes', 'hints'])
    .where('challenge_id', '=', id).orderBy('seconds').orderBy(sql`finished_at`).execute();
  const { name, subject, given, target, seconds, mistakes, hints } = found;
  const day = subject.startsWith('d') ? subject.slice(1) : null;
  return {
    id, subject, name, given, target, seconds, mistakes, hints, results, day,
    title: day ? 'Daily puzzle' : `Level ${subject}`,
    style: found.style as StyleId,
    steps: toSteps(JSON.parse(found.moves) as Move[], solve([...given].map(Number), 1).solution),
  };
}

/** Links are made and answered without signing in, so one address can only do so many an hour. */
const LIMIT = 60;
const uses = new Map<string, number>();
let hour = 0;
export function tooMany(request: Request): boolean {
  const now = Math.floor(Date.now() / 3_600_000);
  if (now !== hour) uses.clear();
  hour = now;
  const from = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ?? 'unknown';
  const used = (uses.get(from) ?? 0) + 1;
  uses.set(from, used);
  return used > LIMIT;
}
