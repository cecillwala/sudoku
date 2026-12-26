import { LIVES, PATH } from './levels';

const SLOWEST = 3; // times the level's target, after which there is no speed bonus
const MOST_HINTS = 3; // from here on there is no bonus at all

/**
 * `most` is what a perfect finish is worth. Half the points are for finishing, up to 30% for speed and up to 20% for accuracy.
 * Each hint takes a third off those two bonuses, so hints never cost the finishing points and can't buy a higher place.
 */
export function scorePoints(most: number, target: number, seconds: number, mistakes: number, hints: number): number {
  const late = seconds / target; // 1 or less beats the target time
  const speed = Math.min(1, Math.max(0, (SLOWEST - late) / (SLOWEST - 1)));
  const accuracy = Math.max(0, 1 - mistakes / LIVES);
  const alone = Math.max(0, 1 - hints / MOST_HINTS);
  return Math.round(most * (0.5 + (0.3 * speed + 0.2 * accuracy) * alone));
}

/** Harder levels are worth more. */
export const pointsFor = (level: number, seconds: number, mistakes: number, hints: number) =>
  scorePoints(500 + 25 * level, PATH[level - 1].target, seconds, mistakes, hints);
