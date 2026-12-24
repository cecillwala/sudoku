import { PATH } from './levels';

const SLOWEST = 3; // times the level's target, after which there is no speed bonus
const MOST_MISTAKES = 5; // from here on there is no accuracy bonus

/** Harder levels are worth more. Half the points are for finishing, up to 30% for speed and up to 20% for accuracy. */
export function pointsFor(level: number, seconds: number, mistakes: number): number {
  const most = 500 + 25 * level;
  const late = seconds / PATH[level - 1].target; // 1 or less beats the target time
  const speed = Math.min(1, Math.max(0, (SLOWEST - late) / (SLOWEST - 1)));
  const accuracy = Math.max(0, 1 - mistakes / MOST_MISTAKES);
  return Math.round(most * (0.5 + 0.3 * speed + 0.2 * accuracy));
}
