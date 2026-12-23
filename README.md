# Sudoku

A full-screen Sudoku game built with Next.js, React and TypeScript.

## Run it

Needs Node.js 20.9 or newer.

    npm install
    npm run dev

Then open http://localhost:3000. For production, use `npm run build` and `npm start`,
or import the folder's repository into a Next.js host such as Vercel.

## Where things are

- `components/Game.tsx`: game state, input and layout
- `lib/sudoku.ts`: puzzle generator, solver and difficulty levels
- `lib/sound.ts`: sound effects, made in code with no audio files
- `app/globals.css`: all styles

## Playing

Pick a box, then a number, and the brick flies in. You can also drag a number brick onto a box,
or tap a number while a filled box is selected to lift it, then tap the box it belongs in. After ten seconds without a move, an empty box glows as a nudge; it is
chosen at random and is not a hint.

## Keyboard

Arrow keys move, 1 to 9 enter a number, Backspace erases, N toggles notes,
U or Ctrl/Cmd+Z undoes, P pauses, M turns sound on or off, Escape puts a lifted brick down, F toggles full screen.
