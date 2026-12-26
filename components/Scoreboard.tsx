'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { deleteUser, signIn, signOut } from '@/lib/auth-client';
import { PATH } from '@/lib/levels';
import type { Row } from '@/lib/scoreboard';
import './scoreboard.css';

/** `name` is null when signed out. `ready` is false until the sign-in keys are set up. */
export type Me = { ready: boolean; name: string | null };

export function ordinal(n: number) {
  const ending = { one: 'st', two: 'nd', few: 'rd' }[new Intl.PluralRules('en', { type: 'ordinal' }).select(n) as string] ?? 'th';
  return n + ending;
}
const clock = (total: number) => `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;

/** The header button, and the dialog with the scoreboard and the player's account. */
export default function Scoreboard({ me, onChange }: { me: Me | null; onChange: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    // Google sends the player back to /?scores, with an error added if it didn't work.
    const query = new URLSearchParams(location.search);
    if (!query.has('scores')) return;
    setOpen(true);
    if (query.has('error')) setProblem('Sign-in was not finished. You can try again.');
    history.replaceState(null, '', location.pathname);
  }, []);

  return (
    <>
      <button id="scores" className="ic" aria-label="Scoreboard" title="Scoreboard" onClick={() => setOpen(true)}>
        <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 3 1.5 5 4 5M16 6h4c0 3-1.5 5-4 5M12 14v5M8 20h8" />
        </svg>
      </button>
      {open && createPortal(<Panel me={me} problem={problem} onChange={onChange} onClose={() => { setOpen(false); setProblem(''); }} />, document.body)}
    </>
  );
}

type PanelProps = { me: Me | null; problem: string; onChange: () => Promise<void>; onClose: () => void };

function Panel({ me, problem, onChange, onClose }: PanelProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [level, setLevel] = useState(''); // empty means all levels
  const [rows, setRows] = useState<Row[] | 'loading' | 'failed'>('loading');

  useEffect(() => dialog.current?.showModal(), []);

  useEffect(() => {
    let current = true;
    setRows('loading');
    fetch(`/api/scores${level && `?level=${level}`}`)
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((body) => current && setRows(body.rows))
      .catch(() => current && setRows('failed'));
    return () => {
      current = false;
    };
  }, [level, me]);

  return (
    // Keys pressed in here are not moves in the game.
    <dialog id="scoreboard" ref={dialog} aria-labelledby="scoreboard-title" onClose={onClose} onKeyDown={(e) => e.stopPropagation()}>
      <header>
        <h2 id="scoreboard-title">Scoreboard</h2>
        <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">All levels</option>
          {PATH.map((_, i) => <option key={i} value={i + 1}>Level {i + 1}</option>)}
        </select>
      </header>
      <div className="list" aria-live="polite">
        {rows === 'loading' && <p>Loading scores</p>}
        {rows === 'failed' && <p>The scoreboard can’t be reached right now.</p>}
        {Array.isArray(rows) && !rows.length && <p>No scores yet. Finish a level to be the first.</p>}
        {Array.isArray(rows) && rows.length > 0 && (
          <table>
            <thead>
              <tr><th>Place</th><th>Player</th><th>{level ? 'Time' : 'Levels'}</th><th>Points</th></tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className={row.you ? 'you' : undefined}>
                  <td>{row.place}</td>
                  <td>{row.name}{row.you && ' (you)'}</td>
                  <td>{level ? clock(row.seconds) : row.levels}</td>
                  <td>{row.points.toLocaleString('en')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Account me={me} problem={problem} onChange={onChange} />
      <button className="close" onClick={() => dialog.current?.close()}>Close</button>
    </dialog>
  );
}

function Account({ me, problem, onChange }: Omit<PanelProps, 'onClose'>) {
  const [error, setError] = useState(problem);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [deleting, setDeleting] = useState(false); // asked to delete, not confirmed yet

  async function start() {
    setBusy(true);
    const { error } = await signIn.social({ provider: 'google', callbackURL: '/?scores', errorCallbackURL: '/?scores' });
    if (!error) return; // the browser is on its way to Google
    setBusy(false);
    setError('Google sign-in could not be started. Try again in a moment.');
  }

  async function rename(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const name = new FormData(e.currentTarget).get('name');
    try {
      const response = await fetch('/api/me', {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }),
      });
      if (!response.ok) setError((await response.json()).error);
      setSaved(response.ok);
      if (response.ok) await onChange();
    } catch {
      setError('Your name could not be saved. Try again in a moment.');
    }
    setBusy(false);
  }

  async function leave() {
    setBusy(true);
    await signOut();
    await onChange();
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    setError('');
    const { error } = await deleteUser();
    if (error) {
      // A sign-in more than a day old isn't enough for this.
      const old = error.code === 'SESSION_EXPIRED';
      setError(old ? 'To delete your account, sign out, sign in again and then delete it.' : 'Your account could not be deleted. Try again in a moment.');
    } else await onChange();
    setDeleting(false);
    setBusy(false);
  }

  if (!me) return null;
  if (!me.ready) return <p>Sign-in isn’t set up yet, so scores aren’t being saved.</p>;
  return (
    <section>
      {me.name ? (
        <form onSubmit={rename}>
          <label htmlFor="player-name">Your name on the scoreboard</label>
          <div className="row">
            <input id="player-name" name="name" key={me.name} defaultValue={me.name} minLength={2} maxLength={20} required autoComplete="nickname" onChange={() => setSaved(false)} />
            <button disabled={busy}>{saved ? 'Saved' : 'Save'}</button>
            <button type="button" disabled={busy} onClick={leave}>Sign out</button>
          </div>
          {deleting ? (
            <div className="row" role="group" aria-label="Delete your account and all your scores?">
              <span>Delete your account and all your scores? This can’t be undone.</span>
              <button type="button" disabled={busy} onClick={remove}>Delete</button>
              <button type="button" disabled={busy} autoFocus onClick={() => setDeleting(false)}>Keep</button>
            </div>
          ) : (
            <p className="small">
              <button type="button" onClick={() => setDeleting(true)}>Delete account</button>
              <a href="/privacy">Privacy</a>
            </p>
          )}
        </form>
      ) : (
        <>
          <p>Sign in to put your finished levels on the scoreboard. Other players see only the name you choose.</p>
          <button className="google" disabled={busy} onClick={start}>
            <svg viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.140.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24s.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            Sign in with Google
          </button>
          <p className="small"><a href="/privacy">Privacy</a></p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
