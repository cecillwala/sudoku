import * as T from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const { sin, cos, PI, abs, max, min, hypot } = Math;
export const clamp = (x: number, low = 0, high = 1) => max(low, min(high, x));

const made = new Map<string, unknown>();
/** Makes something the first time it is asked for, and keeps it for every art style after that. */
export function once<V>(key: string, make: () => V): V {
  if (!made.has(key)) made.set(key, make());
  return made.get(key) as V;
}
/** Shapes that are kept. Any other shape is thrown away when the art style changes. */
const kept = new WeakSet<T.BufferGeometry>();
export const isKept = (shape: T.BufferGeometry) => kept.has(shape);
function shape(key: string, make: () => T.BufferGeometry) {
  return once(key, () => {
    const g = make();
    kept.add(g);
    return g;
  });
}

function smooth(g: T.BufferGeometry) {
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const merged = mergeVertices(g, 1e-4);
  merged.computeVertexNormals();
  return merged;
}
function addUv(g: T.BufferGeometry) {
  const p = g.attributes.position, uv: number[] = [];
  for (let i = 0; i < p.count; i++) uv.push(p.getX(i) * 0.5 + p.getZ(i) * 0.3 + 0.5, p.getY(i) * 0.5 + p.getZ(i) * 0.3 + 0.5);
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return g;
}

/** A tile with round corners and soft edges. `puff` pillows its front, and `rear` rounds its back edge. */
export const tileShape = (half: number, depth: number, corner: number, bevel: number, puff: number, rear = bevel) =>
  shape(['tile', half, depth, corner, bevel, puff, rear].join(), () => {
    const box = new T.BoxGeometry(2, 2, 2, 48, 48, 20);
    box.deleteAttribute('normal');
    box.deleteAttribute('uv');
    const g = mergeVertices(box, 1e-5), p = g.attributes.position, uv: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = (p.getZ(i) * depth) / 2;
      // First pull the square outline in to round corners.
      const s = max(abs(x), abs(y)), k = half - corner;
      let outX = 0, outY = 0;
      if (s > 1e-6) {
        const ux = (x / s) * half, uy = (y / s) * half, cx = clamp(ux, -k, k), cy = clamp(uy, -k, k);
        const far = hypot(ux - cx, uy - cy) || 1;
        outX = cx + ((ux - cx) / far) * corner;
        outY = cy + ((uy - cy) / far) * corner;
      }
      // Then round the edge between the outline and the front or back.
      const front = depth / 2 - bevel, back = rear - depth / 2, edge = z > front ? bevel : z < back ? rear : 1e-3;
      const r = s * half, inR = min(r, half - edge), inZ = clamp(z, back, front), far = hypot(r - inR, z - inZ);
      const pull = far > 1e-9 ? edge / far : 1, f = (inR + (r - inR) * pull) / half;
      let endZ = inZ + (z - inZ) * pull;
      if (z > depth / 2 - 1e-6) endZ += puff * (1 - s * s) ** 2;
      p.setXYZ(i, outX * f, outY * f, endZ);
      uv.push((outX * f + endZ * 0.6) / 2 / half + 0.5, (outY * f + endZ * 0.6) / 2 / half + 0.5);
    }
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  });

export const ball = () => shape('ball', () => addUv(smooth(new T.SphereGeometry(1, 36, 26))));
export const cube = () => shape('cube', () => new T.BoxGeometry(2, 2, 2));
export const eyeball = () => shape('eyeball', () => new T.SphereGeometry(1, 40, 30));
export const lidShape = () => shape('lid', () => addUv(new T.SphereGeometry(1.07, 40, 16, 0, 2 * PI, 0, PI / 2)));
export const pill = (r: number, length: number) => shape(`pill${r},${length}`, () => addUv(smooth(new T.CapsuleGeometry(r, length, 10, 18))));

/** A jelly bean with its long axis up and its hollow side towards -x. Both hands and both feet are this shape. */
export const bean = () =>
  shape('bean', () => {
    const g = smooth(new T.SphereGeometry(1, 40, 44)), p = g.attributes.position, R = 0.39;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), f = (Math.sqrt(1 - min(1, abs(y)) ** 2.7) / (hypot(p.getX(i), p.getZ(i)) || 1)) * 0.208;
      const x = p.getX(i) * f;
      p.setXYZ(i, (R + x) * cos(y) - R + 0.1, (R + x) * sin(y) * 1.04, p.getZ(i) * f);
    }
    g.computeVertexNormals();
    return addUv(g);
  });

export function tube(points: number[][], r: number, closed = false) {
  const line = new T.CatmullRomCurve3(points.map(([x, y, z = 0]) => new T.Vector3(x, y, z)), closed);
  return new T.TubeGeometry(line, 40, r, 10, closed);
}

/** One half of a broken heart. `side` is -1 for the left half and 1 for the right. */
export const heartHalf = (side: number) =>
  shape(`heart${side}`, () => {
    const s = new T.Shape();
    s.moveTo(0, -0.42);
    s.bezierCurveTo(side * 0.62, 0.02, side * 0.5, 0.46, side * 0.24, 0.46);
    s.bezierCurveTo(side * 0.1, 0.46, 0, 0.36, 0, 0.26);
    for (const [x, y] of [[side * -0.09, 0.08], [side * 0.07, -0.06], [side * -0.03, -0.24]]) s.lineTo(x, y);
    s.closePath();
    return new T.ExtrudeGeometry(s, { depth: 0.1, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 5, curveSegments: 18 });
  });
