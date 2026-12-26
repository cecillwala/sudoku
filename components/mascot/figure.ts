import * as T from 'three';
import type { StyleId } from '@/lib/levels';
import { EYES, HOP, faceAt, hopPart, poseAt, springOf, type Eyes, type Mood, type Move, type Mouth, type Part, type Pose } from './acting';
import { LOOKS, drawn, outline, rim, skin, toon, type Look, type Skin } from './looks';
import { ball, bean, clamp, cube, eyeball, heartHalf, isKept, lidShape, once, pill, tileShape, tube } from './shapes';

const { sin, cos, PI, abs, max, min, floor, sqrt } = Math;
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);
const GROUND = -1.54;
const FRONT = 0.5; // how far the face is from the middle of the body

type Eye = Record<Eyes, T.Object3D> & { look: T.Object3D; lid: T.Mesh<T.BufferGeometry, Skin> };
type Bit = T.Mesh<T.BufferGeometry, T.Material> | T.Sprite;

/** The living tile. Its hands and feet are four smooth beans of its own body, floating beside it. */
export default class Figure {
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(23.5, 1, 1, 40);
  readonly key = new T.DirectionalLight('#fff', 2.1);
  private readonly back = new T.DirectionalLight('#cfe4ff', 1.5);
  private readonly fill = new T.AmbientLight('#fff');
  private readonly shade: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;

  private mood: Mood | Move = 'sleep';
  private t = 0; // seconds in this mood
  private clock = 0; // seconds in all, for blinking
  private springs: Partial<Record<Part, { at: number; speed: number }>> = {};
  private digit?: number;

  // Everything below is built again for each art style.
  private style?: StyleId;
  private look!: Look;
  private root = new T.Group();
  private bits = new T.Group(); // confetti, a broken heart or the letters of a snore
  private body!: T.Group;
  private face!: T.Group;
  private faceSkin!: Skin;
  private limbSkin!: Skin;
  private beanSkin!: Skin;
  private beanColour!: T.Color;
  private ring?: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private number!: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  private eyes: Eye[] = [];
  private brows: T.Object3D[] = [];
  private mouths!: Record<Mouth, T.Object3D>;
  private hands: T.Group[] = [];
  private feet: T.Group[] = [];
  private shownFace = '';

  constructor(environment: T.Texture) {
    this.scene.environment = environment;
    this.camera.position.set(0, 0.85, 12.6);
    this.camera.lookAt(0, 0.14, 0);
    this.key.position.set(-4.6, 6.5, 5);
    this.key.castShadow = true;
    const { shadow } = this.key;
    shadow.mapSize.set(1024, 1024);
    Object.assign(shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 18 });
    shadow.radius = 5;
    shadow.bias = -0.0006;
    shadow.normalBias = 0.03;
    this.back.position.set(4, 3, -5);
    this.shade = new T.Mesh(new T.PlaneGeometry(5, 5), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    this.shade.rotation.x = -PI / 2;
    this.shade.position.y = GROUND;
    this.scene.add(this.key, this.back, this.fill, this.shade, this.root, this.bits);
  }

  /** Changes what it wears, does and carries on its back. The mood starts from its beginning. */
  act(style: StyleId, mood: Mood | Move, digit?: number) {
    const redress = style !== this.style;
    if (redress) this.dress(style);
    if (redress || digit !== this.digit) this.write(digit);
    this.mood = mood;
    this.t = 0;
    this.springs = {}; // it begins in the first pose of the mood
    this.scatter();
  }

  step(dt: number) {
    this.t += dt;
    this.clock += dt;
    const pose = poseAt(this.mood, this.t);
    for (const part of Object.keys(pose) as Part[]) {
      const spring = (this.springs[part] ??= { at: pose[part], speed: 0 }), [stiff, damp] = springOf(part);
      for (let half = 0; half < 2; half++) {
        spring.speed += ((stiff * (pose[part] - spring.at) - damp * spring.speed) * dt) / 2;
        spring.at += (spring.speed * dt) / 2;
      }
    }
  }

  /* ---------- building ---------- */
  private flat(color: string) {
    return new T.MeshBasicMaterial({ color, toneMapped: false });
  }

  private mesh(shape: T.BufferGeometry, material: T.Material, into: T.Object3D) {
    const mesh = new T.Mesh(shape, material);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
    if (this.look.line) mesh.add(new T.Mesh(shape, outline(this.look.line)));
    return mesh;
  }

  private dress(style: StyleId) {
    clear(this.root);
    this.style = style;
    const look = (this.look = LOOKS[style]), { glow, glow2 } = look;
    this.scene.environmentIntensity = look.toon ? 0 : 0.5;
    this.key.intensity = look.toon ? 2.6 : glow ? 0.8 : 2.1;
    this.back.color.set(glow2 ?? '#cfe4ff');
    this.back.intensity = glow ? 3 : look.toon ? 0 : 1.5;
    this.fill.intensity = look.toon ? 1.3 : 0.12;
    this.shade.material.map = softSpot(glow ? '120,90,255' : '0,0,0', glow ? 0.75 : 0.62);
    this.shade.material.needsUpdate = true;

    this.faceSkin = skin(look, look.face);
    this.limbSkin = skin(look, look.limb, look.tex === 'spray' || look.tex === 'ice');
    // Hands and feet are the same stuff as the body, a touch deeper in colour.
    this.beanColour = new T.Color(look.face);
    if (!glow) this.beanColour.lerp(new T.Color(look.limb), 0.1).multiplyScalar(0.8);
    this.beanSkin = skin(look, this.beanColour);
    if (glow && glow2) {
      rim(this.faceSkin, glow);
      rim(this.limbSkin, glow2, 1.7);
      rim(this.beanSkin, glow, 1.7);
    }

    // The two halves meet flush at a seam. The back half curves in from it, so it can't be seen from the front.
    this.body = new T.Group();
    this.root.add(this.body);
    const puff = look.puff ?? 0.13;
    this.mesh(tileShape(1, 0.56, look.corner, look.bevel, puff, 0.018), this.faceSkin, this.body).position.z = 0.22;
    this.mesh(tileShape(0.988, 0.56, look.corner, 0.018, 0, 0.4), this.limbSkin, this.body).position.z = -0.34;
    this.ring = glow ? this.neonRing(0.91, FRONT, glow) : undefined;
    if (glow2) this.neonRing(0.6, -0.62, glow2);
    this.number = new T.Mesh(new T.PlaneGeometry(1.25, 1.25), new T.MeshBasicMaterial({ transparent: true, toneMapped: false }));
    this.number.rotation.y = PI;
    this.number.position.z = -0.627;
    this.body.add(this.number);

    this.addFace(puff);
    this.hands = [];
    this.feet = [];
    for (const side of [-1, 1]) {
      const hand = new T.Group(), inner = new T.Group(), foot = new T.Group(), lying = new T.Group();
      inner.scale.x = side;
      lying.rotation.set(PI / 2, 0, -PI / 2);
      hand.add(inner);
      foot.add(lying);
      this.root.add(hand, foot);
      this.addBean(inner);
      this.addBean(lying);
      this.hands.push(hand);
      this.feet.push(foot);
    }
  }

  private neonRing(size: number, z: number, color: string) {
    const corner = this.look.corner, points: number[][] = [];
    for (const [q, x, y] of [[0, 1, 1], [1, -1, 1], [2, -1, -1], [3, 1, -1]]) {
      for (let i = 0; i <= 6; i++) {
        const angle = ((q + i / 6) * PI) / 2;
        points.push([(x * (1 - corner) + cos(angle) * corner) * size, (y * (1 - corner) + sin(angle) * corner) * size, z]);
      }
    }
    const ring = new T.Mesh(tube(points, 0.022, true), this.flat(color));
    this.body.add(ring);
    return ring;
  }

  private addBean(into: T.Object3D) {
    if (!this.look.blocky) return void this.mesh(bean(), this.beanSkin, into);
    for (const [x, y] of [[-0.035, 0.2], [0.035, 0], [-0.035, -0.2]]) {
      const block = this.mesh(cube(), this.beanSkin, into);
      block.scale.set(0.18, 0.15, 0.18);
      block.position.set(x, y, 0);
    }
  }

  private addFace(puff: number) {
    const { look } = this, { blocky, glow, glow2 } = look;
    const rise = (x: number, y: number) => puff * (1 - max(abs(x), abs(y)) ** 2) ** 2; // how far the pillowed front stands out here
    const ink = glow ? this.flat(look.ink) : new T.MeshPhysicalMaterial({ color: look.ink, roughness: 0.35, clearcoat: 0.5 });
    this.face = new T.Group();
    this.face.position.z = FRONT;
    this.body.add(this.face);

    this.eyes = [];
    this.brows = [];
    for (const side of [-1, 1]) {
      const eye = new T.Group(), open = new T.Group();
      eye.position.set(side * 0.37, 0.2, 0.015 + rise(0.37, 0.2) * 0.9);
      open.scale.set(0.285, 0.335, 0.17);
      eye.add(open);
      this.face.add(eye);
      const line = (points: number[][]) => {
        const mesh = new T.Mesh(tube(points.map(([x, y]) => [x * -side, y, 0.055]), 0.042), ink);
        eye.add(mesh);
        return mesh;
      };
      this.eyes.push({
        open, ...(blocky ? this.blockEye(open) : this.roundEye(open)),
        happy: line([[-0.24, -0.08], [-0.13, 0.1], [0, 0.16], [0.13, 0.1], [0.24, -0.08]]),
        shut: line([[-0.24, 0.02], [-0.12, -0.08], [0, -0.11], [0.12, -0.08], [0.24, 0.02]]),
        hurt: line([[-0.2, 0.17], [0, 0.08], [0.17, 0], [0.17, 0], [0, -0.08], [-0.2, -0.17]]),
      });

      const brow = this.mesh(blocky ? cube() : pill(0.055, 0.24), glow2 ? this.flat(glow2) : this.limbSkin, this.face);
      if (blocky) brow.scale.set(0.05, 0.2, 0.05);
      brow.position.set(side * 0.37, 0.7, 0.06 + rise(0.37, 0.68));
      brow.castShadow = false;
      this.brows.push(brow);
    }

    const mouth = new T.Group();
    mouth.position.set(0, -0.3, 0.012 + rise(0, 0.36));
    this.face.add(mouth);
    const line = (points: number[][]) => {
      const mesh = new T.Mesh(tube(points, 0.036), ink);
      mouth.add(mesh);
      return mesh;
    };
    const hole = (width: number, height: number) => {
      const mesh = new T.Mesh(blocky ? cube() : ball(), ink);
      mesh.scale.set(width, height, 0.03);
      mesh.position.set(0, -0.08, 0.02);
      mouth.add(mesh);
      return mesh;
    };
    const grin = makeGrin(this.flat(glow2 ?? '#5a1626'), ink);
    mouth.add(grin);
    this.mouths = {
      grin,
      smile: line([[-0.18, 0], [-0.1, -0.08], [0, -0.11], [0.1, -0.08], [0.18, 0]]),
      side: line([[-0.2, 0.03], [-0.1, -0.06], [0.02, -0.08], [0.14, -0.03]]),
      oh: hole(0.09, 0.11),
      frown: line([[-0.16, -0.12], [-0.08, -0.05], [0, -0.03], [0.08, -0.05], [0.16, -0.12]]),
      wobble: line([[-0.24, -0.08], [-0.15, -0.02], [-0.07, -0.1], [0.02, -0.02], [0.1, -0.1], [0.18, -0.02], [0.25, -0.08]]),
      snore: hole(0.06, 0.05),
    };
    this.shownFace = '';
  }

  private blockEye(socket: T.Group) {
    const block = (color: string, into: T.Object3D, [w, h, d]: number[], [x, y, z] = [0, 0, 0]) => {
      const mesh = new T.Mesh(cube(), this.flat(color));
      mesh.scale.set(w, h, d);
      mesh.position.set(x, y, z);
      into.add(mesh);
    };
    const look = new T.Group();
    socket.add(look);
    block('#fff', socket, [0.95, 0.95, 0.4]);
    block('#0b1a0b', look, [0.48, 0.55, 0.2], [0, 0, 0.5]);
    block('#fff', look, [0.2, 0.2, 0.1], [-0.2, 0.3, 0.75]);
    const lid = new T.Mesh(cube(), this.faceSkin);
    lid.scale.set(1.05, 0.5, 0.8);
    socket.add(lid);
    return { look, lid };
  }

  private roundEye(socket: T.Group) {
    const { look: { iris, toon, glow, line, face } } = this;
    const map = once(`iris${iris}`, () => irisPicture(iris));
    const material = toon || glow
      ? new T.MeshBasicMaterial({ map, toneMapped: false })
      : new T.MeshPhysicalMaterial({ map, roughness: 0.08, clearcoat: 1, envMapIntensity: 0.55 });
    const look = new T.Mesh(eyeball(), material);
    socket.add(look);
    if (line) {
      const edge = new T.Mesh(eyeball(), this.flat('#15161c'));
      edge.scale.set(1.12, 1.1, 0.72);
      socket.add(edge);
    }
    const lidSkin = skin(this.look, face, true);
    lidSkin.side = T.DoubleSide;
    if (glow) rim(lidSkin, glow);
    const lid = new T.Mesh(lidShape(), lidSkin);
    socket.add(lid);
    for (const [x, y, r] of [[-0.34, 0.42, 0.2], [0.3, -0.36, 0.09]]) {
      const shine = new T.Mesh(ball(), this.flat('#fff'));
      shine.scale.set(r, r, 0.12);
      shine.position.set(x, y, 0.86);
      socket.add(shine);
    }
    return { look, lid };
  }

  /** Paints a number on its back, in the lettering of the page. */
  private write(digit?: number) {
    this.digit = digit;
    const { material } = this.number;
    material.map?.dispose();
    material.map = null;
    this.number.visible = !!digit;
    if (!digit) return;
    const { glow, blocky } = this.look, page = getComputedStyle(document.documentElement);
    material.map = drawn(256, 256, (g) => {
      g.fillStyle = glow ?? (blocky ? '#fff' : '#fffdf6');
      g.font = `700 ${215 * min(1.16, Number(page.getPropertyValue('--num-size')) || 1)}px ${page.getPropertyValue('--font') || 'sans-serif'}`;
      g.textAlign = 'center';
      const size = g.measureText(`${digit}`);
      g.fillText(`${digit}`, 128, 128 + (size.actualBoundingBoxAscent - size.actualBoundingBoxDescent) / 2);
    });
    material.needsUpdate = true;
  }

  /** The loose things around it in this mood. */
  private scatter() {
    clear(this.bits);
    const { look, mood } = this, { glow } = look;
    const add = (shape: T.BufferGeometry, color: string) => {
      const material = look.toon
        ? toon(color)
        : new T.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 0.6, ...(glow && { emissive: color, emissiveIntensity: 0.7 }) });
      this.mesh(shape, material, this.bits).castShadow = false;
    };
    if (mood === 'cheer') {
      const colours = [look.gold, look.limb, glow ?? look.face, look.glow2 ?? look.iris];
      for (let i = 0; i < 16; i++) add(tileShape(1, 0.7, look.corner, min(look.bevel, 0.2), 0), colours[i % 4]);
    }
    if (mood === 'hurt') for (const side of [-1, 1]) add(heartHalf(side), '#f0344c');
    if (mood === 'sleep') {
      const map = once(`z-${this.style}`, () => letterZ(glow ?? '#fff', glow ? '#0b0b16' : look.ink));
      for (let i = 0; i < 3; i++) this.bits.add(new T.Sprite(new T.SpriteMaterial({ map, transparent: true, toneMapped: false })));
    }
  }

  /* ---------- moving ---------- */
  /** Puts every part where the springs have it now. */
  pose() {
    const { t, mood, look, body } = this;
    const at = Object.fromEntries(Object.entries(this.springs).map(([part, spring]) => [part, spring.at])) as Pose;
    this.root.position.x = this.shade.position.x = at.x;
    this.root.rotation.y = at.turn;
    body.scale.set(1 + at.squash * 0.75, 1 - at.squash, 1 + at.squash * 0.75);
    body.position.y = at.y - at.squash;
    body.rotation.set(at.pitch, at.yaw + this.spin() * 2 * PI, at.roll, 'YXZ');

    const [eyes, mouth] = faceAt(mood, t);
    if (eyes + mouth !== this.shownFace) {
      this.shownFace = eyes + mouth;
      for (const eye of this.eyes) for (const kind of EYES) eye[kind].visible = kind === eyes;
      for (const kind in this.mouths) this.mouths[kind as Mouth].visible = kind === mouth;
    }
    const blink = min(1, abs((this.clock % 4.1) - 0.08) / 0.08), open = clamp(at.lid * blink * 0.87);
    for (const { look: ball, lid } of this.eyes) {
      if (look.blocky) {
        const shut = max(0.01, (1 - open) * 0.97);
        ball.position.set(at.look * 0.4, at.lift * 0.35, 0);
        lid.scale.y = shut;
        lid.position.set(0, 0.98 - shut, 0.3);
        lid.visible = open < 0.8;
      } else {
        ball.rotation.set(-at.lift * 0.5, at.look * 0.55, 0);
        lid.rotation.x = 1.5 - open * 2.35;
      }
    }
    this.brows.forEach((brow, i) => {
      brow.position.y = 0.7 + at.brow + (mood === 'think' && i ? 0.06 : 0);
      brow.rotation.z = PI / 2 + (i ? -1 : 1) * at.tilt;
    });
    this.face.position.x = at.look * 0.03;
    this.face.position.y = at.lift * 0.03;

    this.hands.forEach((hand, i) => {
      const side = i ? 1 : -1, n = i as 0 | 1, stretch = at[`hs${n}`];
      hand.position.set(side * at[`hx${n}`], at[`hy${n}`] + (mood === 'cheer' || mood === 'hop' ? at.y : 0.4 * max(0, at.y)), at[`hz${n}`]);
      hand.rotation.z = -side * at[`hc${n}`];
      hand.scale.set(1 / sqrt(stretch), stretch, 1);
    });
    this.feet.forEach((foot, i) => {
      const side = i ? 1 : -1, n = i as 0 | 1;
      foot.position.set(side * at.fx, GROUND + 0.225 + at.fy + at[`sy${n}`], at.fz + at[`sz${n}`]);
      foot.rotation.set(at.fa + at[`sa${n}`], side * at.fo, 0, 'YXZ');
    });

    this.redden(mood === 'hurt' && t < 0.28);
    const height = clamp((at.y + 0.62) / 2.2);
    this.shade.scale.set(1 - height * 0.42, (1 - height * 0.42) * 0.72, 1);
    this.shade.material.opacity = 1 - height * 0.75;
    (this.bits.children as Bit[]).forEach((bit, i) => this.poseBit(bit, i));
  }

  /** Whole turns so far: once in a hint, to show the number on its back, and on every third jump of a win. */
  private spin() {
    const { t, mood } = this;
    if (mood === 'cheer') return floor(t / HOP) % 3 === 1 ? ease(clamp(hopPart(t))) : 0;
    if (mood !== 'think' || !this.digit) return 0;
    const p = t % 5.2;
    return ease(clamp((p - 1.6) / 0.7)) * 0.5 + ease(clamp((p - 3.5) / 0.7)) * 0.5;
  }

  /** It turns red for a moment when it gets hurt. */
  private redden(red: boolean) {
    const { look } = this;
    this.faceSkin.color.set(red ? '#ff4a58' : look.face);
    if (red) this.beanSkin.color.set('#e23a4a');
    else this.beanSkin.color.copy(this.beanColour);
    for (const { lid } of this.eyes) lid.material.color.copy(this.faceSkin.color);
    if (!look.glow) return;
    this.faceSkin.userData.glow.value.set(red ? '#ff3d5e' : look.glow);
    this.ring?.material.color.copy(this.faceSkin.userData.glow.value);
  }

  private poseBit(bit: Bit, i: number) {
    const { t, mood } = this;
    if (mood === 'cheer') {
      const wait = t - 0.1 - i * 0.07, p = (max(0, wait) % (2 * HOP)) / (2 * HOP);
      const angle = i * 2.4, far = (1 + ((i * 7) % 5) * 0.28) * 1.9 * p ** 0.7;
      bit.visible = wait > 0;
      bit.position.set(cos(angle) * far, 0.3 + 3.6 * p - 4.6 * p * p + (i % 3) * 0.25 * p, -1.1 + sin(angle) * 0.5);
      bit.rotation.set(t * 3 + i, t * 2.4 + i * 2, i);
      bit.scale.setScalar(0.115 * clamp(p * 8) * clamp((1 - p) * 5));
    } else if (mood === 'hurt') {
      const side = i ? 1 : -1, fall = max(0, t - 0.5);
      bit.visible = fall < 1.1;
      bit.position.set(1.55 + side * fall * 0.75, 1.62 + fall * 0.7 - fall * fall * 2.6, 0.5);
      bit.rotation.set(0, -0.2, -side * fall * 1.7);
      bit.scale.setScalar(0.95 * clamp(t / 0.14) * clamp(1.9 - fall * 1.7));
    } else if (mood === 'sleep') {
      const p = ((t + i * 0.95) % 2.85) / 2.85;
      bit.position.set(1.05 + p * 0.75 + 0.1 * sin(p * 9), 0.55 + p * 1.55, 0.7);
      bit.scale.setScalar(0.34 + p * 0.5);
      bit.material.opacity = sin(p * PI);
    }
  }
}

/** Empties a group and frees what only it was using. */
function clear(group: T.Group) {
  group.traverse((part) => {
    if (part instanceof T.Mesh && !isKept(part.geometry)) part.geometry.dispose();
    if ((part instanceof T.Mesh || part instanceof T.Sprite) && part.material.side !== T.BackSide) part.material.dispose();
  });
  group.clear();
}

const softSpot = (rgb: string, strength: number) =>
  once(`spot${rgb}`, () =>
    drawn(128, 128, (g) => {
      const fade = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      fade.addColorStop(0, `rgba(${rgb},${strength})`);
      fade.addColorStop(0.45, `rgba(${rgb},${strength * 0.48})`);
      fade.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = fade;
      g.fillRect(0, 0, 128, 128);
    }),
  );

const irisPicture = (colour: string) =>
  drawn(1024, 512, (g) => {
    const disc = (r: number, fill: string | CanvasGradient) => {
      g.fillStyle = fill;
      g.beginPath();
      g.arc(256, 256, r, 0, 7);
      g.fill();
    };
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 1024, 512);
    const light = g.createRadialGradient(256, 310, 10, 256, 256, 113);
    light.addColorStop(0, '#ffffff88');
    light.addColorStop(1, '#ffffff00');
    disc(122, '#0d1420');
    disc(113, colour);
    disc(113, light);
    disc(68, '#0b0f18');
  });

const letterZ = (colour: string, edge: string) =>
  drawn(128, 128, (g) => {
    g.font = `700 110px ${getComputedStyle(document.documentElement).getPropertyValue('--font') || 'sans-serif'}`;
    g.textAlign = 'center';
    g.lineWidth = 12;
    g.lineJoin = 'round';
    g.strokeStyle = edge;
    g.strokeText('z', 64, 92);
    g.fillStyle = colour;
    g.fillText('z', 64, 92);
  });

/** The open mouth of a win: a dark inside, a tongue, a row of teeth and a line round it all. */
function makeGrin(inside: T.Material, ink: T.Material) {
  const grin = new T.Group();
  const add = (shape: T.Shape, material: T.Material, z: number) => {
    const mesh = new T.Mesh(new T.ShapeGeometry(shape, 24), material);
    mesh.position.z = z;
    grin.add(mesh);
  };
  const mouth = new T.Shape();
  mouth.moveTo(-0.27, 0.04);
  mouth.quadraticCurveTo(0, 0.1, 0.27, 0.04);
  mouth.bezierCurveTo(0.27, -0.3, 0.12, -0.36, 0, -0.36);
  mouth.bezierCurveTo(-0.12, -0.36, -0.27, -0.3, -0.27, 0.04);
  const tongue = new T.Shape();
  tongue.moveTo(-0.17, -0.24);
  tongue.quadraticCurveTo(0, -0.06, 0.17, -0.24);
  tongue.quadraticCurveTo(0.1, -0.335, 0, -0.335);
  tongue.quadraticCurveTo(-0.1, -0.335, -0.17, -0.24);
  const teeth = new T.Shape();
  teeth.moveTo(-0.2, 0.045);
  teeth.quadraticCurveTo(0, 0.085, 0.2, 0.045);
  teeth.quadraticCurveTo(0.18, -0.03, 0.14, -0.03);
  teeth.lineTo(-0.14, -0.03);
  teeth.quadraticCurveTo(-0.18, -0.03, -0.2, 0.045);
  add(mouth, inside, 0.03);
  add(tongue, new T.MeshBasicMaterial({ color: '#ff7d8c', toneMapped: false }), 0.036);
  add(teeth, new T.MeshBasicMaterial({ color: '#fff', toneMapped: false }), 0.037);
  const edge = new T.Mesh(tube([[-0.27, 0.04], [0, 0.075], [0.27, 0.04], [0.22, -0.2], [0, -0.36], [-0.22, -0.2]], 0.022, true), ink);
  edge.position.z = 0.03;
  grin.add(edge);
  return grin;
}
