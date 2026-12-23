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
- `app/globals.css`: all styles

## Keyboard

Arrow keys move, 1 to 9 enter a number, Backspace erases, N toggles notes,
U or Ctrl/Cmd+Z undoes, P pauses, F toggles full screen.
