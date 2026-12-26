import { sql } from 'kysely';
import { getAuth, getUser } from '@/lib/auth';
import { KEPT, newId, puzzleFor, tooMany } from '@/lib/challenges';
import { dailyDb } from '@/lib/daily';
import { playMoves } from '@/lib/race';
import { checkFinish } from '@/lib/runs';
import { cleanName, getName } from '@/lib/scoreboard';

/** Makes a challenge from a finished game. Players who aren't signed in give a name themselves. */
export async function POST(request: Request) {
  if (tooMany(request)) return Response.json({ error: 'That’s a lot of challenges. Try again in an hour.' }, { status: 429 });
  const body = await request.json().catch(() => null);
  const puzzle = puzzleFor(body?.subject);
  const values = puzzle && playMoves(puzzle.given, body.moves, body.seconds);
  const finish = values && checkFinish(puzzle.given, 0, { ...body, values });
  if (!finish) return Response.json({ error: 'This game can’t be turned into a challenge.' }, { status: 422 });

  await getAuth(); // creates the tables on a new database
  const user = await getUser(request);
  const name = user ? await getName(user) : cleanName(body.name);
  if (!name) return Response.json({ error: 'Use a name of 2 to 20 characters.' }, { status: 400 });

  const db = dailyDb(), id = newId();
  await db.deleteFrom('challenge').where(sql<boolean>`created_at < now() - ${KEPT} * interval '1 day'`).execute();
  await db
    .insertInto('challenge')
    .values({
      id, user_id: user?.id ?? null, name, subject: body.subject, given: puzzle.given, style: puzzle.style, target: puzzle.target,
      ...finish, moves: JSON.stringify(body.moves),
    })
    .execute();
  return Response.json({ id });
}
