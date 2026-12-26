import { playMoves, type Challenge, type Move, type RaceResult } from './race';
import type { LevelResult } from './levels';
import { streakOf, type Streak } from './streak';
import type { Daily } from './daily-puzzle';

/** Browser side of the daily puzzle and challenges: what is kept in localStorage, and the calls to the server. */
export type Today = Daily & { endsAt: number; run: string | null };
export type Finished = Pick<LevelResult, 'seconds' | 'mistakes' | 'hints' | 'values'>;
/** `sent` is true once the server has taken it, or has said it never will. */
type DailyGame = Finished & { run: string | null; sent: boolean };
export type Incoming = Challenge & { run: string };
export type Sent = { id: string; title: string; seen: number };
export type SentNews = Sent & { seconds: number; results: RaceResult[] };
export type DailySaved = { first: boolean; points: number; place: number; streak: Streak; ahead: { name: string; points: number } | null };

const DAYS_KEY = 'sudoku.days'; // every daily puzzle solved in this browser
const DAILY_KEY = 'sudoku.daily'; // the latest games, by day
const RUNS_KEY = 'sudoku.runs'; // when each daily puzzle or challenge was first opened
const RACE_KEY = 'sudoku.race';
const SENT_KEY = 'sudoku.sent';
const NAME_KEY = 'sudoku.name';
const PLAYER_KEY = 'sudoku.player';

function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}
function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private windows can refuse storage. The puzzles can still be played.
  }
}
/** Drops all but the newest entries, so these never fill up the browser. */
const newest = <T>(all: Record<string, T>, count: number) => Object.fromEntries(Object.entries(all).slice(-count));

export type Answer<T> = { ok: true; body: T } | { ok: false; status: number; error: string };
async function call<T>(url: string, body?: unknown): Promise<Answer<T>> {
  try {
    const response = await fetch(
      url,
      body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    );
    const answer = await response.json();
    if (response.ok) return { ok: true, body: answer };
    return { ok: false, status: response.status, error: answer.error ?? 'Something went wrong. Try again in a moment.' };
  } catch {
    return { ok: false, status: 0, error: 'The game can’t be reached right now. Try again in a moment.' };
  }
}

/* ---------- names ---------- */
/** The name a player who isn't signed in uses for challenges. */
export const savedName = () => load<string>(NAME_KEY) ?? '';
export const saveName = (name: string) => store(NAME_KEY, name);
function playerId() {
  const id = load<string>(PLAYER_KEY) ?? Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(36)).join('-');
  store(PLAYER_KEY, id);
  return id;
}

/* ---------- runs ---------- */
/** Keeps the first run for a puzzle, so reloading the page halfway doesn't look like a new start. */
export function keepRun(key: string, run: string | null) {
  const runs = load<Record<string, string>>(RUNS_KEY) ?? {};
  if (run && !runs[key]) store(RUNS_KEY, newest({ ...runs, [key]: run }, 20));
}
const runOf = (key: string) => load<Record<string, string>>(RUNS_KEY)?.[key] ?? null;

/* ---------- daily puzzle ---------- */
export const getToday = () => call<Today>('/api/daily');
export async function getStreak(): Promise<Streak | null> {
  const answer = await call<{ streak: Streak | null }>('/api/daily/scores');
  return answer.ok ? answer.body.streak : null;
}
export const solvedDays = () => load<string[]>(DAYS_KEY) ?? [];
export const localStreak = (today: string) => streakOf(solvedDays(), today);
const dailyGames = () => load<Record<string, DailyGame>>(DAILY_KEY) ?? {};
export const dailyGame = (day: string): DailyGame | null => dailyGames()[day] ?? null;

async function sendDaily(day: string, game: DailyGame): Promise<DailySaved | null> {
  if (!game.run) return null;
  const { sent, ...result } = game;
  const answer = await call<DailySaved>('/api/daily/scores', result);
  if (answer.ok || answer.status === 422) store(DAILY_KEY, { ...dailyGames(), [day]: { ...game, sent: true } });
  return answer.ok ? answer.body : null;
}

/** Remembers a finished daily puzzle, and saves it to the scoreboard if the player is signed in. The first finish counts. */
export async function finishDaily(day: string, { seconds, mistakes, hints, values }: Finished, signedIn: boolean): Promise<DailySaved | null> {
  const old = dailyGame(day);
  const game = old ?? { seconds, mistakes, hints, values, run: runOf(`d${day}`), sent: false };
  if (!old) {
    store(DAILY_KEY, newest({ ...dailyGames(), [day]: game }, 5));
    store(DAYS_KEY, [...new Set([...solvedDays(), day])]);
  }
  return signedIn ? sendDaily(day, game) : null;
}

/** Sends in daily puzzles that were finished while signed out or offline. */
export async function sendWaitingDailies() {
  for (const [day, game] of Object.entries(dailyGames())) if (!game.sent) await sendDaily(day, game);
}

/* ---------- challenges ---------- */
/** The challenge being played, kept so that a reload doesn't lose the rival. */
export const currentRace = () => load<Challenge>(RACE_KEY);
export const setRace = (race: Challenge) => store(RACE_KEY, race);

/** True if the moves lead to the finished board. They don't for a game that began before moves were kept. */
export const canChallenge = (given: string, { moves, seconds, values }: Pick<LevelResult, 'moves' | 'seconds' | 'values'>) =>
  playMoves(given, moves, seconds)?.join('') === values.join('');

export async function sendChallenge(
  subject: string, title: string, name: string, { seconds, mistakes, hints, moves }: { seconds: number; mistakes: number; hints: number; moves: Move[] },
) {
  const answer = await call<{ id: string }>('/api/challenges', { subject, name, seconds, mistakes, hints, moves });
  if (answer.ok) store(SENT_KEY, [{ id: answer.body.id, title, seen: 0 }, ...(load<Sent[]>(SENT_KEY) ?? [])].slice(0, 5));
  return answer;
}

/** Tells the friend who sent a challenge how it went. */
export const answerChallenge = (race: Challenge, name: string, { seconds, mistakes, hints, values }: Finished) =>
  call<{ results: RaceResult[] }>(`/api/challenges/${race.id}`, {
    name, player: playerId(), run: runOf(`c${race.id}`) ?? runOf(race.subject), seconds, mistakes, hints, values,
  });

/** How friends are doing on the challenges sent from this browser. */
export async function getNews(): Promise<SentNews[]> {
  const sent = load<Sent[]>(SENT_KEY) ?? [];
  const news = await Promise.all(
    sent.map(async (one): Promise<SentNews | 'gone' | null> => {
      const answer = await call<{ seconds: number; results: RaceResult[] }>(`/api/challenges/${one.id}`);
      if (answer.ok) return { ...one, seconds: answer.body.seconds, results: answer.body.results };
      return answer.status === 404 ? 'gone' : null;
    }),
  );
  if (news.includes('gone')) store(SENT_KEY, sent.filter((_, i) => news[i] !== 'gone'));
  return news.filter((one) => one !== null && one !== 'gone');
}
export const markSeen = (news: SentNews[]) =>
  store(SENT_KEY, (load<Sent[]>(SENT_KEY) ?? []).map((one) => ({ ...one, seen: news.find(({ id }) => id === one.id)?.results.length ?? one.seen })));
