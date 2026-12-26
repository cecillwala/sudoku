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
number of mistakes come from the player's browser, so a determined cheat could still shave those.

## Where things are

- `components/Game.tsx`: game state, input and layout
- `lib/levels.ts`: the 45 path levels, their art styles, target times and stars
- `lib/sudoku.ts`: puzzle generator, solver and free-play difficulties
- `lib/sound.ts`: sound effects, made in code with no audio files, with one set of instruments for each art style
- `components/Wall.tsx`: the slowly moving picture on the wall behind the board, one for each art style
- `app/globals.css`: the game's styles. Each art style is one set of variables at the top
- `components/Play.tsx`: joins the game up with the scoreboard
- `components/Scoreboard.tsx`: the scoreboard and sign-in window
- `app/api/`: the server side, using `lib/auth.ts`, `lib/db.ts`, `lib/runs.ts` and `lib/scoreboard.ts`
- `app/privacy/`: what is stored about players. Update it when that changes, for example when adding ads
- `lib/points.ts`: how a finish turns into points

## Levels and art styles

The path has 45 levels in five chapters, from 50 starting numbers down to 27. None needs guessing: levels 1 to 36 can be solved one
sure number at a time, and the last chapter adds simple pencil-note logic. The art style and sounds change on every level,
going through Bricks, Wood, Candy, Paper, Arcade, Ice, Stone, Neon and Graffiti. A player has three lives (`LIVES`), and the third mistake
ends the level. A level earns one star for finishing, one for at most one mistake and one for beating its target time. The Levels window also has free play. The Styles window shows every
art style at once, and can keep one for every level.

To add an art style, add it to `STYLES` in `lib/levels.ts`, its variables to `app/globals.css`, its
picture to `components/Wall.tsx` and its instruments to `lib/sound.ts`.
Each chapter has one level for each style, so also add puzzles to `PUZZLES` to keep the chapters full.
That moves later levels to new numbers, which saved stars and scores go by.

## Playing

Pick a box, then a number, and the brick flies in. You can also drag a number brick onto a box,
or tap a number while a filled box is selected to lift it, then tap the box it belongs in. After ten seconds without a move, an empty box glows as a nudge; it is
chosen at random and is not a hint.

## Keyboard

Arrow keys move, 1 to 9 enter a number, Backspace erases, N toggles notes,
U or Ctrl/Cmd+Z undoes, P pauses, M turns sound on or off, S shows the art styles, Escape puts a lifted brick down, F toggles full screen.
