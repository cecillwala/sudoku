export type Grid = number[];
export type Puzzle = { given: Grid; solution: Grid };

export const CELLS = [...Array(81).keys()];
export const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const row = (i: number) => Math.floor(i / 9);
export const col = (i: number) => i % 9;
export const box = (i: number) => Math.floor(row(i) / 3) * 3 + Math.floor(col(i) / 3);

/** The 27 rows, columns and boxes, each as a list of cell indexes. */
export const UNITS = [row, col, box].flatMap((of) => [...Array(9).keys()].map((u) => CELLS.filter((i) => of(i) === u)));
/** For each cell, the 20 other cells that share a row, column or box with it. */
export const PEERS = CELLS.map((i) =>
  CELLS.filter((j) => j !== i && (row(i) === row(j) || col(i) === col(j) || box(i) === box(j))),
);

export const LEVELS = [
  { name: 'Easy', about: 'Plenty of numbers to start', clues: 42, grade: 1 },
  { name: 'Medium', about: 'Fewer clues, one step at a time', clues: 33, grade: 1 },
  { name: 'Hard', about: 'Needs pairs and notes', clues: 27, grade: 2 },
  { name: 'Expert', about: 'Few clues, advanced logic', clues: 24, grade: 3 },
];

const bitCount = (mask: number) => {
  let n = 0;
  for (; mask; mask &= mask - 1) n++;
  return n;
};

function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Counts solutions, stopping at `max`, and returns the last one found. */
export function solve(grid: Grid, max: number, random = false): { count: number; solution: Grid } {
  const rows = Array(9).fill(0), cols = Array(9).fill(0), boxes = Array(9).fill(0);
  const v = grid.slice();
  let count = 0;
  let solution: Grid = [];
  const flip = (i: number, d: number) => {
    rows[row(i)] ^= 1 << d;
    cols[col(i)] ^= 1 << d;
    boxes[box(i)] ^= 1 << d;
  };
  v.forEach((d, i) => d && flip(i, d));

  const step = () => {
    let at = -1, fewest = 10, mask = 0;
    for (let i = 0; i < 81; i++) {
      if (v[i]) continue;
      const m = 1022 & ~(rows[row(i)] | cols[col(i)] | boxes[box(i)]);
      const n = bitCount(m);
      if (n < fewest) {
        [at, fewest, mask] = [i, n, m];
        if (n < 2) break;
      }
    }
    if (at < 0) {
      count++;
      solution = v.slice();
      return;
    }
    const options = DIGITS.filter((d) => (mask >> d) & 1);
    for (const d of random ? shuffle(options) : options) {
      v[at] = d;
      flip(at, d);
      step();
      flip(at, d);
      v[at] = 0;
      if (count >= max) return;
    }
  };
  step();
  return { count, solution };
}

/** 1: singles are enough. 2: also needs pairs or locked numbers. 3: needs more than that. */
export function grade(grid: Grid): number {
  const v = grid.slice();
  const options = v.map((d, i) => (d ? 0 : 1022 & ~PEERS[i].reduce((m, j) => m | (grid[j] ? 1 << grid[j] : 0), 0)));
  const put = (i: number, d: number) => {
    v[i] = d;
    options[i] = 0;
    for (const j of PEERS[i]) options[j] &= ~(1 << d);
  };
  const drop = (cells: number[], mask: number) => {
    let changed = false;
    for (const i of cells)
      if (options[i] & mask) {
        options[i] &= ~mask;
        changed = true;
      }
    return changed;
  };
  const singles = () => {
    for (const i of CELLS)
      if (!v[i] && bitCount(options[i]) === 1) {
        put(i, Math.log2(options[i]));
        return true;
      }
    for (const unit of UNITS)
      for (const d of DIGITS) {
        const spots = unit.filter((i) => (options[i] >> d) & 1);
        if (spots.length === 1) {
          put(spots[0], d);
          return true;
        }
      }
    return false;
  };
  const pairs = () => {
    for (const unit of UNITS) {
      for (const d of DIGITS) {
        const spots = unit.filter((i) => (options[i] >> d) & 1);
        if (spots.length < 2 || spots.length > 3) continue;
        for (const other of UNITS)
          if (other !== unit && spots.every((i) => other.includes(i)) && drop(other.filter((i) => !spots.includes(i)), 1 << d))
            return true;
      }
      for (const a of unit)
        if (bitCount(options[a]) === 2)
          for (const b of unit)
            if (b > a && options[b] === options[a] && drop(unit.filter((i) => i !== a && i !== b), options[a])) return true;
    }
    return false;
  };
  let level = 1;
  for (;;) {
    if (singles()) continue;
    if (v.every(Boolean)) return level;
    if (!pairs()) return 3;
    level = 2;
  }
}

/** Makes a puzzle with exactly one solution, retrying until it matches the level. */
export function makePuzzle(levelIndex: number): Puzzle {
  const level = LEVELS[levelIndex];
  const deadline = performance.now() + 2500;
  let best: (Puzzle & { miss: number }) | undefined;
  do {
    const { solution } = solve(Array(81).fill(0), 1, true);
    const given = solution.slice();
    let clues = 81;
    for (const i of shuffle(CELLS.slice())) {
      if (clues <= level.clues) break;
      const d = given[i];
      given[i] = 0;
      if (solve(given, 2).count > 1 || (level.grade < 3 && clues < 46 && grade(given) > level.grade)) given[i] = d;
      else clues--;
    }
    const miss = Math.abs(grade(given) - level.grade) * 10 + Math.max(0, clues - level.clues - 3);
    if (!best || miss < best.miss) best = { given, solution, miss };
  } while (best.miss && performance.now() < deadline);
  return best;
}
