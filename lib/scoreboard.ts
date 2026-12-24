import { sql } from 'kysely';
import { getDb } from './db';

export type Row = { place: number; name: string; points: number; seconds: number; levels: number; you: boolean };
const SHOWN = 50;

/** The best players on one level, or on all levels added up, plus the player's own row if it is further down. */
export async function getBoard(level: number | null, userId: string | null): Promise<Row[]> {
  const only = level === null ? sql`` : sql`where s.level = ${level}`;
  const { rows } = await sql<Row>`
    with totals as (
      select s.user_id, sum(s.points)::int as points, sum(s.seconds)::int as seconds, count(*)::int as levels
      from score s ${only} group by s.user_id
    ), ranked as (
      select *, rank() over (order by points desc, seconds)::int as place from totals
    )
    select r.place, p.name, r.points, r.seconds, r.levels, coalesce(r.user_id = ${userId}::text, false) as you
    from ranked r join player p on p.user_id = r.user_id
    where r.place <= ${SHOWN} or r.user_id = ${userId}::text
    order by r.place, p.name`.execute(getDb());
  return rows;
}

/** Trims a scoreboard name, and drops invisible characters. Returns null if it can't be used. */
export function cleanName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const clean = name.normalize('NFKC').replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim();
  const length = [...clean].length;
  return length >= 2 && length <= 20 ? clean : null;
}

/** The player's scoreboard name. It starts as their first name, never their full name or email address. */
export async function getName(user: { id: string; name: string }): Promise<string> {
  const first = cleanName([...(user.name.trim().split(/\s+/)[0] ?? '')].slice(0, 20).join('')) ?? 'Player';
  const db = getDb();
  await db.insertInto('player').values({ user_id: user.id, name: first }).onConflict((c) => c.doNothing()).execute();
  return (await db.selectFrom('player').select('name').where('user_id', '=', user.id).executeTakeFirstOrThrow()).name;
}
