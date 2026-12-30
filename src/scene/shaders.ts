// All colours are plain sRGB values. The scene switches the colour management of three.js off, so a picture on a cel
// has exactly the colours of its file.

const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
`;

export const celVertex = /* glsl */ `
uniform float uBend;
uniform vec2 uSpan;
varying vec2 vP;
varying float vShine;
void main() {
  vP = position.xy;
  // The strip stays flat on the pegs, or in the hand, and the free end curls.
  float t = clamp((position.y - uSpan.x) / uSpan.y, 0., 1.);
  vec3 q = position;
  q.z += uBend * t * t * .62;
  q.y -= uBend * uBend * t * t * .16;
  vec3 n = normalize(normalMatrix * vec3(0., -uBend * t * .9, 1.));
  vec4 eye = modelViewMatrix * vec4(q, 1.);
  vShine = 1. - abs(dot(n, normalize(-eye.xyz)));
  gl_Position = projectionMatrix * eye;
}`;

export const celFragment = /* glsl */ `
uniform sampler2D uPic, uVideo, uLabel;
uniform float uReady, uFilm, uPaint, uLine, uAlpha, uLamp, uBall, uTint, uShift, uPlain;
uniform vec4 uBallAt;
uniform float uBallTurn;
varying vec2 vP;
varying float vShine;
${NOISE}
vec4 over(vec4 under, vec3 c, float a) { return vec4(c * a, a) + under * (1. - a); }
vec3 look(vec2 uv) {
  vec3 c = texture2D(uPic, uv).rgb;
  return uFilm > 0. ? mix(c, texture2D(uVideo, uv).rgb, uFilm) : c;
}
// A slightly soft sample, so that the pencil follows the forms and not the noise of the file.
float grey(vec2 uv) { return dot(texture2D(uPic, uv, 1.2).rgb, vec3(.3, .59, .11)); }
void main() {
  // The sheet, and the holes for one round peg and two flat ones.
  float sheet = box(vP - vec2(0., -.09), vec2(.92, .69), .03);
  if (sheet > 0.) discard;
  vec2 h = vP - vec2(0., -.665);
  float hole = min(length(h) - .04, min(box(h - vec2(.56, 0.), vec2(.072, .026), .024), box(h + vec2(.56, 0.), vec2(.072, .026), .024)));
  if (hole < 0.) discard;

  vec3 blue = vec3(.15, .35, .74), red = vec3(.84, .27, .20), dark = vec3(.13, .15, .16);
  vec3 pencil = mix(red, blue, step(0., uTint));
  // The frame and the strip keep their colour, also deep in the stack where the lines are faint.
  float onion = smoothstep(0., .12, uLine);

  // Clear acetate: nearly nothing, a little cold, and it shines when it bends.
  // Fifteen of them lie on each other, so each one must take almost no light.
  vec4 c = vec4(vec3(1., .95, .84) * .008, .008);
  float band = smoothstep(.0, .22, fract(vP.x * .32 + vP.y * .24 + uShift)) * smoothstep(.5, .24, fract(vP.x * .32 + vP.y * .24 + uShift));
  // vShine is about .1 when a sheet lies flat. Only a sheet that bends or turns shines.
  c = over(c, vec3(1., .97, .90), (band * .012 + smoothstep(.12, .7, vShine) * (.18 + .5 * band)) * (.25 + .75 * uLamp));

  // The picture: first only pencil lines, then ink and paint. The paint runs in, dark areas first.
  vec2 uv = vec2(vP.x / 1.6 + .5, vP.y + .5);
  float inside = step(max(abs(vP.x) - .8, abs(vP.y) - .5), 0.);
  if (inside > 0. && uReady > 0.) {
    if (uLine > .001) {
      vec2 e = vec2(1. / 640., 1. / 400.) * 1.5;
      float a = grey(uv + vec2(-e.x, e.y)), b = grey(uv + vec2(0., e.y)), d = grey(uv + e);
      float f = grey(uv + vec2(-e.x, 0.)), g = grey(uv + vec2(e.x, 0.));
      float i = grey(uv - e), j = grey(uv - vec2(0., e.y)), k = grey(uv + vec2(e.x, -e.y));
      float edge = length(vec2(d + 2. * g + k - a - 2. * f - i, a + 2. * b + d - i - 2. * j - k));
      float grain = .62 + .38 * noise(vP * 210.);
      c = over(c, pencil, .02 * uLine * uReady);
      c = over(c, pencil, smoothstep(.10, .62, edge) * grain * uLine * uReady * .92);
    }
    if (uPaint > .001) {
      vec3 paint = look(uv) * mix(.16, 1., uLamp);
      // Broad strokes from the left to the right, with a wet edge that is a little darker.
      float wet = uv.x * .42 + noise(vec2(vP.x * 2.2, vP.y * 15.)) * .30 + noise(vP * 34.) * .06 + dot(paint, vec3(.07));
      float level = uPaint * 1.06 - .03;
      float run = smoothstep(wet - .012, wet + .012, level);
      paint *= 1. - .22 * smoothstep(.07, .0, abs(level - wet)) * step(uPaint, .999);
      c = over(c, paint, run * uReady * mix(1., .94, uPlain));
    }
  }
  float side = max(abs(vP.x) - .8, abs(vP.y) - .5), frame = abs(side);
  // The light behind the cel comes a little around the paint.
  if (inside > 0.) c = over(c, vec3(1., .84, .55), smoothstep(.05, .0, frame) * .26 * uPaint * uReady * uLamp);
  c = over(c, mix(dark, pencil, onion), smoothstep(.0055, .002, frame) * .85);

  // The ball of the opening: cream paint inside a pencil line.
  if (uBall > .001) {
    vec2 q = vP - uBallAt.xy;
    float s = sin(-uBallTurn), o = cos(-uBallTurn);
    q = vec2(o * q.x - s * q.y, s * q.x + o * q.y);
    float k = length(q / uBallAt.zw);
    float shade = smoothstep(.2, 1., k) * .3 + smoothstep(.55, .8, sin((q.x + q.y) * 260.)) * smoothstep(0., -.6, q.y / uBallAt.w) * .35;
    // The drawing that the hand shows is painted. The others are pencil.
    float inked = smoothstep(.9, 1., uBall);
    vec3 fill = mix(vec3(.97, .94, .86), vec3(.88, .29, .17), inked) * (1. - shade * mix(1., .55, inked)) * mix(.3, 1., uLamp);
    c = over(c, fill, smoothstep(1., .96, k) * uBall * mix(.55, 1., inked));
    c = over(c, mix(vec3(.15, .35, .74), dark, inked), smoothstep(.12, .05, abs(k - 1.)) * min(1., uBall * 1.5));
    float ground = smoothstep(.006, .002, abs(vP.y + .33 + noise(vP * 9.) * .003)) * step(abs(vP.x), .68);
    c = over(c, vec3(.36, .37, .38), ground * uBall * .4);
  }

  // The punched paper strip, taped to the cel, with the number of the scene in pencil.
  vec2 r = vP - vec2(0., -.665);
  float strip = box(r, vec2(.92, .095), .004);
  if (strip < 0.) {
    // Paper with a lamp behind it: warm, brighter towards the middle of the glass, with its fibres visible.
    float through = .80 + .26 * exp(-pow((r.x - .25) / .75, 2.));
    vec3 paper = vec3(.97, .845, .64) * through * (.94 + .06 * noise(vP * 300.) + .05 * noise(vP * vec2(30., 150.))) * mix(.10, 1., uLamp);
    paper = mix(paper, pencil * mix(.2, 1., uLamp), onion * .46);
    float label = texture2D(uLabel, vec2(r.x / 1.84 + .5, r.y / .19 + .5)).a;
    // Only the front cel is named. The strip of the next one is half hidden, and half a name looks like a fault.
    paper = mix(paper, dark, label * .86 * (1. - onion));
    paper *= mix(.55, 1., smoothstep(0., .012, hole));
    // Deeper in the stack the lamp shines through the strips.
    c = over(c, paper, mix(.97, .62, onion));
  }
  // The acetate leads the light to its cut edge, and there it comes out.
  c = over(c, vec3(1., .88, .62), smoothstep(-.045, .0, sheet) * .13 * uLamp);
  c = over(c, mix(vec3(1., .97, .88), pencil, onion * .62), smoothstep(-.0085, -.003, sheet) * (.12 + .82 * uLamp));
  gl_FragColor = c * uAlpha;
}`;

export const tableVertex = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const shadeFragment = /* glsl */ `
uniform float uSoft, uDark;
varying vec2 vP;
${NOISE}
void main() {
  float d = box(vP - vec2(0., -.09), vec2(.92, .69), .03);
  float a = 1. - smoothstep(-uSoft, uSoft, d);
  gl_FragColor = vec4(.10, .08, .07, a * a * uDark);
}`;

export const tableFragment = /* glsl */ `
uniform float uLamp, uWarm, uNight;
uniform vec3 uRoom;
varying vec2 vP;
${NOISE}
void main() {
  vec2 p = vP - vec2(.05, -.04);
  float d = box(p, vec2(1.95, 1.38), .09);
  vec3 lamp = mix(vec3(1., .52, .20), vec3(1., .80, .50), uWarm) * mix(vec3(1.), vec3(.78, .60, .42), uNight);
  // The desk: black linoleum with a little grain. Only the lamp shows it.
  float grain = noise(vP * vec2(5., 170.)) * .5 + noise(vP * 260.) * .5;
  vec3 desk = vec3(.034, .037, .042) * (.7 + .6 * grain);
  // Before the lamp is on, the evening light of a window lies across the table.
  vec2 w = vec2(vP.x - .34 * vP.y - .22, vP.y + .16 * vP.x + .02);
  float pane = smoothstep(.055, .0, box(w, vec2(1.02, .92), .02)) * smoothstep(.012, .06, abs(w.x)) * smoothstep(.012, .06, abs(w.y - .16));
  vec3 evening = vec3(.30, .42, .60) * (pane * .62 + .10) * max(1. - .94 * uLamp, .62 * uNight) * (.9 + .1 * grain);
  desk += evening * .22;
  // The light falls over the edge and dies quickly.
  float far1 = max(d - .07, 0.);
  desk += lamp * uLamp * (.62 * exp(-far1 * 7.5) + .20 * exp(-far1 * 2.4) + .035 * exp(-far1 * .8)) * (.62 + .55 * grain);
  vec3 c = desk;
  if (d < .07) {
    // The metal frame. Its inner edge burns, its back is dark.
    float bevel = smoothstep(.0, .07, d);
    c = mix(vec3(.10, .10, .105), vec3(.055, .058, .062), bevel) + lamp * uLamp * (1.05 * pow(1. - bevel, 3.) + .13 * smoothstep(.72, 1., bevel)) + evening * .12;
  }
  if (d < 0.) {
    // Opal glass over a lamp: nearly white in the middle, amber towards the frame.
    vec2 hot = (p - vec2(.22, .16)) / vec2(1.55, 1.08);
    float core = exp(-dot(hot, hot) * 1.25);
    float edge = smoothstep(0., .8, -d);
    // A weak lamp is a small bright pool, not a grey sheet: less power makes the pool smaller.
    float k = clamp(core * .70 + edge * .52, 0., 1.) * mix(.30, 1., uLamp) * mix(1., .78, uNight);
    k = mix(k, core * .92 * (.45 + .55 * uLamp), 1. - uWarm);
    vec3 glow = mix(vec3(.10, .035, .008), vec3(.86, .43, .13), smoothstep(.0, .24, k));
    glow = mix(glow, vec3(1., .74, .37), smoothstep(.18, .46, k));
    glow = mix(glow, vec3(1., .90, .66), smoothstep(.42, .72, k));
    glow = mix(glow, vec3(1., .98, .90), smoothstep(.68, .96, k));
    glow *= mix(vec3(1., .86, .68), vec3(1.), uWarm);
    c = mix(vec3(.035, .038, .045) + evening * .5, glow, smoothstep(.0, .35, uLamp)) + evening * .08 * uNight;
    // The metal bar that holds the pegs.
    float bar = box(vP - vec2(0., -.665), vec2(.86, .068), .02);
    // It is dark against the light, with a bright upper edge.
    if (bar < 0.) c = (vec3(.15, .145, .14) + .05 * noise(vP * vec2(9., 300.))) * (.4 + .6 * uLamp) + lamp * uLamp * .75 * smoothstep(-.016, .0, bar) + evening * .3;
    else c *= mix(.72, 1., smoothstep(0., .05, bar));
  }
  float far = smoothstep(4.6, 2.2, length(p * vec2(.86, 1.1)));
  gl_FragColor = vec4(mix(uRoom, c, far), 1.);
}`;

export const pegVertex = /* glsl */ `
varying vec3 vN;
varying vec3 vWorld;
void main() {
  // The rods are only scaled along z, so their side normals stay true.
  vN = normal;
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const pegFragment = /* glsl */ `
uniform float uLamp, uWarm;
varying vec3 vN;
varying vec3 vWorld;
void main() {
  vec3 lamp = mix(vec3(1., .52, .20), vec3(1., .84, .58), uWarm);
  vec3 n = normalize(vN);
  float top = smoothstep(.75, 1., n.z);
  // Steel in a dark room: a little cold light from the window, and the lamp from behind.
  float window = max(0., dot(n, normalize(vec3(-.6, .7, .4))));
  vec3 c = vec3(.055, .06, .07) + vec3(.13, .15, .18) * pow(window, 2.) + vec3(.10, .11, .12) * top;
  // The sides burn near the glass. The side that looks at the middle of the lamp has a bright edge up to the tip.
  float near = smoothstep(.1, -1.7, vWorld.z);
  c += lamp * uLamp * (.80 * near * near + .62 * pow(max(0., dot(n, normalize(vec3(.75, .62, .1)))), 3.) + .16 * top);
  gl_FragColor = vec4(c, 1.);
}`;
