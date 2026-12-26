import { sql } from 'kysely';
import { getDb } from './db';

/** `id` stands for a player in public, so account ids never leave the server. */
export type Row = { id: string; place: number; name: string; points: number; seconds: number; levels: number; you: boolean };
/** One level in a comparison. A side that hasn't finished it is null. */
export type Duel = { level: number; theirs: number | null; yours: number | null };
export type Rival = { name: string; place: number; points: number; levels: number; duels: Duel[] };
const SHOWN = 50;

/** The public id for a player, given a reference to their account id. */
export const publicId = (userId: string) => sql<string>`md5(${sql.ref(userId)})`;

/** Everyone's place, on one level or on all levels added up. Equal points go to the faster player. */
const ranked = (level: number | null) => sql`
  ranked as (
    select s.user_id, sum(s.points)::int as points, sum(s.seconds)::int as seconds, count(*)::int as levels,
      rank() over (order by sum(s.points) desc, sum(s.seconds))::int as place
    from score s ${level === null ? sql`` : sql`where s.level = ${level}`} group by s.user_id
  )`;

/** The best players, plus the player's own row and the one just above it if they are further down. */
export async function getBoard(level: number | null, userId: string | null): Promise<Row[]> {
  const { rows } = await sql<Row>`
    with ${ranked(level)}, mine as (select place from ranked where user_id = ${userId}::text)
    select ${publicId('r.user_id')} as id, r.place, p.name, r.points, r.seconds, r.levels,
      coalesce(r.user_id = ${userId}::text, false) as you
    from ranked r join player p on p.user_id = r.user_id
    where r.place <= ${SHOWN} or r.user_id = ${userId}::text
      or r.place = (select max(place) from ranked where place < (select place from mine))
    order by r.place, p.name`.execute(getDb());
  return rows;
}

export async function getPlace(level: number | null, userId: string): Promise<number | null> {
  const { rows } = await sql<{ place: number }>`
    with ${ranked(level)} select place from ranked where user_id = ${userId}`.execute(getDb());
  return rows[0]?.place ?? null;
}

/** Another player's results, side by side with your own. */
export async function getRival(id: string, userId: string | null): Promise<Rival | null> {
  const { rows } = await sql<Omit<Rival, 'duels'> & { user_id: string }>`
    with ${ranked(null)}
    select r.user_id, p.name, r.place, r.points, r.levels
    from ranked r join player p on p.user_id = r.user_id where ${publicId('r.user_id')} = ${id}`.execute(getDb());
  if (!rows.length) return null;
  const { user_id, ...rival } = rows[0];
  const scores = await getDb()
    .selectFrom('score').select(['user_id', 'level', 'points'])
    .where('user_id', 'in', userId ? [user_id, userId] : [user_id]).orderBy('level').execute();
  const pointsOf = (who: string | null, level: number) => scores.find((s) => s.user_id === who && s.level === level)?.points ?? null;
  const levels = [...new Set(scores.map((s) => s.level))];
  return { ...rival, duels: levels.map((level) => ({ level, theirs: pointsOf(user_id, level), yours: pointsOf(userId, level) })) };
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
