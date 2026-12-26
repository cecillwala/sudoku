'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { GameLinks, Now } from '@/components/Game';
import { PATH, type LevelResult } from '@/lib/levels';
import type { Challenge } from '@/lib/race';
import {
  canChallenge, currentRace, dailyGame, finishDaily, getNews, getStreak, getToday, keepRun, localStreak, markSeen, sendWaitingDailies, setRace,
  type Incoming, type SentNews, type Today,
} from '@/lib/social-store';
import type { Streak } from '@/lib/streak';
import { DailyDone, RaceDone } from './Results';
import Strip from './Strip';
import { DailyRow, Invite, NewsIcon, SendWindow, TodayWindow, type Sending } from './Windows';
import './social.css';

type Player = { ready: boolean; name: string | null };
type Options = {
  me: Player | null;
  /** The challenge this page was opened with, or 'gone' if its link no longer works. */
  incoming?: Incoming | 'gone';
  onShowScores: () => void;
};
type Extra = Omit<LevelResult, 'level'>;
type OpenExtra = GameLinks['openExtra'];

const isRace = (race: Challenge | null, key: string | null): race is Challenge =>
  !!race && key !== null && (key === `c${race.id}` || key === race.subject);

/** The daily puzzle and friend challenges: everything Game needs to show them, for Play to pass on. */
export function useSocial({ me, incoming, onShowScores }: Options) {
  const [today, setToday] = useState<Today | null>(null);
  const [asked, setAsked] = useState(false); // whether the server has answered, or can't
  const [solved, setSolved] = useState(false);
  const [streak, setStreak] = useState<Streak>({ days: 0, best: 0, playedToday: false });
  const [race, setRaceState] = useState<Challenge | null>(null);
  const [news, setNews] = useState<SentNews[]>([]);
  const [open, setOpen] = useState<'today' | 'invite' | null>(null);
  const [sending, setSending] = useState<Sending | null>(null);
  const openExtra = useRef<OpenExtra>(() => {});
  const signedIn = !!me?.name;

  const refresh = useCallback(async () => {
    const answer = await getToday();
    setAsked(true);
    if (!answer.ok) return; // offline: the levels still work
    const { day } = answer.body, here = localStreak(day);
    // An account knows about days played on other devices too.
    const account = signedIn ? await getStreak() : null;
    setToday(answer.body);
    setStreak(account && account.days >= here.days ? account : here);
    setSolved(!!dailyGame(day) || !!account?.playedToday);
  }, [signedIn]);

  useEffect(() => {
    setRaceState(currentRace());
    void getNews().then(setNews);
  }, []);
  useEffect(() => {
    if (!incoming) return;
    // The game opens a window for its next level first. The invitation goes on top of it.
    const timer = setTimeout(() => setOpen('invite'), 300);
    return () => clearTimeout(timer);
  }, [incoming]);
  useEffect(() => {
    void (signedIn ? sendWaitingDailies() : Promise.resolve()).then(refresh);
  }, [signedIn, refresh]);
  useEffect(() => {
    // A page left open overnight gets the new puzzle when the player comes back to it.
    const check = () => {
      if (!document.hidden && today && Date.now() >= today.endsAt) void refresh();
    };
    document.addEventListener('visibilitychange', check);
    const timer = setInterval(check, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', check);
      clearInterval(timer);
    };
  }, [today, refresh]);

  function playToday() {
    if (!today) return;
    setOpen(null);
    keepRun(`d${today.day}`, today.run);
    openExtra.current({ key: `d${today.day}`, title: 'Daily', given: today.given, style: today.style, target: today.target });
  }

  function accept(challenge: Incoming) {
    const { run, ...next } = challenge;
    setRace(next);
    setRaceState(next);
    history.replaceState(null, '', '/'); // a reload goes on with the race, not back to the invitation
    // A challenge on today's puzzle is also the player's own daily puzzle, so it counts for both.
    if (today && today.given === next.given) return playToday();
    setOpen(null);
    keepRun(`c${next.id}`, run);
    openExtra.current({ key: `c${next.id}`, title: `${next.title} race`, given: next.given, style: next.style, target: next.target });
  }

  async function onExtraComplete(key: string, result: Extra): Promise<ReactNode | null> {
    const day = key.startsWith('d') ? key.slice(1) : null;
    let daily: ReactNode = null;
    if (day) {
      const saved = await finishDaily(day, result, signedIn);
      const now = saved?.streak ?? localStreak(day);
      setStreak(now);
      if (day === today?.day) setSolved(true);
      const note = saved && !saved.first ? 'Your first finish today is the one that counts.'
        : me?.ready && !signedIn ? 'Sign in from the scoreboard to be on today’s list.' : null;
      daily = <DailyDone streak={now} saved={saved} note={note} />;
    }
    if (!isRace(race, key)) return daily;
    return <>{daily}<RaceDone race={race} result={result} name={me?.name ?? null} /></>;
  }

  function winExtra(result: Extra, { level, key }: { level: number | null; key: string | null }): ReactNode {
    let from: Pick<Sending, 'subject' | 'title'> & { given: string };
    if (level) from = { subject: String(level), title: `Level ${level}`, given: PATH[level - 1].given };
    else if (today && key === `d${today.day}`) from = { subject: key, title: 'Daily puzzle', given: today.given };
    else if (isRace(race, key)) from = race;
    else return null;
    if (!canChallenge(from.given, result)) return null;
    const { subject, title } = from;
    return <button className="btn challenge" onClick={() => setSending({ subject, title, result })}><NewsIcon />Challenge a friend</button>;
  }

  const unseen = news.reduce((sum, one) => sum + Math.max(0, one.results.length - one.seen), 0);
  function showToday() {
    setOpen('today');
    void refresh();
    void getNews().then((latest) => {
      setNews(latest.map((one) => ({ ...one, seen: one.results.length })));
      markSeen(latest);
    });
  }

  return {
    onExtraComplete,
    winExtra,
    playToday: today && !solved ? playToday : undefined,
    menuTop: today && <DailyRow today={today} solved={solved} streak={streak} onPlay={playToday} onMore={showToday} />,
    strip: ({ key, seconds, filled }: Now) =>
      isRace(race, key) ? <Strip race={race} seconds={seconds} filled={filled} /> : null,
    /** The header button and the windows. */
    tools: (opener: OpenExtra) => (
      <>
        <button
          id="today" className="ic" title="Daily puzzle" onClick={showToday}
          aria-label={`Daily puzzle${solved ? ', solved' : ''}${unseen ? `, ${unseen} new challenge ${unseen === 1 ? 'result' : 'results'}` : ''}`}
        >
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4" /></svg>
          {((today && !solved) || unseen > 0) && <span className="dot" />}
        </button>
        <Windows opener={opener} into={openExtra}>
          <TodayWindow
            open={open === 'today'} today={today} waiting={!asked} solved={solved ? (today && dailyGame(today.day)) ?? 'elsewhere' : null} streak={streak} news={news}
            onPlay={playToday} onClose={() => setOpen((now) => (now === 'today' ? null : now))}
            onShowScores={() => {
              setOpen(null);
              onShowScores();
            }}
          />
          {incoming && (
            <Invite
              open={open === 'invite'} challenge={incoming} name={me?.name ?? null}
              played={incoming !== 'gone' && incoming.day ? dailyGame(incoming.day) : null}
              onAccept={accept}
              onClose={() => setOpen((now) => (now === 'invite' ? null : now))}
            />
          )}
          <SendWindow sending={sending} name={me?.name ?? null} onClose={() => setSending(null)} />
        </Windows>
      </>
    ),
  };
}

/**
 * Game hands out the function that opens a puzzle while it draws, so it is kept for the buttons that need it.
 * The windows are attached to the page, which the server can't do, so they are added once the page is in a browser.
 */
function Windows({ opener, into, children }: { opener: OpenExtra; into: { current: OpenExtra }; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  useEffect(() => {
    into.current = opener;
  });
  return ready && children;
}
