import type { Streak } from '@/lib/streak';
import { count } from './shared';

/** Days in a row on the daily puzzle. The flame is out when there is no streak to keep. */
export default function StreakView({ streak: { days, best, playedToday }, onPlay }: { streak: Streak; onPlay?: () => void }) {
  return (
    <div className="streak">
      <svg className={days ? 'flame' : 'flame out'} viewBox="0 0 44 52" aria-hidden="true">
        <defs>
          <linearGradient id="flame" x2="0" y2="1"><stop stopColor="#ffb31f" /><stop offset="1" stopColor="#e8361c" /></linearGradient>
          <linearGradient id="flame-core" x2="0" y2="1"><stop stopColor="#fff6b8" /><stop offset="1" stopColor="#ffb31f" /></linearGradient>
        </defs>
        <path d="M23 1c2 9 17 15 17 32 0 11-8 18-18 18S4 44 4 33c0-8 5-12 7-19 3 2 5 5 5 8 5-5 8-12 7-21z" fill="url(#flame)" />
        <path d="M23 24c1 6 8 8 8 16 0 6-4 10-9 10s-9-4-9-9c0-5 3-7 4-11 2 1 3 3 3 4 2-3 3-6 3-10z" fill="url(#flame-core)" />
      </svg>
      <p>
        <b>{days ? `${days}-day streak` : 'No streak yet'}</b>
        {playedToday ? `Today is done. Your best is ${count(best, 'day')}.` : days ? 'Solve today’s puzzle to keep it going.' : 'Solve today’s puzzle to start one.'}
      </p>
      {!playedToday && onPlay && <button className="btn main" onClick={onPlay}>Play</button>}
    </div>
  );
}
