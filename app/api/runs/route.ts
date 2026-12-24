import { signInReady } from '@/lib/auth';
import { isLevel, startRun } from '@/lib/runs';

/** Notes when a level was opened. This works signed out too, so a player can sign in after finishing. */
export async function POST(request: Request) {
  if (!signInReady) return Response.json({ run: null });
  const level = (await request.json().catch(() => null))?.level;
  if (!isLevel(level)) return Response.json({ error: 'No such level.' }, { status: 400 });
  return Response.json({ run: startRun(level) });
}
