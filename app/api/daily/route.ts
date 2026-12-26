import { signInReady } from '@/lib/auth';
import { DAY_MS, dailyPuzzle, dayOf } from '@/lib/daily-puzzle';
import { startRun } from '@/lib/runs';

/** Today's puzzle, the same for everyone. It needs no account and no database. */
export async function GET() {
  const day = dayOf(Date.now());
  return Response.json(
    { ...dailyPuzzle(day), endsAt: Date.parse(day) + DAY_MS, run: signInReady ? startRun(`d${day}`) : null },
    { headers: { 'cache-control': 'no-store' } },
  );
}
