import type { StyleId } from './levels';

/** Every sound is synthesised here, so there are no audio files to load. Each art style has its own instruments. */
export type Sound = 'intro' | 'pick' | 'fit' | 'line' | 'wrong' | 'level' | 'lost' | 'star' | 'stars' | 'hint';
/** `digit` gives each number its own pitch, and says which star it is. `lines` is how many rows, columns or boxes were finished at once. */
export type SoundOptions = { digit?: number; lines?: number };

type Tone = {
  at: number; freq: number; length: number; gain: number;
  wet?: number; // how much goes to the reverb
  detune?: number;
  to?: number; // bends the pitch to this frequency
  wave?: OscillatorType;
  cut?: number; // lowpass frequency, which closes as the note fades
  attack?: number;
};
type Noise = { at: number; length: number; gain: number; freq: number; to?: number; pass?: BiquadFilterType; q?: number; wet?: number };
type Tools = { tone: (t: Tone) => void; noise: (n: Noise) => void; note: (step: number) => number };

type Kit = {
  /** Five notes. Any mix of them sounds good together. */
  scale: number[];
  /** Reverb: seconds, how fast it fades, and the lowest frequency it lets through. */
  room: [length: number, fade: number, low: number];
  /** Evens out the volume between styles. */
  loud: number;
  /** The melodic instrument, used for runs and chords. */
  play: (t: Tools, at: number, freq: number, length: number, gain: number) => void;
  /** Picking a tile up. */
  pick: (t: Tools, digit: number) => void;
  /** A tile landing, at the pitch `freq`. */
  land: (t: Tools, at: number, freq: number, gain: number, times: number) => void;
  /** Small scattered details behind the longer sounds. */
  dust: (t: Tools, at: number, freq: number, gain: number) => void;
  wrong: (t: Tools) => void;
  tune: Tune;
  /** Replaces the usual make-up of a sound, for a material that doesn't ring like a note. */
  own?: Partial<Record<Sound, (t: Tools, options: Required<SoundOptions>) => void>>;
};

/** Each style also has its own melody. The numbers are steps on its scale. */
type Tune = {
  /** The run behind a finished line, and the seconds between its notes. */
  run: number[]; gap: number;
  /** The chord that ends a run or a fanfare. */
  chord: number[];
  /** The notes of the next-level fanfare before its chord. */
  fanfare: number[];
};

/** Repeats a hit so it bounces: each one is quieter, quicker and a touch higher. */
const bounce = (at: number, times: number, hit: (at: number, bend: number, fade: number, i: number) => void) => {
  for (let i = 0, t = at, gap = 0.11; i < times; i++, t += gap, gap *= 0.68) hit(t, 1.03 ** i, 0.5 ** i, i);
};

const KITS: Record<StyleId, Kit> = {
  /** Glassy bells and round mallets. */
  bricks: {
    scale: [293.66, 329.63, 369.99, 440, 493.88],
    room: [1.8, 3.2, 500],
    loud: 1,
    tune: { run: [3, 4, 5, 6, 7, 8, 9, 10, 11], gap: 0.055, chord: [5, 8, 10, 12], fanfare: [3, 5, 6, 8, 10] },
    // Two slightly mistuned copies beat against each other, which is the shimmer.
    play({ tone }, at, freq, length, gain) {
      tone({ at, freq, length, gain: gain * 0.6, wet: 0.5, detune: -5 });
      tone({ at, freq, length, gain: gain * 0.6, wet: 0.5, detune: 6 });
      tone({ at, freq: freq * 2, length: length * 0.7, gain: gain * 0.3, wet: 0.6, detune: 9 });
      tone({ at, freq: freq * 3.01, length: length * 0.4, gain: gain * 0.16, wet: 0.7 });
      tone({ at, freq: freq * 5.4, length: length * 0.15, gain: gain * 0.1, wet: 0.7 });
    },
    pick({ tone, note }, digit) {
      tone({ at: 0, freq: note(digit) * 0.75, length: 0.16, gain: 0.6, wet: 0.4, to: note(digit) * 1.5 });
      tone({ at: 0.07, freq: note(digit + 5), length: 0.25, gain: 0.16, wet: 1 });
    },
    land({ tone }, at, freq, gain, times) {
      bounce(at, times, (t, bend, fade, i) => {
        const length = 0.24 - i * 0.03;
        tone({ at: t, freq: freq * bend * 1.12, length, gain: gain * fade, wet: 0.2, to: freq * bend });
        tone({ at: t, freq: freq * bend * 4, length: length * 0.25, gain: gain * fade * 0.2, wet: 0.3 });
      });
    },
    dust({ tone }, at, freq, gain) {
      tone({ at, freq: freq * 4, length: 0.35, gain, wet: 1.2 });
    },
    wrong({ tone }) {
      tone({ at: 0, freq: 233.08, length: 0.26, gain: 0.26, wet: 0.25, to: 207.65 });
      tone({ at: 0.15, freq: 174.61, length: 0.42, gain: 0.28, wet: 0.3, to: 138.59 });
      tone({ at: 0.15, freq: 349.23, length: 0.3, gain: 0.06, wet: 0.4, to: 277.18 });
    },
  },

  /** Woodblocks, a hollow box and sticks. Everything is a dry knock that stops at once, with no ringing notes. */
  wood: {
    scale: [392, 440, 493.88, 587.33, 659.26],
    room: [0.22, 5, 200],
    loud: 1,
    tune: { run: [], gap: 0, chord: [], fanfare: [] },
    // A wooden bar: its overtones are out of tune with it and die first, and the stick adds a click.
    play({ tone, noise }, at, freq, _length, gain) {
      tone({ at, freq: freq * 1.04, length: 0.13, gain: gain * 2, wet: 0.2, to: freq, attack: 0.001 });
      tone({ at, freq: freq * 2.756, length: 0.05, gain: gain * 1.1, wet: 0.2, attack: 0.001 });
      tone({ at, freq: freq * 5.404, length: 0.025, gain: gain * 0.5, attack: 0.001 });
      noise({ at, length: 0.05, gain: gain * 5, freq: freq * 1.5, pass: 'bandpass', q: 5, wet: 0.2 });
      noise({ at, length: 0.012, gain: gain * 1.6, freq: 2600 });
    },
    pick({ noise }, digit) {
      noise({ at: 0, length: 0.07, gain: 0.9, freq: 900, to: 2200, pass: 'bandpass', q: 1.5 }); // wood sliding on wood
      noise({ at: 0.05, length: 0.045, gain: 3.6, freq: 1150 + digit * 60, pass: 'bandpass', q: 7, wet: 0.2 });
    },
    // A block set down on a hollow box: a thud, the hollow of the box, and the knock itself.
    land({ tone, noise }, at, freq, gain) {
      tone({ at, freq: 190, length: 0.13, gain: gain * 1.1, to: 118, attack: 0.001 });
      noise({ at, length: 0.09, gain: gain * 3.4, freq: 390, pass: 'bandpass', q: 6, wet: 0.35 });
      tone({ at, freq, length: 0.08, gain: gain * 0.5, attack: 0.001, wet: 0.2 });
      noise({ at, length: 0.035, gain: gain * 2.2, freq: 1450, pass: 'bandpass', q: 3 });
    },
    dust({ noise }, at, freq, gain) {
      noise({ at, length: 0.03, gain: gain * 6, freq: freq * 1.4, pass: 'bandpass', q: 8, wet: 0.2 });
    },
    wrong({ tone, noise }) { // two dull knocks on a thick plank
      [0, 0.16].forEach((at, i) => {
        tone({ at, freq: 125 - i * 25, length: 0.15, gain: 0.55, to: 80 - i * 14, attack: 0.001 });
        noise({ at, length: 0.07, gain: 1.6, freq: 240 - i * 50, pass: 'bandpass', q: 4 });
      });
    },
    own: {
      fit(t, { digit }) { // it lands, then rattles as it settles
        const freq = t.note(digit);
        KITS.wood.land(t, 0, freq, 1.25, 1);
        KITS.wood.play(t, 0.085, freq * 1.1, 0, 0.14);
        KITS.wood.play(t, 0.135, freq * 1.16, 0, 0.07);
      },
      line(t, { lines }) { // a stick dragged along a row of bars, then a knock on the box
        const bars = 13 + lines * 3;
        for (let i = 0; i < bars; i++) KITS.wood.play(t, i * 0.038, 420 * 1.065 ** i, 0, 0.12 + (i % 3 ? 0 : 0.05));
        const end = bars * 0.038 + 0.05;
        [0, 0.13, 0.2].forEach((late, i) => KITS.wood.land(t, end + late, [392, 494, 587][i], [0.6, 0.4, 0.55][i], 1));
      },
      intro(t) {
        [[0, 2], [0.13, 2], [0.26, 5], [0.45, 3]].forEach(([at, step]) => KITS.wood.play(t, at, t.note(step), 0, 0.17));
      },
      level(t) { // a woodblock rhythm over the box
        [[0, 0], [0.16, 3], [0.24, 3], [0.36, 5], [0.52, 2], [0.6, 5], [0.76, 7]].forEach(([at, step]) => KITS.wood.play(t, at, t.note(step), 0, 0.16));
        [0, 0.36, 0.76, 0.92].forEach((at) => KITS.wood.land(t, at, 392, 0.42, 1));
      },
    },
  },

  /** Bubbles and jelly: every note swoops up and pops. */
  candy: {
    scale: [349.23, 392, 440, 523.25, 587.33],
    room: [0.9, 3, 600],
    loud: 1.1,
    tune: { run: [3, 6, 4, 7, 5, 8, 6, 9, 7, 10], gap: 0.055, chord: [5, 7, 10], fanfare: [3, 8, 5, 10, 7] },
    play({ tone }, at, freq, length, gain) {
      tone({ at, freq: freq * 0.55, length: 0.09, gain: gain * 0.9, wet: 0.3, to: freq * 1.25 });
      tone({ at: at + 0.045, freq, length: length * 0.6, gain, wet: 0.45, wave: 'triangle' });
      tone({ at: at + 0.045, freq: freq * 2, length: length * 0.3, gain: gain * 0.35, wet: 0.5, detune: 8 });
    },
    pick({ tone, note }, digit) {
      tone({ at: 0, freq: note(digit) * 0.4, length: 0.08, gain: 0.6, wet: 0.2, to: note(digit) * 1.4 });
      tone({ at: 0.075, freq: note(digit) * 0.8, length: 0.09, gain: 0.55, wet: 0.2, to: note(digit) * 2.8 });
    },
    land({ tone, noise }, at, freq, gain, times) {
      bounce(at, times, (t, bend, fade) => {
        tone({ at: t, freq: freq * 1.7 * bend, length: 0.07, gain: gain * fade * 0.6, wet: 0.3, to: freq * 0.7 });
        tone({ at: t + 0.035, freq: freq * 0.6 * bend, length: 0.17, gain: gain * fade, wet: 0.3, to: freq * 1.1 });
        noise({ at: t, length: 0.02, gain: gain * fade * 0.25, freq: 3000, pass: 'highpass' });
      });
    },
    dust({ tone }, at, freq, gain) {
      tone({ at, freq: freq * 1.6, length: 0.08, gain: gain * 1.5, wet: 0.7, to: freq * 3.6 });
    },
    wrong({ tone }) {
      [420, 330, 250, 180].forEach((freq, i) => tone({ at: i * 0.075, freq, length: 0.12, gain: 0.4, wet: 0.15, to: freq * 0.45 })); // it sinks
    },
  },

  /** Rustling sheets, soft pats and a small music box. */
  paper: {
    scale: [261.63, 293.66, 329.63, 392, 440],
    room: [0.8, 3.4, 700],
    loud: 1.6,
    tune: { run: [8, 7, 5, 6, 8, 10], gap: 0.09, chord: [5, 8], fanfare: [8, 7, 5, 7, 8] },
    play({ tone, noise }, at, freq, length, gain) {
      tone({ at, freq: freq * 2, length: length * 0.5, gain: gain * 0.9, wet: 0.35, wave: 'triangle' });
      tone({ at, freq: freq * 6, length: length * 0.12, gain: gain * 0.2, wet: 0.4 });
      noise({ at, length: 0.03, gain: gain * 0.6, freq: 3200, pass: 'bandpass' });
    },
    pick({ noise, tone, note }, digit) {
      noise({ at: 0, length: 0.15, gain: 0.8, freq: 1800, to: 6500, pass: 'bandpass', q: 0.8 });
      tone({ at: 0.05, freq: note(digit) * 2, length: 0.12, gain: 0.14, wet: 0.3, wave: 'triangle' });
    },
    land({ tone, noise }, at, freq, gain, times) {
      bounce(at, Math.min(times, 2), (t, bend, fade) => {
        noise({ at: t, length: 0.08, gain: gain * fade * 1.1, freq: 1500, to: 500, pass: 'lowpass' });
        tone({ at: t, freq: freq * bend, length: 0.18, gain: gain * fade * 0.8, wet: 0.25, wave: 'triangle' });
      });
    },
    dust({ noise }, at, freq, gain) {
      noise({ at, length: 0.07, gain: gain * 2, freq: freq * 9, pass: 'bandpass', q: 1.5, wet: 0.3 });
    },
    wrong({ noise, tone }) {
      noise({ at: 0, length: 0.24, gain: 0.55, freq: 4200, to: 700, pass: 'bandpass', q: 1.2 }); // a tear
      tone({ at: 0.05, freq: 220, length: 0.18, gain: 0.26, wet: 0.2, wave: 'triangle' });
      tone({ at: 0.2, freq: 164.81, length: 0.32, gain: 0.3, wet: 0.2, wave: 'triangle' });
    },
  },

  /** An old handheld: square waves, no reverb, quick little trills. */
  arcade: {
    scale: [261.63, 293.66, 329.63, 392, 440],
    room: [0.25, 5, 900],
    loud: 1.4,
    tune: { run: [0, 2, 5, 7, 5, 7, 10, 12, 10, 12, 15], gap: 0.045, chord: [15], fanfare: [5, 5, 5, 8, 10] },
    play({ tone }, at, freq, length, gain) {
      tone({ at, freq, length: length * 0.4, gain: gain * 0.5, wave: 'square', cut: 5200, wet: 0.1 });
      tone({ at: at + 0.045, freq: freq * 2, length: length * 0.3, gain: gain * 0.3, wave: 'square', cut: 6000, wet: 0.1 });
    },
    pick({ tone, note }, digit) {
      tone({ at: 0, freq: note(digit), length: 0.05, gain: 0.24, wave: 'square', cut: 5000 });
      tone({ at: 0.045, freq: note(digit) * 1.5, length: 0.08, gain: 0.24, wave: 'square', cut: 5000 });
    },
    land({ tone, noise }, at, freq, gain, times) {
      noise({ at, length: 0.05, gain: gain * 0.35, freq: 2400, pass: 'lowpass' });
      for (let i = 0; i < Math.min(times, 3); i++)
        tone({ at: at + i * 0.055, freq: freq * [1, 1.5, 2][i], length: 0.09, gain: gain * 0.34 * 0.75 ** i, wave: 'square', cut: 4200 });
    },
    dust({ tone }, at, freq, gain) {
      tone({ at, freq: freq * 4, length: 0.05, gain: gain * 0.8, wave: 'square', cut: 7000 });
    },
    wrong({ tone }) {
      [196, 155.56, 116.54].forEach((freq, i) => tone({ at: i * 0.1, freq, length: 0.16, gain: 0.2, wave: 'square', cut: 1800, to: freq * 0.9 }));
    },
  },

  /** Thin glass and icicles in a wide, cold room. */
  ice: {
    scale: [329.63, 369.99, 415.3, 493.88, 554.37],
    room: [3, 2.4, 900],
    loud: 0.9,
    tune: { run: [14, 12, 13, 11, 10, 8, 9], gap: 0.08, chord: [5, 9, 11, 13], fanfare: [13, 11, 10, 8] },
    play({ tone }, at, freq, length, gain) {
      tone({ at, freq: freq * 2, length: length * 1.3, gain: gain * 0.6, wet: 0.9, detune: -4 });
      tone({ at, freq: freq * 2, length: length * 1.3, gain: gain * 0.4, wet: 0.9, detune: 7 });
      tone({ at, freq: freq * 5.52, length: length * 0.5, gain: gain * 0.24, wet: 1 });
      tone({ at, freq: freq * 10.8, length: length * 0.12, gain: gain * 0.14, wet: 1 });
    },
    pick({ tone, noise, note }, digit) {
      noise({ at: 0, length: 0.03, gain: 0.2, freq: 5000, pass: 'highpass', wet: 0.5 });
      tone({ at: 0, freq: note(digit) * 4, length: 0.4, gain: 0.2, wet: 0.9 });
    },
    land({ tone, noise }, at, freq, gain, times) {
      bounce(at, times, (t, bend, fade) => {
        noise({ at: t, length: 0.025, gain: gain * fade * 0.5, freq: 3800, pass: 'highpass', wet: 0.4 });
        tone({ at: t, freq: freq * 2 * bend, length: 0.45, gain: gain * fade * 0.5, wet: 0.7 });
        tone({ at: t, freq: freq * 5.4 * bend, length: 0.2, gain: gain * fade * 0.24, wet: 0.8 });
      });
    },
    dust({ tone }, at, freq, gain) {
      tone({ at, freq: freq * 7, length: 0.6, gain: gain * 0.8, wet: 1.4 });
    },
    wrong({ tone, noise }) {
      [0, 0.04, 0.09, 0.17].forEach((at) => noise({ at, length: 0.03, gain: 0.4, freq: 2600, pass: 'bandpass', q: 2, wet: 0.4 })); // a crack
      tone({ at: 0.03, freq: 311.13, length: 0.35, gain: 0.24, wet: 0.5, to: 277.18 });
      tone({ at: 0.18, freq: 233.08, length: 0.5, gain: 0.26, wet: 0.5, to: 196 });
    },
  },

  /** Heavy slabs and bronze bowls in a temple. */
  stone: {
    scale: [146.83, 174.61, 196, 220, 261.63],
    room: [2.8, 2.6, 180],
    loud: 0.75,
    tune: { run: [0, 3, 5, 8], gap: 0.14, chord: [0, 3, 5], fanfare: [0, 0, 3, 5] },
    play({ tone, noise }, at, freq, length, gain) {
      tone({ at, freq, length: length * 1.7, gain: gain * 0.9, wet: 0.6, detune: -5, attack: 0.012 });
      tone({ at, freq, length: length * 1.7, gain: gain * 0.6, wet: 0.6, detune: 8, attack: 0.012 });
      tone({ at, freq: freq * 2.71, length: length * 0.9, gain: gain * 0.5, wet: 0.7 });
      tone({ at, freq: freq * 5.15, length: length * 0.4, gain: gain * 0.2, wet: 0.7 });
      noise({ at, length: 0.03, gain: gain * 0.5, freq: 600, pass: 'lowpass' });
    },
    pick({ noise, tone, note }, digit) {
      noise({ at: 0, length: 0.13, gain: 0.55, freq: 500, to: 1300, pass: 'bandpass', q: 1.4, wet: 0.3 }); // stone sliding
      tone({ at: 0.06, freq: note(digit) * 2, length: 0.25, gain: 0.18, wet: 0.7 });
    },
    land({ noise, tone }, at, freq, gain, times) {
      bounce(at, Math.min(times, 2), (t, bend, fade) => {
        tone({ at: t, freq: 150 * bend, length: 0.22, gain: gain * fade * 1.1, wet: 0.2, to: 62 });
        noise({ at: t, length: 0.07, gain: gain * fade, freq: 900, pass: 'lowpass', wet: 0.4 });
        tone({ at: t, freq: freq * 2, length: 0.5, gain: gain * fade * 0.4, wet: 0.7 });
      });
    },
    dust({ noise }, at, freq, gain) {
      noise({ at, length: 0.03, gain: gain * 3, freq: 900 + freq * 2, pass: 'bandpass', q: 6, wet: 0.6 });
    },
    wrong({ noise, tone }) {
      noise({ at: 0, length: 0.3, gain: 0.6, freq: 420, to: 180, pass: 'lowpass', wet: 0.3 });
      tone({ at: 0, freq: 116.54, length: 0.3, gain: 0.4, wet: 0.4, to: 98 });
      tone({ at: 0.17, freq: 87.31, length: 0.55, gain: 0.45, wet: 0.4, to: 65.41 });
    },
  },

  /** Warm synths with a buzz of electricity. */
  neon: {
    scale: [185, 220, 246.94, 277.18, 329.63],
    room: [1.6, 2.6, 400],
    loud: 1.5,
    tune: { run: [0, 5, 0, 5, 3, 8, 3, 8, 5, 10], gap: 0.055, chord: [0, 5, 7, 9], fanfare: [0, 5, 3, 5, 8] },
    play({ tone }, at, freq, length, gain) {
      tone({ at, freq, length: length * 0.8, gain: gain * 0.5, wave: 'sawtooth', cut: 3400, wet: 0.5, detune: -9 });
      tone({ at, freq, length: length * 0.8, gain: gain * 0.5, wave: 'sawtooth', cut: 3400, wet: 0.5, detune: 9 });
      tone({ at, freq: freq * 2, length: length * 0.5, gain: gain * 0.5, wet: 0.6 });
    },
    pick({ tone, note }, digit) {
      tone({ at: 0, freq: note(digit), length: 0.16, gain: 0.55, wave: 'sawtooth', cut: 2600, wet: 0.4, to: note(digit) * 2 });
    },
    land({ tone }, at, freq, gain, times) {
      tone({ at, freq: 130, length: 0.16, gain: gain * 0.9, to: 48 });
      for (let i = 0; i < times; i++) // an echo that fades, like a sign flickering on
        tone({ at: at + i * 0.1, freq: freq * 2, length: 0.2, gain: gain * 0.36 * 0.5 ** i, wave: 'sawtooth', cut: 2800, wet: 0.5, detune: i % 2 ? 8 : -8 });
    },
    dust({ tone }, at, freq, gain) {
      tone({ at, freq: freq * 4, length: 0.12, gain: gain * 0.7, wave: 'sawtooth', cut: 6500, wet: 1 });
    },
    wrong({ tone }) {
      [0, 0.09, 0.22].forEach((at, i) => // a sign shorting out
        tone({ at, freq: 92.5 - i * 8, length: [0.07, 0.1, 0.34][i], gain: 0.34, wave: 'sawtooth', cut: 1300, wet: 0.25, detune: i * 15 }));
      tone({ at: 0.22, freq: 98, length: 0.34, gain: 0.2, wave: 'sawtooth', cut: 1100, wet: 0.25 });
    },
  },

  /** Spray cans and a slow hip-hop beat. */
  graffiti: {
    scale: [220, 261.63, 293.66, 329.63, 392],
    room: [0.6, 3.5, 300],
    loud: 1,
    tune: { run: [], gap: 0, chord: [], fanfare: [] },
    // A round bass note with a little grit.
    play({ tone }, at, freq, length, gain) {
      tone({ at, freq: freq / 2, length, gain, wave: 'triangle', cut: 900 });
      tone({ at, freq: freq / 4, length, gain: gain * 1.1 });
    },
    pick({ noise }, digit) { // the ball rattles in the can
      [0, 0.055, 0.1].forEach((at, i) => noise({ at, length: 0.035, gain: 1.5 - i * 0.3, freq: 2600 + digit * 90 + i * 350, pass: 'bandpass', q: 9, wet: 0.2 }));
    },
    land({ tone, noise }, at, _freq, gain) { // kick drum
      tone({ at, freq: 165, length: 0.3, gain, to: 46, attack: 0.002 });
      noise({ at, length: 0.02, gain: gain * 0.7, freq: 1800 });
    },
    dust({ noise }, at, freq, gain) {
      noise({ at, length: 0.05, gain: gain * 2, freq: 5200 + freq, pass: 'highpass' });
    },
    wrong({ noise, tone }) { // a record scratch, there and back
      noise({ at: 0, length: 0.13, gain: 2, freq: 700, to: 3000, pass: 'bandpass', q: 3 });
      noise({ at: 0.14, length: 0.2, gain: 2, freq: 2600, to: 380, pass: 'bandpass', q: 3 });
      tone({ at: 0.14, freq: 420, length: 0.2, gain: 0.16, wave: 'sawtooth', cut: 2000, to: 90 });
    },
    own: {
      fit(t, { digit }) { // a short burst of paint over a kick, with the number's own bass note
        t.noise({ at: 0, length: 0.2, gain: 0.55, freq: 3200 + digit * 160, pass: 'highpass' });
        KITS.graffiti.land(t, 0, 0, 0.6, 1);
        KITS.graffiti.play(t, 0.01, t.note(digit) * 2, 0.32, 0.22);
      },
      line(t, { lines }) { // one long sweep of the can, finished with a drum fill
        const sweep = 0.55 + lines * 0.12;
        t.noise({ at: 0, length: sweep * 1.5, gain: 0.7, freq: 1500, to: 6500, pass: 'bandpass', q: 0.8, wet: 0.2 });
        beat(t, sweep, [[0, 'kick'], [0.13, 'snare'], [0.26, 'kick'], [0.33, 'kick'], [0.46, 'snare']]);
        [0, 3, 5].forEach((step, i) => KITS.graffiti.play(t, sweep + [0, 0.26, 0.46][i], t.note(step) * 2, 0.35, 0.2));
      },
      intro(t) {
        KITS.graffiti.pick(t, 5);
        [0.16, 0.3, 0.44].forEach((at, i) => t.noise({ at, length: 0.035, gain: 1.2, freq: 2700 + i * 400, pass: 'bandpass', q: 9, wet: 0.2 }));
        t.noise({ at: 0.6, length: 0.7, gain: 0.55, freq: 2400, to: 6000, pass: 'bandpass', q: 0.8, wet: 0.2 });
      },
      level(t) { // one bar of a beat
        beat(t, 0, [[0, 'kick'], [0.3, 'snare'], [0.45, 'kick'], [0.6, 'kick'], [0.9, 'snare'], [1.05, 'snare'], [1.2, 'kick']]);
        for (let i = 0; i < 8; i++) t.noise({ at: i * 0.15, length: 0.04, gain: i % 2 ? 0.16 : 0.26, freq: 7000, pass: 'highpass' });
        [[0, 0], [0.45, 3], [0.6, 2], [0.9, 1], [1.2, 0]].forEach(([at, step]) => KITS.graffiti.play(t, at, t.note(step) * 2, 0.4, 0.2));
      },
    },
  },
};

function beat(t: Tools, start: number, hits: [at: number, drum: 'kick' | 'snare'][]) {
  for (const [at, drum] of hits) {
    if (drum === 'kick') KITS.graffiti.land(t, start + at, 0, 0.48, 1);
    else {
      t.noise({ at: start + at, length: 0.16, gain: 0.4, freq: 1500, pass: 'highpass', wet: 0.3 });
      t.tone({ at: start + at, freq: 230, length: 0.12, gain: 0.24, to: 160, attack: 0.001 });
    }
  }
}

type Bus = { dry: AudioNode; echo: AudioNode; hiss: AudioBuffer };
let live: { ctx: AudioContext; volume: GainNode } | undefined; // what the player hears
let volume = 1;
const buses = new WeakMap<BaseAudioContext, Map<StyleId, Bus>>();

/** A style's output: a limiter so overlapping sounds never crackle, plus that style's reverb. */
function busFor(ctx: BaseAudioContext, style: StyleId): Bus {
  const made = buses.get(ctx) ?? new Map<StyleId, Bus>();
  buses.set(ctx, made);
  const known = made.get(style);
  if (known) return known;
  const limiter = ctx.createDynamicsCompressor(), dry = ctx.createGain(), echo = ctx.createGain(), out = ctx.createGain();
  limiter.threshold.value = -12;
  out.gain.value = KITS[style].loud;
  limiter.connect(out).connect(ctx === live?.ctx ? live.volume : ctx.destination);
  dry.connect(limiter);

  const [length, fade, low] = KITS[style].room;
  const size = Math.floor(ctx.sampleRate * length), room = ctx.createBuffer(2, size, ctx.sampleRate);
  for (let side = 0; side < 2; side++) {
    const data = room.getChannelData(side);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size) ** fade;
  }
  const reverb = ctx.createConvolver(), bright = ctx.createBiquadFilter();
  reverb.buffer = room;
  bright.type = 'highpass';
  bright.frequency.value = low;
  echo.connect(bright).connect(reverb).connect(limiter);

  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const bus = { dry, echo, hiss };
  made.set(style, bus);
  return bus;
}

export function schedule(ctx: BaseAudioContext, style: StyleId, sound: Sound, { digit = 1, lines = 1 }: SoundOptions = {}) {
  const { dry, echo, hiss } = busFor(ctx, style), start = ctx.currentTime + 0.01, kit = KITS[style];
  const note = (step: number) => kit.scale[step % 5] * 2 ** Math.floor(step / 5);

  /** Fades a source in and out, then sends it to the speakers and the reverb. */
  const shape = (source: AudioNode, t: number, length: number, gain: number, wet: number, attack = 0.005) => {
    const amp = ctx.createGain(), send = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), t + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    send.gain.value = wet;
    source.connect(amp).connect(dry);
    amp.connect(send).connect(echo);
  };
  const tone = ({ at, freq, length, gain, wet = 0, detune = 0, to, wave = 'sine', cut, attack }: Tone) => {
    const osc = ctx.createOscillator(), t = start + at;
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length * 0.5);
    osc.detune.value = detune;
    let source: AudioNode = osc;
    if (cut) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cut, t);
      filter.frequency.exponentialRampToValueAtTime(cut * 0.3, t + length);
      source = osc.connect(filter);
    }
    shape(source, t, length, gain, wet, attack);
    osc.start(t);
    osc.stop(t + length + 0.02);
  };
  const noise = ({ at, length, gain, freq, to, pass = 'lowpass', q = 0.7, wet = 0 }: Noise) => {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), t = start + at;
    source.buffer = hiss;
    filter.type = pass;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    if (to) filter.frequency.exponentialRampToValueAtTime(to, t + length);
    shape(source.connect(filter), t, length, gain, wet, 0.003);
    source.start(t, Math.random() * 0.5);
    source.stop(t + length + 0.02);
  };

  const tools = { tone, noise, note };
  const ring = (at: number, step: number, length: number, gain: number) => kit.play(tools, at, note(step), length, gain);
  const sprinkle = (at: number, length: number, count: number, gain: number) => {
    for (let i = 0; i < count; i++)
      kit.dust(tools, at + Math.random() * length, note(5 + Math.floor(Math.random() * 7)), gain * (0.4 + Math.random() * 0.6));
  };

  const { run, gap, chord, fanfare } = kit.tune;
  const own = kit.own?.[sound];
  if (own) return own(tools, { digit, lines });

  switch (sound) {
    case 'pick':
      kit.pick(tools, digit);
      break;
    case 'fit': // the tile lands, bounces and leaves a little ring behind
      kit.land(tools, 0, note(digit), 0.7, 4);
      ring(0.03, digit + 5, 0.8, 0.17);
      break;
    case 'line': { // a run of notes behind the light along the tiles, longer for more lines
      const notes = run.concat(Array.from({ length: Math.min(lines - 1, 2) * 3 }, (_, i) => run.at(-1)! + i + 1));
      notes.forEach((step, i) => ring(i * gap, step, 0.9, 0.15 + i * 0.006));
      const end = notes.length * gap + 0.03;
      chord.forEach((step, i) => ring(end + i * 0.018, step, 1.7, 0.15));
      kit.land(tools, end, note(5), 0.3, 4);
      sprinkle(0.15, end + 0.8, 14 + lines * 6, 0.05);
      break;
    }
    case 'wrong': // two soft notes that sag
      kit.wrong(tools);
      break;
    case 'star': // each star rings higher than the last
      kit.land(tools, 0, note(digit * 2), 0.6, 2);
      ring(0.02, digit * 2 + 1, 1.2, 0.2);
      ring(0.09, digit * 2 + 3, 1.1, 0.13);
      sprinkle(0.05, 0.45, 9, 0.04);
      break;
    case 'stars': { // a chord, then a beat for each bounce of the stars
      const steps = chord.length ? chord : [0, 2, 4]; // wood and graffiti have no chord of their own
      steps.forEach((step, i) => ring(i * 0.05, step, 1.8, 0.15));
      for (let i = 0; i < lines * 2; i++) ring(0.3 + i * 0.6, steps[i % steps.length] + 5, 0.7, 0.07);
      sprinkle(0.1, 1.6, 10 + lines * 6, 0.04);
      break;
    }
    case 'hint':
      ring(0, 4, 0.9, 0.14);
      ring(0.13, 7, 1.2, 0.14);
      break;
    case 'lost': // the opening of the fanfare, walking back down
      fanfare.slice(0, 4).reverse().forEach((step, i) => ring(i * 0.2, step, 1.2, 0.15));
      break;
    case 'intro':
      fanfare.slice(0, 4).forEach((step, i) => ring(i * 0.13, step, 1.3, 0.17));
      sprinkle(0.35, 0.9, 10, 0.035);
      break;
    case 'level': {
      const beat = Math.max(0.12, gap * 1.4), end = fanfare.length * beat + 0.06;
      fanfare.forEach((step, i) => {
        kit.land(tools, i * beat, note(step), 0.2, 2);
        ring(i * beat, step, 0.9, 0.15);
      });
      chord.forEach((step, i) => ring(end + i * 0.02, step + 3, 2, 0.14));
      sprinkle(0.5, 1.3, 18, 0.045);
    }
  }
}

let style: StyleId = 'bricks';

/** From 0, which is silent, to 1. Sounds that are already ringing change too. */
export const setVolume = (value: number) => {
  volume = value;
  live?.volume.gain.setTargetAtTime(loudness(), live.ctx.currentTime, 0.02);
};
const loudness = () => volume ** 2; // ears hear this as an even slide

/** Every sound after this uses the instruments of `next`. */
export const setSoundStyle = (next: StyleId) => {
  style = next;
};

export function play(sound: Sound, options?: SoundOptions) {
  if (!live || !volume) return;
  const { ctx } = live, kit = style;
  if (ctx.state === 'running') schedule(ctx, kit, sound, options);
  else ctx.resume().then(() => volume && schedule(ctx, kit, sound, options), () => {});
}

/**
 * Turns sound on and plays the intro. Browsers may hold all sound back until the first
 * click, tap or key press, in which case the intro plays then. Returns a clean-up function.
 */
export function startSound() {
  if (!('AudioContext' in window)) return () => {};
  const ctx = new AudioContext(), output = ctx.createGain();
  output.gain.value = loudness();
  output.connect(ctx.destination);
  live = { ctx, volume: output };
  const wake = () => void ctx.resume().catch(() => {});
  const events = ['pointerdown', 'pointerup', 'keydown'] as const;
  const stop = () => {
    ctx.onstatechange = null;
    events.forEach((e) => removeEventListener(e, wake, true));
  };
  const intro = () => {
    if (ctx.state !== 'running') return;
    stop();
    play('intro');
  };
  events.forEach((e) => addEventListener(e, wake, true));
  ctx.onstatechange = intro;
  intro();
  return () => {
    stop();
    if (live?.ctx === ctx) live = undefined;
    void ctx.close();
  };
}
