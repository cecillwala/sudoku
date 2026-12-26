# Sudoku

A full-screen Sudoku game built with Next.js, React and TypeScript.

## Run it

Needs Node.js 22.12 or newer.

    npm install
    npm run dev

Then open http://localhost:3000. The live site runs in Docker: see `deploy/README.md`.

## Sign-in and scoreboard

The game works without any setup, but scores are only saved once Google sign-in is on.

1. Copy `.env.example` to `.env.local`.
2. At https://console.cloud.google.com/auth/clients create a client of type "Web application" with the
   redirect address `http://localhost:3000/api/auth/callback/google`.
3. Put its ID and secret in `.env.local`, add a random `BETTER_AUTH_SECRET`, and restart `npm run dev`.

On your own computer the data is kept in the `.data` folder. A public site needs a Postgres database in
`DATABASE_URL`, its own address in `BETTER_AUTH_URL`, and that address added to the Google client as
`https://your-address/api/auth/callback/google`. Tables are created on first use.

The server checks every result: the board has to be right, the mistakes under the limit, and the time has to be one a person could manage.
Only a player's first finish of a level counts, because the puzzle is the same every time. The time and the
number of mistakes and hints come from the player's browser, so a determined cheat could still shave those.

## Where things are

- `components/Front.tsx`: what the first page opens: the welcome page for new visitors, or straight into the game
- `components/Landing.tsx` and `landing.css`: the welcome page. `/?welcome` always shows it, and the Levels window links to it
- `components/Loader.tsx` and `loader.css`: the loading screen with Masu and a tip. It shows after 0.3 seconds of waiting and goes
  as soon as `lib/loading.ts` hears that the game is up. `Waiting` is the small one for lists inside windows
- `components/Interlude.tsx` and `interlude.css`: the short scene with Masu and a tip after every third level (`SCENE_EVERY`).
  Any tap or key skips it, and players who ask for less motion never get it
- `lib/arrival.ts`: the script that decides, before anything is drawn, what opens and in which art style
- `lib/tips.ts`: Masu's tips. With a different number of them, change the percentages of `tip` in `loader.css` too
- `components/Masu.tsx` and `components/mascot/moves/`: Masu walking, hopping, waving and explaining, as sheets of pictures
  drawn from the 3D character. If its look changes, these need to be drawn again
- `components/Game.tsx`: game state, input and layout
- `components/Window.tsx` and `window.css`: the frame every window uses, with its title in number bricks
- `components/Windows.tsx`: the new level, pause, win, out of lives, Levels and Styles windows
- `components/Stars.tsx`: the 3D stars and the way they land and bounce after a win
- `components/Bits.tsx`: the pieces that scatter when something lands
- `components/Mascot.tsx`: Masu, the mascot, in the pause, win, out of lives and hint windows and when a life is lost.
  `components/mascot/` holds the 3D character: `acting.ts` its moods, `looks.ts` its art styles, `figure.ts` its body and
  `stage.ts` the drawing. three.js is only downloaded in the browser, after the game has loaded
- `components/mascot/stills/`: pictures of each mood, used where 3D is missing or too slow, or a player asks for less motion or data
- `lib/hints.ts`: finds the easiest next step on the board and explains it
- `lib/levels.ts`: the 45 path levels, their art styles, target times and stars
- `lib/sudoku.ts`: puzzle generator, solver and free-play difficulties
- `components/Volume.tsx` and `volume.css`: the volume bar, behind the sound button and in the pause window
- `lib/sound.ts`: sound effects, made in code with no audio files, with one set of instruments for each art style
- `components/Wall.tsx`: the slowly moving picture on the wall behind the board, one for each art style
- `app/globals.css`: the game's styles. Each art style is one set of variables at the top
- `components/Play.tsx`: joins the game up with the scoreboard
- `components/Scoreboard.tsx` and `scoreboard.css`: the scoreboard and sign-in window
- `components/scores/`: its pages (podium and list, comparing with a player, streak, account) and the score panel in the win window
- `app/api/`: the server side, using `lib/auth.ts`, `lib/db.ts`, `lib/runs.ts` and `lib/scoreboard.ts`
- `app/privacy/`: what is stored about players. Update it when that changes, for example when adding ads
- `lib/points.ts`: how a finish turns into points: half for finishing, the rest a bonus for speed and few mistakes.
  Each hint takes a third off that bonus
- `components/social/`: the daily puzzle, streaks and friend challenges, joined up in `useSocial.tsx`
- `lib/daily-puzzle.ts`, `lib/daily.ts` and `lib/streak.ts`: each day's puzzle, its results and the days in a row
- `lib/challenges.ts`, `lib/race.ts` and `app/c/`: challenge links, the replay and the page they open

## Daily puzzle and challenges

Everyone gets the same puzzle each day, from midnight UTC. It is made from the date and `BETTER_AUTH_SECRET`, so changing the secret
changes today's puzzle. Each is a path puzzle with its digits, rows and columns swapped around, so it needs no guessing. Mondays and
Tuesdays are easiest and Sundays hardest (`WEEK` in `lib/daily-puzzle.ts`). The clock keeps running when a player loses and tries again.

A challenge link stores the moves of a finished level or daily puzzle, and the friend races a replay of them. It works without signing in
and lasts 60 days (`KEPT` in `lib/challenges.ts`). Only the boxes the rival had filled are sent, never the numbers.

## Levels and art styles

The path has 45 levels in five chapters, from 50 starting numbers down to 27. None needs guessing: levels 1 to 36 can be solved one
sure number at a time, and the last chapter adds simple pencil-note logic. The art style and sounds change on every level,
going through Bricks, Wood, Candy, Paper, Arcade, Ice, Stone, Neon and Graffiti. A player has three lives (`LIVES`), and the third mistake
ends the level. A level earns one star for finishing, one for at most one mistake and one for beating its target time. The Levels window also has free play. The Styles window shows every
art style at once, and can keep one for every level.

To add an art style, add it to `STYLES` in `lib/levels.ts`, its variables to `app/globals.css`, its
picture to `components/Wall.tsx`, its instruments to `lib/sound.ts`, and the mascot's look to `components/mascot/looks.ts`, `stills.ts` and `moves.css`.
Each chapter has one level for each style, so also add puzzles to `PUZZLES` to keep the chapters full.
That moves later levels to new numbers, which saved stars and scores go by.

## Playing

Pick a box, then a number, and the brick flies in. You can also drag a number brick onto a box,
or tap a number while a filled box is selected to lift it, then tap the box it belongs in. After ten seconds without a move, an empty box glows as a nudge; it is
chosen at random and is not a hint.

The Hint button points at a box, lights up the numbers that matter and explains why only one number fits. Each puzzle has
three free hints (`HINTS` in `lib/levels.ts`). They do not cost stars, but each takes a share off the scoreboard bonus.

## Keyboard

Arrow keys move, 1 to 9 enter a number, Backspace erases, N toggles notes,
H asks for a hint, U or Ctrl/Cmd+Z undoes, P pauses, M mutes and unmutes, S shows the art styles, Escape puts a lifted brick down, F toggles full screen.
