import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { StyleId } from '@/lib/levels';
import type { Mood } from './acting';
import Figure from './figure';

export type Part = { style: StyleId; mood: Mood; digit?: number };
/** A canvas the mascot plays on. It is told when the first picture is up, and if 3D turns out not to work here. */
type Spot = Part & { canvas: HTMLCanvasElement; shown: boolean; onReady: () => void; onFail: () => void };

/* There is one mascot and one 3D context for the whole game. It plays on the canvas that was added last, and each
   finished picture is copied there. With no canvas to play on, nothing runs. */
const spots: Spot[] = [];
let gl: T.WebGLRenderer | null = null;
let figure: Figure | undefined;
let broken = false;

/** Phones draw 30 pictures a second to stay cool, and everything else up to 60. */
let gap = 0;
let plain = false; // a simpler picture, for a device that can't keep up

function start() {
  if (gl) return gl;
  if (broken) throw new Error('3D is not available');
  const canvas = document.createElement('canvas');
  // Drawing 3D without a graphics chip would slow the whole game down, so that counts as not having it.
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!context) {
    broken = true;
    throw new Error('3D is not available');
  }
  gl = new T.WebGLRenderer({ canvas, context, alpha: true });
  gl.setClearColor(0, 0);
  gl.toneMapping = T.NeutralToneMapping;
  gl.toneMappingExposure = 1.02;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.setScissorTest(true);
  gl.setSize(64, 64, false);
  canvas.addEventListener('webglcontextlost', fail);
  gap = matchMedia('(pointer: coarse)').matches ? 1000 / 30 : 1000 / 60;
  return gl;
}

/** The mascot itself, in a room that lights it. */
function cast(renderer: T.WebGLRenderer) {
  if (figure) return figure;
  const light = new T.PMREMGenerator(renderer);
  figure = new Figure(light.fromScene(new RoomEnvironment(), 0.04).texture);
  light.dispose();
  return figure;
}

function fail() {
  broken = true;
  cancelAnimationFrame(frame);
  frame = 0;
  for (const spot of spots.splice(0)) spot.onFail();
}

const breath = () => new Promise((done) => setTimeout(done, 60));

/** Gets the mascot ready before it is needed, so that it can appear without a hitch. It pauses between steps to let the game go on. */
export async function warm(style: StyleId) {
  const renderer = start();
  await breath();
  const actor = cast(renderer);
  await breath();
  if (spots.length || broken) return; // it is already at work
  actor.act(style, 'hurt');
  await breath();
  if (!spots.length) await renderer.compileAsync(actor.scene, actor.camera);
}

/** Puts the mascot on a canvas. The answer takes it off again. */
export function show(canvas: HTMLCanvasElement, part: Part, onReady: () => void, onFail: () => void) {
  cast(start());
  const spot: Spot = { ...part, canvas, shown: false, onReady, onFail };
  spots.push(spot);
  enter(spot);
  return () => {
    const i = spots.indexOf(spot), wasLast = i === spots.length - 1;
    if (i < 0) return;
    spots.splice(i, 1);
    if (wasLast && spots.length) enter(spots[spots.length - 1]);
  };
}

function enter({ style, mood, digit }: Spot) {
  figure!.act(style, mood, digit);
  entered = performance.now();
  slow = 0;
  if (frame) return;
  last = entered;
  frame = requestAnimationFrame(loop);
}

let frame = 0;
let last = 0;
let entered = 0;
let slow = 0; // pictures that came late, lately

function loop(now: number) {
  const spot = spots[spots.length - 1];
  frame = spot ? requestAnimationFrame(loop) : 0;
  const wait = now - last;
  if (!spot || wait < gap - 3) return;
  last = now;
  keepUp(now, wait);
  if (broken) return;
  // A long wait is played as a short one, in small steps that the springs can take.
  for (let left = Math.min(wait, 100) / 1000; left > 1e-4; left -= 1 / 60) figure!.step(Math.min(left, 1 / 60));
  if (!draw(spot.canvas, spot.style) || spot.shown) return;
  spot.shown = true;
  spot.onReady();
}

/** If pictures keep coming late, it switches to simpler ones. If that isn't enough, the still pictures take over. */
function keepUp(now: number, wait: number) {
  if (now - entered < 1200 || wait > 500) return; // a window that is opening, or a page that was in the background
  slow = Math.max(0, slow + (wait > 40 ? 1 : -0.5));
  if (slow < 20) return;
  slow = 0;
  if (plain) return fail();
  plain = true;
}

function draw(canvas: HTMLCanvasElement, style: StyleId) {
  const wide = canvas.clientWidth, high = canvas.clientHeight;
  if (!gl || !figure || !wide || !high) return false;
  let scale = plain ? 1 : Math.min(2, devicePixelRatio || 1);
  if (style === 'arcade') scale = Math.min(74 + wide / 9, (wide * scale) / 2) / wide; // big pixels
  const w = Math.round(wide * scale), h = Math.round(high * scale), stage = gl.domElement;
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  if (stage.width < w || stage.height < h) gl.setSize(Math.max(stage.width, w), Math.max(stage.height, h), false);
  figure.key.castShadow = !plain;
  figure.camera.aspect = w / h;
  figure.camera.updateProjectionMatrix();
  figure.pose();
  gl.setViewport(0, 0, w, h);
  gl.setScissor(0, 0, w, h);
  gl.render(figure.scene, figure.camera);
  const pen = canvas.getContext('2d')!;
  pen.clearRect(0, 0, w, h);
  pen.drawImage(stage, 0, stage.height - h, w, h, 0, 0, w, h);
  return true;
}
