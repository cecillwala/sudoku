import { getUser, signInReady } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { cleanName, getName } from '@/lib/scoreboard';

/** Who is signed in, and whether sign-in has been set up. */
export async function GET(request: Request) {
  if (!signInReady) return Response.json({ ready: false, name: null });
  const user = await getUser(request);
  return Response.json({ ready: true, name: user && (await getName(user)) });
}

/** Changes the name shown on the scoreboard. */
export async function PATCH(request: Request) {
  const user = await getUser(request);
  if (!user) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  const name = cleanName((await request.json().catch(() => null))?.name);
  if (!name) return Response.json({ error: 'Use 2 to 20 characters.' }, { status: 400 });
  await getName(user); // makes sure there is a row to change
  await getDb().updateTable('player').set({ name }).where('user_id', '=', user.id).execute();
  return Response.json({ name });
}
