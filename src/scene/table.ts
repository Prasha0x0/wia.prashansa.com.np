// The light table in three.js. It draws the state that it gets and decides nothing about time or navigation.
import {
  type BufferGeometry, CanvasTexture, Color, ColorManagement, DataTexture, DoubleSide, ExtrudeGeometry, Group, LinearFilter,
  LinearMipmapLinearFilter, LinearSRGBColorSpace, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Shape, Texture, Vector2,
  Vector4, VideoTexture, WebGLRenderer,
} from 'three';
import { FIELD, ball, onField } from './bounce.ts';
import { type OpeningPose, openingAt, openingPose } from './opening.ts';
import { celFragment, celVertex, pegFragment, pegVertex, shadeFragment, tableFragment, tableVertex } from './shaders.ts';
import { CEL, DISTANCE, type Rect, lens, pose, tableDepth } from './stack.ts';

export interface CelInput { small: string; large: string; label: string }
export interface View {
  /** Place in the stack. */
  p: number;
  /** Seconds of the opening, or null after it. */
  opening: number | null;
  /** Position of the pointer, -1 to 1. It moves the eye a little, so the stack gets depth. */
  look: { x: number; y: number };
  /** 0 is the bright lamp, 1 is the low lamp of the evening. */
  night: number;
}
export interface Table {
  frame(rect: Rect, view: { width: number; height: number }, narrow: boolean): void;
  /** Draws one picture. Returns true while something still fades in. */
  draw(view: View, now: number): boolean;
  /** Loads the sharp pictures around a slide. */
  want(index: number): void;
  film(index: number, video: HTMLVideoElement | null): void;
  /** Puts a canvas on a cel, in place of its picture. Call it again when the canvas changed. */
  picture(index: number, canvas: HTMLCanvasElement): void;
  sharpness(ratio: number): void;
  /** True when all pictures of the stack are there. */
  loaded(): boolean;
  dispose(): void;
}

interface Cel {
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  shade: Mesh<PlaneGeometry, ShaderMaterial>;
  /** The drawing of the visitor. */
  own: CanvasTexture | null;
  input: CelInput;
  small: Texture | null;
  large: Texture | null;
  asked: boolean;
  /** When the first picture came. */
  since: number;
}

const HEIGHT = CEL.top - CEL.bottom;
const FADE = 420;
const u = (material: ShaderMaterial, name: string) => material.uniforms[name]!;

async function load(url: string): Promise<Texture> {
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  await image.decode();
  const texture = new Texture(image);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** The writing on the punched strip. Only the alpha is used. */
function label(text: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 106;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#000';
  pen.textBaseline = 'middle';
  pen.font = '500 34px Archivo, "Arial Narrow", sans-serif';
  // The number stands between the left and the round peg, so no hole cuts it.
  const words = text.split(/\s{2,}/);
  pen.fillText(words[0] ?? '', 268, 55);
  const title = words[1] ?? '', room = 200;
  const fits = (line: string) => pen.measureText(line).width <= room;
  if (fits(title)) pen.fillText(title, 556, 55);
  else {
    // A long name gets narrow letters. A very long one gets two lines, cut after a hyphen or a space where they are most alike.
    const cuts = [...title.matchAll(/[ -]/g)].map(({ index }) => [title.slice(0, index + 1).trimEnd(), title.slice(index + 1)] as const);
    const one = [24, 25, 26, 27, 28, 29, 30, 31].reverse().find((size) => { pen.font = `500 condensed ${size}px Archivo, "Arial Narrow", sans-serif`; return fits(title); });
    const longest = (pair: readonly string[]) => Math.max(...pair.map((line) => pen.measureText(line).width));
    const lines = !one && cuts.length ? cuts.reduce((best, pair) => (longest(pair) < longest(best) ? pair : best)) : [title];
    for (let size = 31; size >= 20; size--) {
      pen.font = `500 condensed ${size}px Archivo, "Arial Narrow", sans-serif`;
      if (longest(lines) <= room) break;
    }
    lines.forEach((line, i) => pen.fillText(line, 556, lines.length === 1 ? 55 : 38 + 34 * i, room));
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}

export function createTable(canvas: HTMLCanvasElement, inputs: CelInput[], options: { ratio: number; changed: () => void; lost: () => void }): Table {
  ColorManagement.enabled = false;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setPixelRatio(options.ratio);
  const room = new Color(0x0b0c0e);
  renderer.setClearColor(room, 1);
  const scene = new Scene();
  const camera = new PerspectiveCamera();
  camera.matrixAutoUpdate = true;
  const last = inputs.length - 1;
  let gone = false;

  const lamp = { value: 1 }, warm = { value: 1 }, dusk = { value: 0 };
  const tablePlane = new PlaneGeometry(12, 9);
  const tableMaterial = new ShaderMaterial({
    vertexShader: tableVertex, fragmentShader: tableFragment, uniforms: { uLamp: lamp, uWarm: warm, uNight: dusk, uRoom: { value: room } },
  });
  const table = new Mesh(tablePlane, tableMaterial);
  table.renderOrder = 0;
  scene.add(table);

  // Three pegs, one unit long along z. Their length grows with the height of the stack.
  const pegMaterial = new ShaderMaterial({ vertexShader: pegVertex, fragmentShader: pegFragment, uniforms: { uLamp: lamp, uWarm: warm } });
  const rod = (half: number, radius: number) => {
    // A slot with round ends. With half = 0 it is a circle.
    const shape = new Shape();
    shape.absarc(half, 0, radius, -Math.PI / 2, Math.PI / 2, false);
    shape.absarc(-half, 0, radius, Math.PI / 2, Math.PI * 1.5, false);
    const edge = 0.007;
    return new ExtrudeGeometry(shape, {
      depth: 1 - 2 * edge, curveSegments: 14, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 3,
    }).translate(0, 0, edge);
  };
  const round = rod(0, 0.032), flat = rod(0.045, 0.019);
  const pegs = new Group();
  const rods: Mesh<BufferGeometry, ShaderMaterial>[] = [[flat, -CEL.slotX], [round, 0], [flat, CEL.slotX]].map(([shape, x]) => {
    const mesh = new Mesh(shape as BufferGeometry, pegMaterial);
    mesh.position.set(x as number, CEL.pegY, 0);
    mesh.renderOrder = 1;
    pegs.add(mesh);
    return mesh;
  });
  scene.add(pegs);

  const empty = new DataTexture(new Uint8Array([214, 206, 188, 255]), 1, 1);
  empty.needsUpdate = true;
  const plane = new PlaneGeometry(CEL.width, HEIGHT, 8, 26).translate(0, (CEL.top + CEL.bottom) / 2, 0);
  const shadePlane = new PlaneGeometry(CEL.width + 1, HEIGHT + 1).translate(0, (CEL.top + CEL.bottom) / 2, 0);
  const cels: Cel[] = inputs.map((input, i) => {
    const b = ball(i, last), at = onField(b);
    const material = new ShaderMaterial({
      vertexShader: celVertex, fragmentShader: celFragment, transparent: true, premultipliedAlpha: true, depthWrite: false,
      side: DoubleSide,
      uniforms: {
        uBend: { value: 0 }, uSpan: { value: new Vector2(CEL.bottom + CEL.strip, HEIGHT - CEL.strip) },
        uPic: { value: empty }, uVideo: { value: empty }, uLabel: { value: label(input.label) },
        uReady: { value: 0 }, uFilm: { value: 0 }, uPaint: { value: 0 }, uLine: { value: 0 }, uAlpha: { value: 0 }, uLamp: lamp,
        uBall: { value: 0 }, uTint: { value: 1 }, uShift: { value: i * 0.17 }, uPlain: { value: i === 0 || i === last ? 1 : 0 },
        uBallAt: { value: new Vector4(at.x, at.y + FIELD.radius * b.across, FIELD.radius * b.along, FIELD.radius * b.across) },
        uBallTurn: { value: b.angle },
      },
    });
    const mesh = new Mesh(plane, material);
    // The first slide is always on top, also when it lies beside the table.
    mesh.renderOrder = 10 + (last - i);
    mesh.frustumCulled = false;
    scene.add(mesh);
    // A lifted cel throws a soft shadow on the ones below it.
    const shade = new Mesh(shadePlane, new ShaderMaterial({
      vertexShader: tableVertex, fragmentShader: shadeFragment, transparent: true, depthWrite: false,
      uniforms: { uSoft: { value: 0.1 }, uDark: { value: 0 } },
    }));
    shade.renderOrder = mesh.renderOrder - 0.5;
    shade.frustumCulled = false;
    shade.visible = false;
    scene.add(shade);
    return { mesh, shade, own: null, input, small: null, large: null, asked: false, since: 0 };
  });

  // The small pictures come one after another, from the front of the stack to the back.
  let done = 0;
  const queue = cels.slice();
  async function next(): Promise<void> {
    const cel = queue.shift();
    if (!cel || gone) return;
    try {
      cel.small = await load(cel.input.small);
      if (gone) { cel.small.dispose(); return; }
      if (!cel.large && !cel.own) u(cel.mesh.material, 'uPic').value = cel.small;
      cel.since ||= performance.now();
      options.changed();
    } catch { /* The frame of this cel stays empty. */ }
    done++;
    return next();
  }
  for (let i = 0; i < 4; i++) void next();

  async function sharpen(cel: Cel): Promise<void> {
    if (cel.asked || cel.input.large === cel.input.small) return;
    cel.asked = true;
    try {
      const texture = await load(cel.input.large);
      if (gone || !cel.asked) { texture.dispose(); return; }
      renderer.initTexture(texture);
      cel.large = texture;
      u(cel.mesh.material, 'uPic').value = texture;
      cel.since ||= performance.now();
      options.changed();
    } catch { cel.asked = false; }
  }
  function drop(cel: Cel): void {
    cel.asked = false;
    if (!cel.large) return;
    u(cel.mesh.material, 'uPic').value = cel.small ?? empty;
    cel.large.dispose();
    cel.large = null;
  }

  let film: { index: number; video: HTMLVideoElement; texture: VideoTexture; since: number } | null = null;
  function endFilm(): void {
    if (!film) return;
    const material = cels[film.index]!.mesh.material;
    u(material, 'uFilm').value = 0;
    u(material, 'uVideo').value = empty;
    film.texture.dispose();
    film = null;
  }

  let rect: Rect = { left: 0, top: 0, width: 1, height: 1 };
  let view = { width: 1, height: 1 };
  let eye = { x: 2.4, y: 1.5 }, aside = 1.74;
  const NEAR = 0.6, FAR = 60;

  const lost = (event: Event) => { event.preventDefault(); options.lost(); };
  canvas.addEventListener('webglcontextlost', lost);

  return {
    frame(nextRect, nextView, narrow) {
      rect = nextRect;
      if (nextView.width !== view.width || nextView.height !== view.height) renderer.setSize(nextView.width, nextView.height, false);
      view = nextView;
      // On a phone there is room above the cel, not beside it. So the stack runs straight up.
      eye = narrow ? { x: 0.5, y: 2.1 } : { x: 1.65, y: 1.25 };
      aside = narrow ? 1.9 : 1.74;
    },

    draw({ p, opening, look, night }, now) {
      dusk.value = night;
      const start = opening === null ? null : openingAt(opening, last);
      const place = start ? start.p : p;
      lamp.value = start ? start.lamp : 1;
      warm.value = start ? start.warm : 1;

      // From far away the table stands straight in front of the reader, with the dark room around it.
      const away = start ? start.away : 0;
      const at = { x: eye.x * (1 - away) + look.x * 0.42, y: eye.y * (1 - away) - look.y * 0.3 };
      const f = lens(rect, view, at), k = NEAR / DISTANCE;
      camera.position.set(at.x, at.y, DISTANCE);
      camera.updateMatrixWorld();
      camera.projectionMatrix.makePerspective(f.left * k, f.right * k, f.top * k, f.bottom * k, NEAR, FAR);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

      const top = tableDepth(place, last), glass = top - 5.4 * away;
      table.position.z = glass;
      rods.forEach((rod, i) => {
        // The tips look out of the front cel only a little.
        rod.position.z = glass + (start ? start.pegs[i as 0 | 1 | 2] : 0);
        rod.scale.z = 0.06 - top;
        // A peg that did not start to fall yet is still in somebody's hand.
        rod.visible = !start || start.pegs[i as 0 | 1 | 2] < 2.59;
      });

      let busy = false;
      cels.forEach((cel, i) => {
        const now3 = start && opening !== null ? openingPose(i, opening, last, start) : { ...pose(i - p, aside), ball: 0 } satisfies OpeningPose;
        const { mesh, shade } = cel, { material } = mesh;
        mesh.visible = now3.alpha > 0.004;
        shade.visible = mesh.visible && now3.z > 0.004;
        if (!mesh.visible) return;
        if (shade.visible) {
          const high = now3.z;
          shade.position.set(now3.x + 0.03 + high * 0.34, now3.y - 0.03 - high * 0.4, 0.002);
          shade.rotation.z = now3.turnZ;
          u(shade.material, 'uSoft').value = 0.05 + high * 0.55;
          u(shade.material, 'uDark').value = 0.5 * Math.min(1, high * 9) * now3.alpha * (0.05 + 0.95 * now3.paint) * (0.3 + 0.7 * lamp.value);
        }
        mesh.position.set(now3.x, now3.y, now3.z);
        mesh.rotation.set(0, now3.turnY, now3.turnZ);
        const ready = cel.since ? Math.min(1, (now - cel.since) / FADE) : 0;
        if (cel.since && ready < 1) busy = true;
        u(material, 'uReady').value = ready;
        u(material, 'uBend').value = now3.bend;
        u(material, 'uPaint').value = now3.paint;
        u(material, 'uLine').value = now3.line;
        u(material, 'uTint').value = now3.tint;
        u(material, 'uAlpha').value = now3.alpha;
        u(material, 'uBall').value = now3.ball;
      });
      if (film && film.video.readyState >= 2) {
        film.since ||= now;
        const mix = Math.min(1, (now - film.since) / FADE);
        if (mix < 1) busy = true;
        u(cels[film.index]!.mesh.material, 'uFilm').value = mix;
      }
      renderer.render(scene, camera);
      return busy;
    },

    want(index) {
      cels.forEach((cel, i) => {
        const far = Math.abs(i - index);
        if (far <= 1) void sharpen(cel);
        else if (far > 2) drop(cel);
      });
    },

    film(index, video) {
      if (film && film.video === video && film.index === index) return;
      endFilm();
      if (!video || !cels[index]) return;
      const texture = new VideoTexture(video);
      film = { index, video, texture, since: 0 };
      u(cels[index].mesh.material, 'uVideo').value = texture;
    },

    picture(index, source) {
      const cel = cels[index];
      if (!cel) return;
      if (!cel.own) {
        cel.own = new CanvasTexture(source);
        cel.own.minFilter = LinearMipmapLinearFilter;
        cel.own.anisotropy = 4;
        cel.since ||= performance.now();
      }
      cel.own.needsUpdate = true;
      u(cel.mesh.material, 'uPic').value = cel.own;
    },

    sharpness(ratio) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(view.width, view.height, false);
    },

    loaded: () => done >= cels.length,

    dispose() {
      gone = true;
      canvas.removeEventListener('webglcontextlost', lost);
      endFilm();
      for (const cel of cels) {
        cel.small?.dispose();
        cel.large?.dispose();
        cel.own?.dispose();
        cel.shade.material.dispose();
        (u(cel.mesh.material, 'uLabel').value as Texture).dispose();
        cel.mesh.material.dispose();
      }
      for (const thing of [plane, shadePlane, tablePlane, round, flat, tableMaterial, pegMaterial, empty]) thing.dispose();
      renderer.dispose();
    },
  };
}
