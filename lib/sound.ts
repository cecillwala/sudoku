/** Every sound is synthesised here, so there are no audio files to load. */
export type Sound = 'intro' | 'pick' | 'fit' | 'wrong' | 'level';

type Note = { at: number; freq: number; to?: number; length: number; gain: number; type?: OscillatorType };

function tone(ctx: BaseAudioContext, out: AudioNode, start: number, { at, freq, to, length, gain, type = 'sine' }: Note) {
  const osc = ctx.createOscillator(), amp = ctx.createGain(), t = start + at;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(amp).connect(out);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

/** A short burst of filtered noise: the "clack" of one brick against another. */
function clack(ctx: BaseAudioContext, out: AudioNode, start: number, freq: number, gain: number) {
  const size = Math.floor(ctx.sampleRate * 0.05);
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 4;
  const noise = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain();
  noise.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  amp.gain.value = gain;
  noise.connect(filter).connect(amp).connect(out);
  noise.start(start);
}

export function schedule(ctx: BaseAudioContext, sound: Sound, out: AudioNode = ctx.destination) {
  const now = ctx.currentTime + 0.01;
  const notes = (list: Note[]) => list.forEach((n) => tone(ctx, out, now, n));
  const chime = (at: number, freq: number, length: number, gain: number): Note[] => [
    { at, freq, length, gain, type: 'triangle' },
    { at, freq: freq * 2, length: length * 0.6, gain: gain * 0.35 },
  ];
  if (sound === 'intro') notes([[0, 392], [0.12, 523.25], [0.24, 659.25], [0.38, 783.99]].flatMap(([at, f]) => chime(at, f, 0.7, 0.16)));
  if (sound === 'pick') {
    clack(ctx, out, now, 2600, 0.5);
    notes([{ at: 0, freq: 420, to: 760, length: 0.11, gain: 0.2, type: 'triangle' }]);
  }
  if (sound === 'fit') {
    clack(ctx, out, now, 1500, 1.4);
    notes([
      { at: 0, freq: 210, to: 95, length: 0.13, gain: 0.55 },
      { at: 0, freq: 880, to: 700, length: 0.05, gain: 0.12, type: 'triangle' },
    ]);
  }
  if (sound === 'wrong')
    notes([
      { at: 0, freq: 196, to: 180, length: 0.17, gain: 0.2, type: 'sawtooth' },
      { at: 0.17, freq: 139, to: 110, length: 0.32, gain: 0.24, type: 'sawtooth' },
    ]);
  if (sound === 'level') {
    notes([[0, 523.25], [0.11, 659.25], [0.22, 783.99], [0.33, 1046.5]].flatMap(([at, f]) => chime(at, f, 0.32, 0.18)));
    notes([[0.48, 783.99], [0.48, 1046.5], [0.48, 1318.5]].flatMap(([at, f]) => chime(at, f, 0.95, 0.12)));
  }
}

let ctx: AudioContext | undefined;
let muted = false;

export const setMuted = (value: boolean) => {
  muted = value;
};

export function play(sound: Sound) {
  if (!ctx || muted) return;
  const live = ctx;
  if (live.state === 'running') schedule(live, sound);
  else live.resume().then(() => !muted && schedule(live, sound), () => {});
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
