import { sql } from 'kysely';
import { DAY_MS, dayOf } from './daily-puzzle';
import { getDb } from './db';
import { publicId, type Row } from './scoreboard';
import { streakOf, type Streak } from './streak';

/** One player's result on one day's puzzle. As with levels, only the first finish counts. */
type DailyRow = { user_id: string; day: string; points: number; seconds: number; mistakes: number; hints: number };
type ChallengeRow = {
  id: string; user_id: string | null; name: string;
  subject: string; // "12" for a level, or "d2026-12-26" for a daily puzzle
  given: string; style: string; target: number; seconds: number; mistakes: number; hints: number; moves: string;
};
type ChallengeResultRow = {
  challenge_id: string;
  player: string; // the account, or a random id from the browser of someone who isn't signed in
  user_id: string | null; name: string; seconds: number; mistakes: number; hints: number;
};
type Tables = { daily_score: DailyRow; challenge: ChallengeRow; challenge_result: ChallengeResultRow };
export const dailyDb = () => getDb().withTables<Tables>();

/** Needs the sign-in tables to exist already. Only ever adds tables, so saved scores are left alone. */
export async function createDailyTables() {
  const db = dailyDb();
  await db.schema
    .createTable('daily_score')
    .ifNotExists()
    .addColumn('user_id', 'text', (c) => c.notNull().references('user.id').onDelete('cascade'))
    .addColumn('day', 'text', (c) => c.notNull())
    .addColumn('points', 'integer', (c) => c.notNull())
    .addColumn('seconds', 'integer', (c) => c.notNull())
    .addColumn('mistakes', 'integer', (c) => c.notNull())
    .addColumn('hints', 'integer', (c) => c.notNull())
    .addColumn('finished_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addPrimaryKeyConstraint('daily_score_pkey', ['user_id', 'day'])
    .execute();
  await db.schema.createIndex('daily_score_day').ifNotExists().on('daily_score').column('day').execute();
  await db.schema
    .createTable('challenge')
    .ifNotExists()
    .addColumn('id', 'text', (c) => c.primaryKey())
    .addColumn('user_id', 'text', (c) => c.references('user.id').onDelete('cascade'))
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('subject', 'text', (c) => c.notNull())
    .addColumn('given', 'text', (c) => c.notNull())
    .addColumn('style', 'text', (c) => c.notNull())
    .addColumn('target', 'integer', (c) => c.notNull())
    .addColumn('seconds', 'integer', (c) => c.notNull())
    .addColumn('mistakes', 'integer', (c) => c.notNull())
    .addColumn('hints', 'integer', (c) => c.notNull())
    .addColumn('moves', 'text', (c) => c.notNull())
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema
    .createTable('challenge_result')
    .ifNotExists()
    .addColumn('challenge_id', 'text', (c) => c.notNull().references('challenge.id').onDelete('cascade'))
    .addColumn('player', 'text', (c) => c.notNull())
    .addColumn('user_id', 'text', (c) => c.references('user.id').onDelete('cascade'))
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('seconds', 'integer', (c) => c.notNull())
    .addColumn('mistakes', 'integer', (c) => c.notNull())
    .addColumn('hints', 'integer', (c) => c.notNull())
    .addColumn('finished_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addPrimaryKeyConstraint('challenge_result_pkey', ['challenge_id', 'player'])
    .execute();
}

const SHOWN = 50;

/** The best players on one day, plus the player's own row and the next one up if they are further down. */
export async function getDailyBoard(day: string, userId: string | null): Promise<Row[]> {
  const { rows } = await sql<Row>`
    with ranked as (
      select *, rank() over (order by points desc, seconds)::int as place from daily_score where day = ${day}
    ), mine as (select place from ranked where user_id = ${userId}::text)
    select ${publicId('r.user_id')} as id, r.place, p.name, r.points, r.seconds, 1 as levels,
      coalesce(r.user_id = ${userId}::text, false) as you
    from ranked r join player p on p.user_id = r.user_id
    where r.place <= ${SHOWN} or r.user_id = ${userId}::text
      or r.place = (select max(place) from ranked where place < (select place from mine))
    order by r.place, p.name`.execute(getDb());
  return rows;
}

export async function getStreak(userId: string, today: string): Promise<Streak> {
  const rows = await dailyDb().selectFrom('daily_score').select('day').where('user_id', '=', userId).execute();
  return streakOf(rows.map((row) => row.day), today);
}

/** The day a run was for, if its result can still count: until the end of the day after, for anyone playing past midnight. */
export function openDay(subject: string): string | null {
  const now = Date.now();
  return [now, now - DAY_MS].map(dayOf).find((day) => subject === `d${day}`) ?? null;
}
