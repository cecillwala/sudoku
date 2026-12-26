export type Streak = { days: number; best: number; playedToday: boolean };

const numberOf = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

/** Counts days in a row. A streak is still alive today if yesterday's puzzle was solved. */
export function streakOf(solved: string[], today: string): Streak {
  const now = numberOf(today);
  const days = [...new Set(solved)].map(numberOf).filter((n) => n <= now).sort((a, b) => a - b);
  let run = 0, best = 0;
  days.forEach((n, i) => {
    run = n - days[i - 1] === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  const last = days.at(-1) ?? -Infinity;
  return { days: now - last <= 1 ? run : 0, best, playedToday: last === now };
}
