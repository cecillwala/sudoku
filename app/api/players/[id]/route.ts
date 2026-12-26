import { getAuth, getUser, signInReady } from '@/lib/auth';
import { getRival } from '@/lib/scoreboard';

/** One player from the scoreboard, compared with whoever is asking. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!signInReady) return Response.json({ error: 'No such player.' }, { status: 404 });
  await getAuth(); // creates the tables on a new database
  const rival = await getRival((await params).id, (await getUser(request))?.id ?? null);
  return rival ? Response.json(rival) : Response.json({ error: 'No such player.' }, { status: 404 });
}
