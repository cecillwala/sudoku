import * as T from 'three';
import type { StyleId } from '@/lib/levels';
import { once } from './shapes';

export type Look = {
  face: string; // front of the tile
  limb: string; // its back half
  gold: string; // the brightest confetti
  ink: string; iris: string;
  corner: number; bevel: number; puff?: number;
  rough?: number; coat?: number; env?: number;
  tex?: keyof typeof PAINT; bump?: number;
  blocky?: boolean; // built from cubes and drawn in big pixels
  toon?: boolean; line?: number; // flat paint with an outline this thick
  glow?: string; glow2?: string; // neon tubes
};

/** What the mascot is made of in each art style. */
export const LOOKS: Record<StyleId, Look> = {
  bricks: { face: '#f4f8fc', limb: '#ff7a2f', gold: '#ffd23f', ink: '#10273d', iris: '#1f7ad1', rough: 0.32, coat: 0.8, corner: 0.34, bevel: 0.15 },
  wood: { face: '#eccf9c', limb: '#b4522a', gold: '#f5b93a', ink: '#33210f', iris: '#2c6a4c', rough: 0.62, coat: 0.15, corner: 0.2, bevel: 0.09, tex: 'wood', bump: 1.4 },
  candy: { face: '#ffe3ef', limb: '#7d3fe0', gold: '#ffd640', ink: '#5c1440', iris: '#b8246f', rough: 0.12, coat: 1, corner: 0.72, bevel: 0.27, puff: 0.12, tex: 'swirl' },
  paper: { face: '#fffaf0', limb: '#35808c', gold: '#ffcf4a', ink: '#33302a', iris: '#2b5f9e', rough: 1, coat: 0, corner: 0.1, bevel: 0.03, puff: 0.01, tex: 'paper', bump: 2, env: 0.8 },
  arcade: { face: '#e6f3a4', limb: '#a8246c', gold: '#f7bd1a', ink: '#143c14', iris: '#2540c4', rough: 1, coat: 0, corner: 0.02, bevel: 0.02, puff: 0, blocky: true },
  ice: { face: '#cfeefc', limb: '#2583bd', gold: '#ffe08a', ink: '#0f3a55', iris: '#155e9c', rough: 0.05, coat: 1, corner: 0.26, bevel: 0.16, tex: 'ice', env: 1.25 },
  stone: { face: '#e6d8bb', limb: '#2f7d62', gold: '#f0b93a', ink: '#3a2a1c', iris: '#8a4a1c', rough: 0.92, coat: 0, corner: 0.16, bevel: 0.08, tex: 'stone', bump: 1.2 },
  neon: { face: '#1c1e44', limb: '#1c1e44', gold: '#3d3408', ink: '#eef0ff', iris: '#35c9e6', rough: 0.35, coat: 0.6, corner: 0.42, bevel: 0.15, glow: '#35e6ff', glow2: '#ff4fb0', env: 0.35 },
  graffiti: { face: '#fbfaf5', limb: '#6a2bd0', gold: '#d9f03a', ink: '#15161c', iris: '#ff5a1f', toon: true, corner: 0.26, bevel: 0.1, tex: 'spray', line: 0.042 },
};

/** Draws on a new canvas and makes it a texture. */
export function drawn(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** Random numbers that come out the same every time. */
const seeded = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const { sin, cos, PI } = Math;
const W = 512;
function dot(g: CanvasRenderingContext2D, colour: string, x: number, y: number, rx: number, ry = rx, turn = 0) {
  g.fillStyle = colour;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, 2 * PI);
  g.fill();
}

/** The surface of each material, painted over white so that the face colour shows through. */
const PAINT = {
  wood(g: CanvasRenderingContext2D) {
    const r = seeded(7);
    for (let i = 0; i < 46; i++) {
      const y = (i / 46) * W + r() * 8, dark = r();
      g.strokeStyle = `rgba(105,55,18,${0.12 + dark * 0.3})`;
      g.lineWidth = 1 + dark * 4;
      g.beginPath();
      for (let x = -10; x <= W + 10; x += 16) {
        g.lineTo(x, y + 9 * sin((x / W) * 2 * PI + 1) * sin(i * 0.4) + 3 * sin((x / W) * 6 * PI + i));
      }
      g.stroke();
    }
    g.strokeStyle = 'rgba(95,45,12,.35)';
    g.lineWidth = 2.5;
    for (let k = 1; k < 6; k++) {
      g.beginPath();
      g.ellipse(W * 0.74, W * 0.2, k * 11, k * 6, 0.1, 0, 7);
      g.stroke();
    }
  },
  stone(g: CanvasRenderingContext2D) {
    const r = seeded(11);
    for (let i = 0; i < 1500; i++) {
      const colour = r() < 0.55 ? `rgba(70,45,25,${0.1 + r() * 0.28})` : `rgba(255,255,255,${0.5 + r() * 0.5})`;
      dot(g, colour, r() * W, r() * W, 1 + r() * 4.5, 1 + r() * 3, r() * 3);
    }
    g.strokeStyle = 'rgba(60,35,18,.4)';
    g.lineWidth = 2.5;
    for (const [startX, startY] of [[0.86, 0.98], [0.1, 0.3]]) {
      let x = startX * W, y = startY * W;
      g.beginPath();
      g.moveTo(x, y);
      for (let i = 0; i < 5; i++) g.lineTo((x += (r() - 0.5) * 46), (y -= 12 + r() * 14));
      g.stroke();
    }
  },
  paper(g: CanvasRenderingContext2D) {
    const r = seeded(5);
    g.lineWidth = 1.2;
    for (let i = 0; i < 2600; i++) {
      g.strokeStyle = `rgba(90,70,40,${0.04 + r() * 0.13})`;
      const x = r() * W, y = r() * W, angle = r() * 7;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + cos(angle) * 9, y + sin(angle) * 9);
      g.stroke();
    }
  },
  ice(g: CanvasRenderingContext2D) {
    g.fillStyle = '#eef9ff';
    g.fillRect(0, 0, W, W);
    g.translate(W / 2, W / 2);
    g.rotate(-0.6);
    for (const [colour, x, width] of [['#fff', -0.42, 0.2], ['#fff', -0.17, 0.05], ['rgba(70,160,215,.28)', 0.12, 0.3]] as const) {
      g.fillStyle = colour;
      g.fillRect(x * W, -W, width * W, 2 * W);
    }
  },
  swirl(g: CanvasRenderingContext2D) {
    g.strokeStyle = 'rgba(255,120,175,.34)';
    g.lineWidth = W * 0.07;
    for (let i = -6; i < 12; i++) {
      g.beginPath();
      g.moveTo((i * W) / 4, -9);
      g.lineTo((i * W) / 4 + W / 2, W + 9);
      g.stroke();
    }
  },
  spray(g: CanvasRenderingContext2D) {
    const r = seeded(23);
    for (const [colour, x, y, size] of [['#ff5fb4', 0.9, 0.12, 0.17], ['#5fe3c8', 0.06, 0.92, 0.2], ['#ffb02e', 0.95, 0.95, 0.12]] as const) {
      dot(g, colour, x * W, y * W, size * W);
      for (let i = 0; i < 46; i++) {
        const angle = r() * 7, far = size * W * (1 + r() * 0.75);
        dot(g, colour, x * W + cos(angle) * far, y * W + sin(angle) * far, 1.5 + r() * 6);
      }
    }
  },
};
const paint = (name: keyof typeof PAINT) =>
  once(`paint-${name}`, () =>
    drawn(W, W, (g) => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, W);
      PAINT[name](g);
    }),
  );

/** Three flat shades, as in a cartoon. */
const toonShades = () =>
  once('toon-shades', () => {
    const shades = new T.DataTexture(new Uint8Array([150, 215, 255, 255]), 4, 1, T.RedFormat);
    shades.needsUpdate = true;
    return shades;
  });
export const toon = (color: T.ColorRepresentation, map: T.Texture | null = null) => new T.MeshToonMaterial({ color, map, gradientMap: toonShades() });

export type Skin = T.MeshPhysicalMaterial | T.MeshToonMaterial;
export function skin(look: Look, color: T.ColorRepresentation, plain = false): Skin {
  const map = look.tex && !plain ? paint(look.tex) : null;
  if (look.toon) return toon(color, map);
  const material = new T.MeshPhysicalMaterial({
    color, map, roughness: look.rough, clearcoat: look.coat, clearcoatRoughness: 0.18, envMapIntensity: look.env ?? 1,
  });
  if (look.bump && map) {
    material.bumpMap = map;
    material.bumpScale = look.bump;
  }
  return material;
}

/** Neon light, which gathers at the edges as it does in a glass tube. */
export function rim(material: Skin, color: string, power = 2.1) {
  material.userData.glow = { value: new T.Color(color) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGlow = material.userData.glow;
    shader.fragmentShader = `uniform vec3 uGlow;\n${shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float facing = clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0., 1.);
       totalEmissiveRadiance += uGlow * (pow(1. - facing, ${power.toFixed(1)}) * 2.6 + .035);`,
    )}`;
  };
  material.customProgramCacheKey = () => `rim${power}`;
  return material;
}

/** A dark line round a shape: its back faces, pushed out by `width`. */
export const outline = (width: number) =>
  once(`outline${width}`, () => {
    const material = new T.MeshBasicMaterial({ color: '#15161c', side: T.BackSide });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
         mvPosition.xyz += normalize(normalMatrix * normal) * ${width};
         gl_Position = projectionMatrix * mvPosition;`,
      );
    };
    return material;
  });
