import { getUser } from '@/lib/auth';
import { getChallenge, MOST_RESULTS, tooMany } from '@/lib/challenges';
import { dailyDb } from '@/lib/daily';
import { checkFinish, readRun } from '@/lib/runs';
import { cleanName, getName } from '@/lib/scoreboard';

type Context = { params: Promise<{ id: string }> };
const gone = () => Response.json({ error: 'This challenge has ended.' }, { status: 404 });

/** The results so far, for the player who sent the challenge. */
export async function GET(_: Request, { params }: Context) {
  const challenge = await getChallenge((await params).id);
  if (!challenge) return gone();
  const { id, title, name, seconds, results } = challenge;
  return Response.json({ id, title, name, seconds, results });
}

/** Adds a friend's time. Their first finish is the one that counts. */
export async function POST(request: Request, { params }: Context) {
  if (tooMany(request)) return Response.json({ error: 'Too many tries. Try again in an hour.' }, { status: 429 });
  const body = await request.json().catch(() => null);
  const challenge = await getChallenge((await params).id);
  if (!challenge) return gone();

  const { id, day, given } = challenge;
  const run = typeof body?.run === 'string' ? readRun(body.run) : null;
  // A friend who already solved this daily puzzle can use that game as their answer.
  const fits = run && (run.subject === `c${id}` || (day && run.subject === `d${day}`));
  const finish = fits ? checkFinish(given, run.startedAt, body) : null;
  if (!finish) return Response.json({ error: 'This result could not be checked.' }, { status: 422 });

  const user = await getUser(request);
  const name = user ? await getName(user) : cleanName(body.name);
  if (!name) return Response.json({ error: 'Use a name of 2 to 20 characters.' }, { status: 400 });
  const player = user?.id ?? (typeof body.player === 'string' && /^[\w-]{8,40}$/.test(body.player) ? `browser:${body.player}` : null);
  if (!player) return Response.json({ error: 'This result could not be checked.' }, { status: 422 });

  if (challenge.results.length < MOST_RESULTS)
    await dailyDb()
      .insertInto('challenge_result')
      .values({ challenge_id: id, player, user_id: user?.id ?? null, name, ...finish })
      .onConflict((c) => c.doNothing())
      .execute();
  return Response.json({ results: (await getChallenge(id))?.results ?? [] });
}
