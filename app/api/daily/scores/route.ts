import { getAuth, getUser, signInReady } from '@/lib/auth';
import { dailyDb, getDailyBoard, getStreak, openDay } from '@/lib/daily';
import { dailyPuzzle, dayOf } from '@/lib/daily-puzzle';
import { scorePoints } from '@/lib/points';
import { checkFinish, readRun } from '@/lib/runs';
import { getName } from '@/lib/scoreboard';

const MOST_POINTS = 1000;

/** Today's scoreboard, and the player's streak if they are signed in. */
export async function GET(request: Request) {
  const day = dayOf(Date.now());
  if (!signInReady) return Response.json({ day, rows: [], streak: null });
  await getAuth(); // creates the tables on a new database
  const user = await getUser(request);
  const [rows, streak] = await Promise.all([getDailyBoard(day, user?.id ?? null), user && getStreak(user.id, day)]);
  return Response.json({ day, rows, streak });
}

/** Saves a finished daily puzzle. Only the first finish counts. */
export async function POST(request: Request) {
  const user = await getUser(request);
  if (!user) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  const body = await request.json().catch(() => null);
  const run = typeof body?.run === 'string' ? readRun(body.run) : null;
  const day = run && openDay(run.subject);
  const puzzle = day && dailyPuzzle(day);
  const finish = puzzle && checkFinish(puzzle.given, run.startedAt, body);
  if (!finish) return Response.json({ error: 'This result could not be checked.' }, { status: 422 });

  const { seconds, mistakes, hints } = finish;
  await getName(user); // the scoreboard only lists players with a name
  const saved = await dailyDb()
    .insertInto('daily_score')
    .values({ user_id: user.id, day, points: scorePoints(MOST_POINTS, puzzle.target, seconds, mistakes, hints), seconds, mistakes, hints })
    .onConflict((c) => c.doNothing())
    .returning('day')
    .executeTakeFirst();
  const [rows, streak] = await Promise.all([getDailyBoard(day, user.id), getStreak(user.id, dayOf(Date.now()))]);
  const you = rows.find((row) => row.you)!;
  const next = rows.findLast((row) => row.place < you.place);
  return Response.json({
    first: !!saved, points: you.points, place: you.place, streak,
    ahead: next ? { name: next.name, points: next.points } : null,
  });
}
