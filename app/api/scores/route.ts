import type { NextRequest } from 'next/server';
import { getAuth, getUser, signInReady } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { pointsFor } from '@/lib/points';
import { checkResult, isLevel } from '@/lib/runs';
import { getBoard, getName } from '@/lib/scoreboard';

/** The scoreboard for one ?level=, or for all levels together. */
export async function GET(request: NextRequest) {
  if (!signInReady) return Response.json({ rows: [] });
  await getAuth(); // creates the tables on a new database
  const asked = request.nextUrl.searchParams.get('level');
  const level = asked === null ? null : Number(asked);
  if (level !== null && !isLevel(level)) return Response.json({ error: 'No such level.' }, { status: 400 });
  const user = await getUser(request);
  return Response.json({ rows: await getBoard(level, user?.id ?? null) });
}

/** Saves a finished level. Only the first finish counts, because the puzzle is the same every time. */
export async function POST(request: Request) {
  const user = await getUser(request);
  if (!user) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  const result = checkResult(await request.json().catch(() => null));
  if (!result) return Response.json({ error: 'This result could not be checked.' }, { status: 422 });

  const { level, seconds, mistakes } = result;
  await getName(user); // the scoreboard only lists players with a name
  const saved = await getDb()
    .insertInto('score')
    .values({ user_id: user.id, level, points: pointsFor(level, seconds, mistakes), seconds, mistakes })
    .onConflict((c) => c.doNothing())
    .returning('level')
    .executeTakeFirst();
  const you = (await getBoard(level, user.id)).find((row) => row.you)!;
  return Response.json({ first: !!saved, points: you.points, place: you.place });
}
