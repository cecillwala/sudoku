/** Every sound is synthesised here, so there are no audio files to load. */
export type Sound = 'intro' | 'pick' | 'fit' | 'line' | 'wrong' | 'level';
/** `digit` gives each number its own pitch. `lines` is how many rows, columns or boxes were finished at once. */
export type SoundOptions = { digit?: number; lines?: number };

/** D major pentatonic: any mix of these notes sounds good together. */
const SCALE = [293.66, 329.63, 369.99, 440, 493.88];
const note = (step: number) => SCALE[step % 5] * 2 ** Math.floor(step / 5);

type Bus = { dry: AudioNode; echo: AudioNode };
const buses = new WeakMap<BaseAudioContext, Bus>();

/** The shared output: a limiter so overlapping sounds never crackle, plus a soft, bright reverb. */
function busFor(ctx: BaseAudioContext): Bus {
  const known = buses.get(ctx);
  if (known) return known;
  const limiter = ctx.createDynamicsCompressor(), dry = ctx.createGain(), echo = ctx.createGain();
  limiter.threshold.value = -12;
  limiter.connect(ctx.destination);
  dry.connect(limiter);

  const size = Math.floor(ctx.sampleRate * 1.8), room = ctx.createBuffer(2, size, ctx.sampleRate);
  for (let side = 0; side < 2; side++) {
    const data = room.getChannelData(side);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 3.2;
  }
  const reverb = ctx.createConvolver(), bright = ctx.createBiquadFilter();
  reverb.buffer = room;
  bright.type = 'highpass';
  bright.frequency.value = 500;
  echo.connect(bright).connect(reverb).connect(limiter);

  const bus = { dry, echo };
  buses.set(ctx, bus);
  return bus;
}

export function schedule(ctx: BaseAudioContext, sound: Sound, { digit = 1, lines = 1 }: SoundOptions = {}) {
  const { dry, echo } = busFor(ctx), start = ctx.currentTime + 0.01;

  /** One pure tone that fades out. `to` bends its pitch. */
  const tone = (at: number, freq: number, length: number, gain: number, wet: number, detune = 0, to?: number) => {
    const osc = ctx.createOscillator(), amp = ctx.createGain(), send = ctx.createGain(), t = start + at;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length * 0.5);
    osc.detune.value = detune;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    send.gain.value = wet;
    osc.connect(amp).connect(dry);
    amp.connect(send).connect(echo);
    osc.start(t);
    osc.stop(t + length + 0.02);
  };
  /** A glassy bell. Two slightly mistuned copies beat against each other, which is the shimmer. */
  const bell = (at: number, freq: number, length: number, gain: number) => {
    tone(at, freq, length, gain * 0.6, 0.5, -5);
    tone(at, freq, length, gain * 0.6, 0.5, 6);
    tone(at, freq * 2, length * 0.7, gain * 0.3, 0.6, 9);
    tone(at, freq * 3.01, length * 0.4, gain * 0.16, 0.7);
    tone(at, freq * 5.4, length * 0.15, gain * 0.1, 0.7);
  };
  /** A soft mallet note, round and wooden. */
  const mallet = (at: number, freq: number, length: number, gain: number) => {
    tone(at, freq * 1.12, length, gain, 0.2, 0, freq);
    tone(at, freq * 4, length * 0.25, gain * 0.2, 0.3);
  };
  /** A mallet note that bounces: each repeat is quieter, quicker and a touch higher. */
  const bounce = (at: number, freq: number, gain: number, times: number) => {
    for (let i = 0, t = at, gap = 0.11; i < times; i++, t += gap, gap *= 0.68) mallet(t, freq * 1.03 ** i, 0.24 - i * 0.03, gain * 0.5 ** i);
  };
  /** Tiny random high bells, like light catching glass. */
  const sparkle = (at: number, length: number, count: number, gain: number) => {
    for (let i = 0; i < count; i++) tone(at + Math.random() * length, note(15 + Math.floor(Math.random() * 7)), 0.35, gain * (0.4 + Math.random() * 0.6), 1.2);
  };

  switch (sound) {
    case 'pick': // a small bubble that rises with the tile
      tone(0, note(digit) * 0.75, 0.16, 0.6, 0.4, 0, note(digit) * 1.5);
      tone(0.07, note(digit + 5), 0.25, 0.16, 1);
      break;
    case 'fit': // the tile lands, bounces and leaves a little ring behind
      bounce(0, note(digit), 0.7, 4);
      bell(0.03, note(digit + 5), 0.8, 0.17);
      break;
    case 'line': { // a run of bells that follows the light along the tiles
      const steps = 9 + Math.min(lines - 1, 2) * 3;
      for (let i = 0; i < steps; i++) bell(i * 0.055, note(3 + i), 0.9, 0.15 + i * 0.006);
      const end = steps * 0.055 + 0.03;
      [5, 8, 10, 12].forEach((step, i) => bell(end + i * 0.018, note(step), 1.7, 0.15));
      bounce(end, note(5), 0.3, 4);
      sparkle(0.15, end + 0.8, 14 + lines * 6, 0.05);
      break;
    }
    case 'wrong': // two soft notes that sag
      tone(0, 233.08, 0.26, 0.26, 0.25, 0, 207.65);
      tone(0.15, 174.61, 0.42, 0.28, 0.3, 0, 138.59);
      tone(0.15, 349.23, 0.3, 0.06, 0.4, 0, 277.18);
      break;
    case 'intro':
      [0, 3, 5, 8].forEach((step, i) => bell(i * 0.13, note(step), 1.3, 0.17));
      sparkle(0.35, 0.9, 10, 0.035);
      break;
    case 'level':
      [3, 5, 6, 8, 10].forEach((step, i) => {
        bounce(i * 0.12, note(step), 0.2, 2);
        bell(i * 0.12, note(step), 0.9, 0.15);
      });
      [8, 10, 11, 13].forEach((step, i) => bell(0.66 + i * 0.02, note(step), 2, 0.14));
      sparkle(0.5, 1.3, 18, 0.045);
  }
}

let ctx: AudioContext | undefined;
let muted = false;

export const setMuted = (value: boolean) => {
  muted = value;
};

export function play(sound: Sound, options?: SoundOptions) {
  if (!ctx || muted) return;
  const live = ctx;
  if (live.state === 'running') schedule(live, sound, options);
  else live.resume().then(() => !muted && schedule(live, sound, options), () => {});
}

/**
 * Turns sound on and plays the intro. Browsers may hold all sound back until the first
 * click, tap or key press, in which case the intro plays then. Returns a clean-up function.
 */
export function startSound() {
  if (!('AudioContext' in window)) return () => {};
  const live = (ctx = new AudioContext());
  const wake = () => void live.resume().catch(() => {});
  const events = ['pointerdown', 'pointerup', 'keydown'] as const;
  const stop = () => {
    live.onstatechange = null;
    events.forEach((e) => removeEventListener(e, wake, true));
  };
  const intro = () => {
    if (live.state !== 'running') return;
    stop();
    play('intro');
  };
  events.forEach((e) => addEventListener(e, wake, true));
  live.onstatechange = intro;
  intro();
  return () => {
    stop();
    if (ctx === live) ctx = undefined;
    void live.close();
  };
}
