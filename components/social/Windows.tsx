'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Waiting } from '@/components/Loader';
import Window from '@/components/Window';
import { STYLES, type LevelResult } from '@/lib/levels';
import { clock } from '@/lib/race';
import { sendChallenge, solvedDays, type Finished, type Incoming, type SentNews, type Today } from '@/lib/social-store';
import type { Streak } from '@/lib/streak';
import { Flame, NameForm, RaceDone, streakText, verdict } from './Results';

const styleName = (id: string) => STYLES.find((style) => style.id === id)?.name;

export const NewsIcon = () => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4M5 5h13l-3 4 3 4H5" /></svg>
);

/** "5 h 12 min" until the next puzzle, kept up to date. */
function TimeLeft({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.max(0, Math.ceil((until - now) / 60_000)), hours = Math.floor(minutes / 60);
  return <>{hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`}</>;
}

/** The last seven days, with today at the end. */
function Week({ today, solved, streak }: { today: string; solved: boolean; streak: Streak }) {
  const done = new Set(solvedDays()); // in this browser. The streak also has days from the player's other devices
  const last = solved ? 6 : 5;
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(today) - (6 - i) * 86_400_000));
  return (
    <ol className="week">
      {days.map((date, i) => {
        const day = date.toISOString().slice(0, 10), lit = done.has(day) || (i <= last && i > last - streak.days);
        const name = (weekday: 'narrow' | 'long') => date.toLocaleDateString('en', { weekday, timeZone: 'UTC' });
        return (
          <li key={day} className={`${lit ? 'on' : ''}${i === 6 ? ' now' : ''}`} aria-label={`${name('long')}, ${lit ? 'solved' : 'not solved'}`}>
            <span aria-hidden="true">{name('narrow')}</span>
          </li>
        );
      })}
    </ol>
  );
}

type DailyProps = { today: Today; solved: boolean; streak: Streak; onPlay: () => void; onMore: () => void };

/** The daily puzzle at the top of the Levels window. */
export function DailyRow({ today, solved, streak, onPlay, onMore }: DailyProps) {
  return (
    <div className="social daily-row well">
      <Flame days={streak.days} />
      <div>
        <b>Daily puzzle</b>
        <span>{solved ? <>Solved. Next in <TimeLeft until={today.endsAt} /></> : `${today.difficulty}${streak.days ? `, ${streakText(streak)}` : ''}`}</span>
      </div>
      {solved ? <button className="btn" onClick={onMore}>Details</button> : <button className="btn main" onClick={onPlay}>Play</button>}
    </div>
  );
}

type TodayProps = {
  open: boolean; today: Today | null; waiting: boolean; solved: Finished | 'elsewhere' | null; streak: Streak; news: SentNews[];
  onPlay: () => void; onClose: () => void; onShowScores: () => void;
};

/** The daily puzzle, the player's streak, and how friends are doing on the challenges they were sent. */
export function TodayWindow({ open, today, waiting, solved, streak, news, onPlay, onClose, onShowScores }: TodayProps) {
  return onPage(
    <Window
      id="daily" title="Daily" tone="lit" size="medium" open={open} onClose={onClose}
      foot={
        <div className="btns">
          <button className="btn" onClick={onShowScores}>Today’s scores</button>
          {today && !solved ? <button className="btn main" onClick={onPlay}>Play today’s puzzle</button> : <button className="btn main" onClick={onClose}>Close</button>}
        </div>
      }
    >
      {open && (
        <div className="social">
          {today ? (
            <>
              <p>
                {new Date(Date.parse(today.day)).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}.
                {' '}Everyone gets the same puzzle.
              </p>
              <p className="chips"><span className="chip">{today.difficulty}</span><span className="chip">{styleName(today.style)}</span><span className="chip">Target {clock(today.target)}</span></p>
              <div className="well streak-box">
                <p className="run-days"><Flame days={streak.days} /><b>{streak.days ? streakText(streak) : 'Start a streak'}</b></p>
                <Week today={today.day} solved={!!solved} streak={streak} />
                {streak.best > streak.days && <p>Your best is {streak.best}.</p>}
              </div>
              <p>
                {solved && (solved === 'elsewhere' ? 'You solved it on another device. ' : `You solved it in ${clock(solved.seconds)}. `)}
                {solved ? 'The next one opens in ' : 'It closes in '}<TimeLeft until={today.endsAt} />.
              </p>
            </>
          ) : waiting ? <Waiting>Getting today’s puzzle</Waiting> : <p>Today’s puzzle can’t be reached right now. The levels still work.</p>}
          {news.length > 0 && (
            <>
              <h3>Your challenges</h3>
              <ul className="news well">
                {news.map((one) => (
                  <li key={one.id}>
                    <b>{one.title}, {clock(one.seconds)}</b>
                    {one.results.length ? one.results.slice(0, 3).map((friend, i) => <span key={i}>{verdict(one.seconds, friend.seconds, friend.name)}</span>) : <span>No one has finished it yet.</span>}
                    {one.results.length > 3 && <span>And {one.results.length - 3} more</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </Window>,
  );
}

type InviteProps = { open: boolean; challenge: Incoming | 'gone'; name: string | null; played: Finished | null; onAccept: (challenge: Incoming) => void; onClose: () => void };

/** What a friend sees first after opening a challenge link. */
export function Invite({ open, challenge, name, played, onAccept, onClose }: InviteProps) {
  if (challenge === 'gone')
    return onPage(
      <Window id="invite" title="Too late" tone="bad" size="small" open={open} onClose={onClose} foot={<div className="btns"><button className="btn main" onClick={onClose}>Play anyway</button></div>}>
        <p>This challenge has ended. You can still play the levels, and send a challenge of your own.</p>
      </Window>,
    );
  const boxes = [...challenge.given].filter((d) => d === '0').length;
  if (played)
    return onPage(
      <Window id="invite" title="Challenge" tone="lit" size="medium" open={open} onClose={onClose} foot={<div className="btns"><button className="btn main" onClick={onClose}>Done</button></div>}>
        {open && <><p className="social">You already solved this daily puzzle, so here is how you compare.</p><RaceDone race={challenge} result={played} name={name} /></>}
      </Window>,
    );
  return onPage(
    <Window
      id="invite" title="Challenge" tone="lit" size="medium" open={open} onClose={onClose}
      foot={<div className="btns"><button className="btn" onClick={onClose}>Not now</button><button className="btn main" data-focus onClick={() => onAccept(challenge)}>Start race</button></div>}
    >
      <div className="social invite">
        <h3>{challenge.name} solved this in {clock(challenge.seconds)}. Can you beat it?</h3>
        <p className="chips">
          <span className="chip">{challenge.title}</span><span className="chip">{styleName(challenge.style)}</span><span className="chip">{boxes} boxes to fill</span>
          {challenge.hints > 0 && <span className="chip">{challenge.hints === 1 ? '1 hint used' : `${challenge.hints} hints used`}</span>}
        </p>
        <p>You race a replay of {challenge.name}’s game, so you see how far they were at every moment. The clock starts with your first move.</p>
        {name && <p>{challenge.name} will see your name and time when you finish.</p>}
      </div>
    </Window>,
  );
}

export type Sending = { subject: string; title: string; result: Omit<LevelResult, 'level'> };

/** Makes the link to send to a friend. */
export function SendWindow({ sending, name, onClose }: { sending: Sending | null; name: string | null; onClose: () => void }) {
  return onPage(
    <Window id="send" title="Challenge" tone="lit" size="small" open={!!sending} onClose={onClose} foot={<div className="btns"><button className="btn" onClick={onClose}>Close</button></div>}>
      {sending && <Send sending={sending} name={name} />}
    </Window>,
  );
}

function Send({ sending, name }: { sending: Sending; name: string | null }) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const { subject, title, result } = sending;
  const canShare = 'share' in navigator;

  async function make(as: string) {
    setBusy(true);
    setError('');
    const answer = await sendChallenge(subject, title, as, result);
    setBusy(false);
    if (answer.ok) setLink(`${location.origin}/c/${answer.body.id}`);
    else setError(answer.error);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      document.querySelector<HTMLInputElement>('#send input')?.select(); // ready to be copied by hand
    }
  }
  const share = () => navigator.share({ text: `I solved this Sudoku in ${clock(result.seconds)}. Can you beat me?`, url: link }).catch(() => {}); // they closed the share sheet

  if (link)
    return (
      <div className="social">
        <p>Send this link to a friend. Their results appear in the Daily window.</p>
        <input className="link" readOnly value={link} aria-label="Challenge link" onFocus={(e) => e.target.select()} />
        <div className="btns">
          <button className={canShare ? 'btn' : 'btn main'} onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
          {canShare && <button className="btn main" data-focus onClick={share}>Share</button>}
        </div>
      </div>
    );
  return (
    <div className="social">
      <p>Your friend plays the same puzzle and races a replay of your game. The time to beat is {clock(result.seconds)}.</p>
      {name ? (
        <>
          <button className="btn main" data-focus disabled={busy} onClick={() => make(name)}>Make a link</button>
          {error && <p role="alert">{error}</p>}
        </>
      ) : <NameForm label="Your friend sees this name" action="Make a link" busy={busy} error={error} onName={make} />}
    </div>
  );
}

/** Windows belong to the page, not to the header they are opened from. */
const onPage = (content: ReactNode) => createPortal(content, document.body);
