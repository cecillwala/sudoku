'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { clock, type Challenge, type RaceResult } from '@/lib/race';
import { answerChallenge, saveName, savedName, type DailySaved, type Finished } from '@/lib/social-store';
import type { Streak } from '@/lib/streak';

export function Flame({ days }: { days: number }) {
  return (
    <span className={days ? 'flame lit' : 'flame'} aria-hidden="true">
      <svg viewBox="0 0 24 24"><path className="outer" d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.500-4.500 2.500-6 .5 1.500 1 2 2 2.500C10 7.500 10.500 4.500 12 2z" /><path className="inner" d="M12 12c.5 2 3 2.800 3 5a3 3 0 0 1-6 0c0-2.200 2.300-3 3-5z" /></svg>
    </span>
  );
}

export const streakText = ({ days }: Streak) => `${days}-day streak`;

/** In the win window after a daily puzzle. */
export function DailyDone({ streak, saved, note }: { streak: Streak; saved: DailySaved | null; note: string | null }) {
  return (
    <section className="social done">
      <p className="run-days"><Flame days={streak.days} /><b>{streakText(streak)}</b></p>
      {saved && (
        <p>
          {saved.points.toLocaleString('en')} points, number {saved.place} today.
          {saved.ahead && ` ${saved.ahead.name} is next, with ${saved.ahead.points.toLocaleString('en')}.`}
        </p>
      )}
      {note && <p>{note}</p>}
    </section>
  );
}

export function verdict(yours: number, theirs: number, name: string) {
  if (yours === theirs) return `You tied with ${name}!`;
  return yours < theirs ? `You beat ${name} by ${clock(theirs - yours)}!` : `${name} was ${clock(yours - theirs)} faster`;
}

function Bars({ rows }: { rows: (RaceResult & { you?: boolean })[] }) {
  const slowest = Math.max(...rows.map((row) => row.seconds));
  return (
    <ol className="bars">
      {rows.map((row, i) => (
        <li key={i} className={row.you ? 'you' : undefined}>
          <span className="who">{row.name}</span>
          <b>{clock(row.seconds)}</b>
          <span className="track"><i style={{ width: `${(row.seconds / slowest) * 100}%`, animationDelay: `${i * 120}ms` }} /></span>
          {row.hints > 0 && <small>{row.hints === 1 ? '1 hint' : `${row.hints} hints`}</small>}
        </li>
      ))}
    </ol>
  );
}

/** Asks a player who isn't signed in for a name. Signed-in players use their scoreboard name. */
export function NameForm({ label, action, busy, error, onName }: { label: string; action: string; busy: boolean; error: string; onName: (name: string) => void }) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name')).trim();
    saveName(name);
    onName(name);
  }
  return (
    <form className="name" onSubmit={submit}>
      <label>{label}<input name="name" defaultValue={savedName()} minLength={2} maxLength={20} required autoComplete="nickname" placeholder="Your name" /></label>
      <button className="btn main" disabled={busy}>{action}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

/** How the race ended, and the way to tell the friend. */
export function RaceDone({ race, result, name, children }: { race: Challenge; result: Finished; name: string | null; children?: ReactNode }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(as: string) {
    setBusy(true);
    setError('');
    const answer = await answerChallenge(race, as, result);
    setBusy(false);
    setSent(answer.ok);
    if (!answer.ok) setError(answer.error);
  }
  useEffect(() => {
    if (name) void send(name); // signed in: they were told before the race that the friend sees their time
  }, []);

  const rows = [
    { name: 'You', seconds: result.seconds, mistakes: result.mistakes, hints: result.hints, you: true },
    { name: race.name, seconds: race.seconds, mistakes: race.mistakes, hints: race.hints },
  ].sort((a, b) => a.seconds - b.seconds);
  return (
    <section className="social done">
      <h3>{verdict(result.seconds, race.seconds, race.name)}</h3>
      <Bars rows={rows} />
      {sent ? <p role="status">{race.name} can now see your time.</p>
        : name ? error && <p role="alert">{error} <button className="btn" disabled={busy} onClick={() => send(name)}>Try again</button></p>
          : <NameForm label={`Show ${race.name} your time`} action="Send" busy={busy} error={error} onName={send} />}
      {children}
    </section>
  );
}
