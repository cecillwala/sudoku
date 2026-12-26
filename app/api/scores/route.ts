import type { NextRequest } from 'next/server';
import { getAuth, getUser, signInReady } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { pointsFor } from '@/lib/points';
import { checkLevel, isLevel } from '@/lib/runs';
import { getBoard, getName, getPlace } from '@/lib/scoreboard';

/** What a finish did. `was` and `overall` are the places on the board for all levels, before and after. */
export type Saved = {
  first: boolean; points: number; place: number;
  was: number | null; overall: number;
  next: { name: string; points: number } | null; // who is just above, and how many points ahead
};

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
  const result = checkLevel(await request.json().catch(() => null));
  if (!result) return Response.json({ error: 'This result could not be checked.' }, { status: 422 });

  const { level, seconds, mistakes, hints } = result;
  await getName(user); // the scoreboard only lists players with a name
  const was = await getPlace(null, user.id);
  const added = await getDb()
    .insertInto('score')
    .values({ user_id: user.id, level, points: pointsFor(level, seconds, mistakes, hints), seconds, mistakes, hints })
    .onConflict((c) => c.doNothing())
    .returning('level')
    .executeTakeFirst();

  const you = (await getBoard(level, user.id)).find((row) => row.you)!;
  const all = await getBoard(null, user.id);
  const at = all.findIndex((row) => row.you);
  const above = all.slice(0, at).findLast((row) => row.place < all[at].place);
  const saved: Saved = {
    first: !!added, points: you.points, place: you.place, was, overall: all[at].place,
    next: above ? { name: above.name, points: above.points - all[at].points } : null,
  };
  return Response.json(saved);
}
