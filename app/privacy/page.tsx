import type { Metadata } from 'next';
import { connection } from 'next/server';
import { KEPT } from '@/lib/challenges';
import './privacy.css';

export const metadata: Metadata = { title: 'Privacy | Sudoku' };

export default async function Privacy() {
  await connection(); // reads the address when the page is opened, not when the site is built
  const email = process.env.CONTACT_EMAIL;
  return (
    <main id="privacy">
      <article>
        <h1>Privacy</h1>
        <p>You can play this Sudoku game without an account. Signing in is only needed for the scoreboard.</p>

        <h2>If you don’t sign in</h2>
        <p>
          Your game, best times, stars and settings are kept in your own browser. If you finish a level, the result
          waits there too, and is sent only if you sign in. Clearing your browser’s data for this site removes all of it.
        </p>

        <h2>If you sign in with Google</h2>
        <p>Google gives us your name, email address and profile picture address. We store:</p>
        <ul>
          <li>those three details, so we can recognise your account</li>
          <li>your scoreboard name, which starts as your first name and which you can change</li>
          <li>your points, time, mistakes and hints on each level and daily puzzle you finish</li>
          <li>the access Google grants us at sign-in, which we use only to sign you in</li>
          <li>your internet address and browser type for each sign-in, to keep accounts safe</li>
        </ul>
        <p>
          Other players see only your scoreboard name and results. We don’t sell your details, share them with
          advertisers or use them for anything other than running the game.
        </p>

        <h2>If you send or answer a challenge</h2>
        <p>
          This works without signing in. We store the name you give, your time, mistakes and hints and, if you send the
          challenge, the moves of that game. Anyone with the link can see the names and results. We delete a challenge and
          its results after {KEPT} days. To stop misuse, the server also counts challenges per internet address, and forgets
          those counts within an hour or when it next hears from someone after that.
        </p>

        <h2>Cookies</h2>
        <p>Signing in sets cookies that keep you signed in. There are no advertising or tracking cookies.</p>

        <h2>Deleting your data</h2>
        <p>
          Sign in, open the scoreboard and choose “Delete account”. Your account, scores and challenges are removed straight away.
          Copies in our backups are removed as the backups expire.
        </p>
        {email && (
          <>
            <h2>Questions</h2>
            <p>Write to <a href={`mailto:${email}`}>{email}</a>.</p>
          </>
        )}
        <p><a href="/">Back to the game</a></p>
      </article>
    </main>
  );
}
