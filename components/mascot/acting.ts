export type Mood = 'cheer' | 'sleep' | 'think' | 'sad' | 'hurt';

const { sin, exp, PI, max, floor } = Math;

/** Where every part of the body goes. Hand 0 is on the left of the screen and hand 1 on the right. */
const REST = {
  x: 0, y: 0, yaw: -0.1, pitch: 0, roll: 0, squash: 0,
  look: 0, lift: 0, // where the eyes point
  lid: 1, brow: 0, tilt: 0, // how open the eyes are, how high the brows are and how they slant
  // hands: place, bend at the wrist and stretch
  hx0: 1.36, hy0: -0.5, hz0: 0.12, hc0: 0.12, hs0: 1,
  hx1: 1.36, hy1: -0.5, hz1: 0.12, hc1: 0.12, hs1: 1,
  // feet: how far apart, up and forward, and how they tip and turn out
  fx: 0.47, fy: 0, fz: 0.1, fa: 0, fo: 0.85,
};
export type Part = keyof typeof REST;
export type Pose = Record<Part, number>;

type Hand = Partial<Record<'hx' | 'hy' | 'hz' | 'hc', number>>;
const both = (hand: Hand) => Object.fromEntries(Object.entries(hand).flatMap(([k, v]) => [[k + 0, v], [k + 1, v]])) as Partial<Pose>;

export const HOP = 0.82; // seconds from one jump to the next
const AIR = 0.68; // the part of a hop spent off the ground
export const hopPart = (t: number) => (t % HOP) / HOP / AIR; // 0 to 1 in the air, above 1 on the ground
export const WINCE = 1.25; // seconds of pain before it looks up again

/** What it does in each mood, `t` seconds in. The body follows these poses on springs, so they can jump. */
const ACT: Record<Mood, (t: number) => Partial<Pose>> = {
  think(t) {
    const jab = max(0, sin(t * 4.6)) ** 2; // the hand that points
    return {
      y: 0.03 * sin(t * 2.3), yaw: -0.05, roll: 0.06, look: -0.55, lift: 0.4, brow: 0.1, tilt: -0.12,
      hx0: 1.52 + 0.26 * jab, hy0: 0.56 + 0.2 * jab, hz0: 0.4, hc0: 0.9, hs0: 1.12 + 0.16 * jab, hy1: -0.45,
    };
  },
  cheer(t) {
    const p = hopPart(t), air = p < 1 ? 1 : 0, y = air * 4 * 0.72 * p * (1 - p);
    const landing = air ? 0 : sin((((t % HOP) / HOP - AIR) / (1 - AIR)) * PI), shake = sin(t * 15);
    return {
      y, squash: landing * 0.15 - air * 0.03, yaw: -0.05, roll: 0.1 * sin((t * PI) / HOP), brow: 0.12,
      ...both({ hy: 0.92, hz: 0.25 }),
      hx0: 1.42 + shake * 0.07, hx1: 1.42 - shake * 0.07, hc0: 0.45 + shake * 0.25, hc1: 0.45 - shake * 0.25,
      fy: y * 0.8, fx: 0.47 + air * 0.12, fa: air * 0.35, fo: 0.85 + air * 0.2,
    };
  },
  hurt(t) {
    const x = 0.22 * sin(t * 46) * exp(-4.2 * t);
    if (t > WINCE) return { x, yaw: -0.08, roll: 0.02, lid: 0.83, lift: -0.35, brow: -0.02, tilt: 0.24, ...both({ hy: -0.68 }) };
    const jolt = t < 0.2, tremble = 0.03 * sin(t * 26);
    return {
      x, y: jolt ? 0.22 : -0.05, squash: jolt ? -0.06 : 0.09, yaw: -0.08, roll: -0.05, brow: -0.02, tilt: 0.3, fo: 0.45,
      ...both({ hx: 1.02 + tremble, hy: 0.62, hz: 0.56, hc: -0.42 }),
    };
  },
  sad(t) {
    const breath = sin(t * 1.5);
    return {
      y: -0.53 + 0.012 * breath, squash: 0.03 + 0.015 * breath, pitch: -0.06, yaw: -0.05 + 0.04 * sin(t * 0.7), roll: 0.02 * sin(t * 0.7),
      look: 0.5 * sin(t * 0.75), lift: -0.25, lid: 0.85, brow: -0.02, tilt: 0.28,
      ...both({ hx: 1.42, hy: -1.31, hz: 0.35, hc: 1.42 }), fx: 0.52, fz: 0.86, fo: 0.5,
    };
  },
  sleep(t) {
    const breath = sin(t * 1.6);
    return {
      y: -0.53 + 0.02 * breath, squash: 0.03 - 0.035 * breath, roll: -0.1 + 0.015 * breath, pitch: -0.06, yaw: -0.05, lid: 0, tilt: 0.05, brow: -0.03,
      ...both({ hx: 1.3, hy: -1.24 + 0.02 * breath, hz: 0.4, hc: 0.95 }), fx: 0.5, fz: 0.86, fo: 0.6,
    };
  },
};
export const poseAt = (mood: Mood, t: number): Pose => ({ ...REST, ...ACT[mood](t) });

export const EYES = ['open', 'happy', 'shut', 'hurt'] as const;
export type Eyes = (typeof EYES)[number];
export type Mouth = 'side' | 'oh' | 'grin' | 'wobble' | 'frown' | 'snore';
export function faceAt(mood: Mood, t: number): [Eyes, Mouth] {
  if (mood === 'think') return ['open', t < 1.4 && floor(t * 7) % 2 ? 'oh' : 'side'];
  if (mood === 'cheer') return ['happy', 'grin'];
  if (mood === 'hurt' && t < WINCE) return ['hurt', 'wobble'];
  return mood === 'sleep' ? ['shut', 'snore'] : ['open', 'frown'];
}

/** The spring behind each part: how stiff it is and how fast it settles. */
const SPRINGS: Partial<Record<Part, [number, number]>> = {
  y: [620, 40], x: [1500, 55], squash: [420, 16], roll: [130, 12], yaw: [90, 13], lid: [300, 30], fx: [260, 20], fy: [260, 20], fz: [260, 20], fa: [260, 20],
};
export const springOf = (part: Part) => SPRINGS[part] ?? (/^h/.test(part) ? [150, 12.5] : [190, 19]);
