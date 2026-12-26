import { CELLS, DIGITS, PEERS, UNITS, type Grid } from './sudoku';

/** One number the player could work out now, and why. */
export type Hint = {
  cell: number;
  digit: number;
  text: string;
  look: number[]; // where to look: a row, column or 3x3 box
  why: number[]; // the numbers or spots that prove it
};

type Notes = number[]; // for each cell, one bit per number that could still go there
/** A step that only rules numbers out. `holds` checks it again, so a step that isn't needed can be left out. */
type Step = { text: string; why: number[]; holds: (notes: Notes) => boolean; cells: number[]; mask: number };
type Single = { cell: number; digit: number; unit: number | null };

const count = (mask: number) => DIGITS.filter((d) => (mask >> d) & 1).length;
const names = (mask: number) => DIGITS.filter((d) => (mask >> d) & 1).join(' and ');
const place = (unit: number) => (unit < 9 ? `row ${unit + 1}` : unit < 18 ? `column ${unit - 8}` : 'this 3x3 box');
const can = (notes: Notes, unit: number[], d: number) => unit.filter((i) => (notes[i] >> d) & 1);
const same = (a: number[], b: number[]) => a.length === b.length && a.every((i) => b.includes(i));
/** 3x3 boxes come first, because they are the easiest to see. */
const ORDER = [...UNITS.keys()].sort((a, b) => Number(b > 17) - Number(a > 17) || a - b);

function findSingle(notes: Notes): Single | null {
  for (const unit of ORDER)
    for (const digit of DIGITS) {
      const spots = can(notes, UNITS[unit], digit);
      if (spots.length === 1) return { cell: spots[0], digit, unit };
    }
  const cell = CELLS.find((i) => count(notes[i]) === 1);
  return cell === undefined ? null : { cell, digit: Math.log2(notes[cell]), unit: null };
}
const stillSingle = (notes: Notes, { cell, digit, unit }: Single) =>
  unit === null ? notes[cell] === 1 << digit : same(can(notes, UNITS[unit], digit), [cell]);

/** Finds something that rules numbers out: a number tied to one line of a box, or a pair. */
function findStep(notes: Notes): Step | null {
  const step = (text: string, why: number[], cells: number[], mask: number, holds: Step['holds']): Step | null =>
    cells.some((i) => notes[i] & mask) ? { text, why, holds, cells, mask } : null;

  for (const unit of ORDER)
    for (const d of DIGITS) {
      const spots = can(notes, UNITS[unit], d);
      if (spots.length < 2 || spots.length > 3) continue;
      for (const other of ORDER) {
        if (other === unit || !spots.every((i) => UNITS[other].includes(i))) continue;
        const from = unit > 17 ? 'one 3x3 box' : place(unit), rest = other > 17 ? 'the rest of that 3x3 box' : `the rest of ${place(other)}`;
        const found = step(
          `In ${from}, ${d} fits only in the marked spots. They share ${other > 17 ? 'a 3x3 box' : place(other)}, so ${d} can’t go in ${rest}.`,
          spots, UNITS[other].filter((i) => !spots.includes(i)), 1 << d,
          (now) => can(now, UNITS[unit], d).every((i) => spots.includes(i)),
        );
        if (found) return found;
      }
    }
  for (const unit of ORDER)
    for (const a of UNITS[unit])
      for (const b of UNITS[unit]) {
        if (b <= a || !notes[a] || !notes[b]) continue;
        const pair = notes[a];
        if (count(pair) === 2 && notes[b] === pair) {
          const found = step(
            `The marked spots can only hold ${names(pair)}, so those numbers can’t go anywhere else in ${unit > 17 ? 'that 3x3 box' : place(unit)}.`,
            [a, b], UNITS[unit].filter((i) => i !== a && i !== b), pair,
            (now) => !(now[a] & ~pair) && !(now[b] & ~pair),
          );
          if (found) return found;
        }
        const only = DIGITS.filter((d) => same(can(notes, UNITS[unit], d), [a, b])).slice(0, 2);
        if (only.length === 2) {
          const mask = (1 << only[0]) | (1 << only[1]);
          const found = step(
            `In ${unit > 17 ? 'one 3x3 box' : place(unit)}, ${names(mask)} fit only in the marked spots, so nothing else can go there.`,
            [a, b], [a, b], 1022 & ~mask,
            (now) => only.every((d) => can(now, UNITS[unit], d).every((i) => i === a || i === b)),
          );
          if (found) return found;
        }
      }
  return null;
}

/** The easiest next number. `grid` holds only right numbers, with 0 for everything else. */
export function findHint(grid: Grid, solution: Grid): Hint {
  // The last gap in a row, column or box needs no thinking at all.
  for (const unit of ORDER) {
    const gaps = UNITS[unit].filter((i) => !grid[i]);
    if (gaps.length === 1) {
      const digit = solution[gaps[0]];
      return {
        cell: gaps[0], digit, look: UNITS[unit], why: [],
        text: `This is the last empty spot in ${place(unit)}. The only number missing there is ${digit}.`,
      };
    }
  }

  const start = grid.map((d, i) => (d ? 0 : 1022 & ~PEERS[i].reduce((mask, j) => mask | (1 << grid[j]), 0)));
  const after = (steps: Step[]) => {
    const notes = start.slice();
    for (const { holds, cells, mask } of steps) {
      if (!holds(notes)) return null;
      for (const i of cells) notes[i] &= ~mask;
    }
    return notes;
  };

  let steps: Step[] = [];
  let single: Single | null;
  for (;;) {
    const notes = after(steps)!;
    single = findSingle(notes);
    if (single) break;
    const next = findStep(notes);
    if (!next) {
      const cell = grid.indexOf(0);
      return {
        cell, digit: solution[cell], look: [cell], why: [],
        text: `This puzzle needs a very long chain of steps here. The number in this spot is ${solution[cell]}.`,
      };
    }
    steps.push(next);
  }
  for (const step of steps.slice()) {
    const fewer = steps.filter((other) => other !== step), notes = after(fewer);
    if (notes && stillSingle(notes, single)) steps = fewer;
  }

  const { cell, digit, unit } = single;
  const why = new Set(steps.flatMap((step) => step.why));
  let text = steps.map((step) => `${step.text} `).join('');
  if (unit === null) {
    const others = DIGITS.filter((d) => d !== digit);
    for (const d of others) {
      const seen = PEERS[cell].find((i) => grid[i] === d);
      if (seen !== undefined) why.add(seen);
    }
    text += steps.length
      ? `That leaves only ${digit} for the glowing spot.`
      : `The row, column and 3x3 box of this spot already have every other number, so only ${digit} is left.`;
    return { cell, digit, text, why: [...why], look: [...new Set([cell, ...PEERS[cell]])] };
  }

  // Mark as few blocking numbers as possible.
  let open = UNITS[unit].filter((i) => i !== cell && !grid[i]);
  while (open.length) {
    const blocked = (by: number) => open.filter((i) => PEERS[i].includes(by));
    const best = CELLS.filter((i) => grid[i] === digit).sort((a, b) => blocked(b).length - blocked(a).length)[0];
    if (best === undefined || !blocked(best).length) break; // the steps above rule out the rest
    open = open.filter((i) => !PEERS[i].includes(best));
    why.add(best);
  }
  text += steps.length
    ? `So in ${place(unit)}, ${digit} can only go in the glowing spot.`
    : `Look at ${place(unit)}. The marked ${digit}s block every other empty spot, so ${digit} can only go here.`;
  return { cell, digit, text, why: [...why], look: UNITS[unit] };
}
