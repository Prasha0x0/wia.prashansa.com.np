import assert from 'node:assert/strict';
import test from 'node:test';
import { ball, height } from '../src/scene/bounce.ts';
import { DURATION, landing, openingAt, openingPose } from '../src/scene/opening.ts';
import { DISTANCE, GAP, PICTURE, lens, moveTime, pose, tableDepth, travel } from '../src/scene/stack.ts';

const finite = (value) => {
  for (const [name, v] of Object.entries(value)) {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), name);
  }
};

test('the ball starts at the top, touches the ground three times and comes to rest', () => {
  assert.equal(height(0), 1);
  for (const hit of [0.22, 0.58, 0.84, 1]) assert.ok(height(hit) < 1e-9, `contact at ${hit}`);
  const tops = [0.4, 0.71, 0.92].map(height);
  assert.ok(tops[0] > tops[1] && tops[1] > tops[2] && tops[2] > 0);
  for (let last = 1; last < 20; last++) for (let i = 0; i <= last; i++) {
    const b = ball(i, last);
    finite(b);
    assert.ok(b.x >= 0 && b.x <= 1 && b.y >= 0 && b.y <= 1);
    // The ball keeps its size when it is long or flat.
    assert.ok(Math.abs(b.along * b.across - 1) < 0.05, `area of drawing ${i} of ${last}`);
  }
  assert.deepEqual(ball(14, 14), { x: 1, y: 0, along: 1, across: 1, angle: 0 });
});

test('the present cel is painted and flat, the next one is blue, the one before is red and aside', () => {
  const now = pose(0);
  assert.equal(Math.abs(now.x) + Math.abs(now.y) + Math.abs(now.z) + Math.abs(now.turnY) + Math.abs(now.bend), 0);
  assert.equal(now.paint, 1);
  assert.equal(now.line, 0);
  const next = pose(1), before = pose(-1);
  assert.equal(next.tint, 1);
  assert.equal(next.paint, 0);
  assert.equal(next.line, 1);
  assert.ok(next.z < -0.7 * GAP && next.z > -GAP);
  assert.equal(before.tint, -1);
  assert.equal(before.paint, 0);
  assert.ok(before.x < -1 && before.z > 0 && before.alpha > 0.5);
  assert.ok(Math.abs(before.bend) < 1e-6 + 0.35);
  assert.equal(pose(-2.2).alpha, 0);
});

test('a cel never jumps when the reader moves', () => {
  for (let d = -2.5; d < 9; d += 0.01) {
    const a = pose(d), b = pose(d + 0.01);
    for (const key of ['x', 'y', 'z', 'turnY', 'turnZ', 'bend', 'paint', 'line', 'alpha']) {
      assert.ok(Math.abs(a[key] - b[key]) < 0.12, `${key} at ${d.toFixed(2)}`);
    }
  }
});

test('the glass comes nearer with each slide', () => {
  assert.ok(tableDepth(0, 14) < tableDepth(7, 14));
  assert.ok(tableDepth(14, 14) < 0 && tableDepth(14, 14) > -GAP);
});

test('the lens puts the front cel exactly into the frame of the page', () => {
  const rect = { left: 610, top: 160, width: 640, height: 400 }, view = { width: 1440, height: 900 };
  for (const eye of [{ x: 0, y: 0 }, { x: 2.4, y: 1.5 }]) {
    const f = lens(rect, view, eye);
    // A point on the front plane, seen from the eye.
    const px = (x) => ((x - eye.x - f.left) / (f.right - f.left)) * view.width;
    const py = (y) => ((f.top - (y - eye.y)) / (f.top - f.bottom)) * view.height;
    assert.ok(Math.abs(px(-PICTURE.width / 2) - rect.left) < 1e-6);
    assert.ok(Math.abs(px(PICTURE.width / 2) - rect.left - rect.width) < 1e-6);
    assert.ok(Math.abs(py(PICTURE.height / 2) - rect.top) < 1e-6);
    assert.ok(Math.abs(py(-PICTURE.height / 2) - rect.top - rect.height) < 1e-6);
  }
  assert.ok(DISTANCE > 0);
});

test('one step has time for the blue drawing, and a long way is quick', () => {
  assert.equal(moveTime(0), 0);
  assert.equal(moveTime(-1), moveTime(1));
  assert.ok(moveTime(1) <= 2200 && moveTime(13) > moveTime(2) && moveTime(100) <= 2300);
  assert.equal(travel(0), 0);
  assert.equal(travel(1), 1);
  let blue = 0;
  for (let t = 0; t < 1; t += 0.001) {
    assert.ok(travel(t + 0.001) >= travel(t) && travel(t + 0.001) - travel(t) < 0.01);
    // The new cel lies on the pegs, and there is no paint on it yet.
    const cel = pose(1 - travel(t));
    if (Math.abs(cel.z) < 0.01 && cel.paint < 0.02) blue += moveTime(1) * 0.001;
  }
  assert.ok(blue > 450, `only ${Math.round(blue)} ms`);
});

test('the opening is 10 to 15 seconds and ends in the picture of the first slide', () => {
  assert.ok(DURATION >= 10 && DURATION <= 15);
  for (const last of [1, 2, 8, 14, 20]) {
    const end = openingAt(DURATION, last);
    assert.deepEqual(end.pegs, [0, 0, 0]);
    assert.equal(end.lamp, 1);
    assert.equal(end.warm, 1);
    assert.equal(end.p, 0);
    assert.equal(end.flip, -1);
    assert.equal(end.picture, 1);
    assert.equal(end.landed, last + 1);
    for (let i = 0; i <= last; i++) {
      const a = openingPose(i, DURATION, last), b = pose(i);
      assert.equal(a.ball, 0);
      for (const key of ['x', 'y', 'z', 'turnY', 'turnZ', 'paint', 'line', 'alpha']) {
        assert.ok(Math.abs(a[key] - b[key]) < 1e-9, `${key} of cel ${i} of ${last}`);
      }
    }
  }
});

test('the opening starts in the dark, and the cels land from the last to the first', () => {
  const start = openingAt(0, 14);
  assert.equal(start.lamp, 0);
  assert.equal(start.landed, 0);
  assert.ok(start.pegs.every((h) => h > 2));
  for (let i = 0; i < 14; i++) assert.ok(landing(i, 14) > landing(i + 1, 14));
  let p = Infinity;
  for (let t = 0; t <= DURATION; t += 0.02) {
    const f = openingAt(t, 14);
    assert.ok(f.p <= p + 1e-9, `the stack goes back at ${t}`);
    p = f.p;
    for (let i = 0; i <= 14; i++) finite(openingPose(i, t, 14, f));
  }
});

test('the lamp never flashes more than three times in one second', () => {
  const values = [];
  for (let t = 0; t < 5; t += 0.01) values.push(openingAt(t, 14).lamp);
  let rises = 0, up = false;
  for (let i = 1; i < values.length; i++) {
    const way = values[i] - values[i - 1];
    if (way > 1e-6 && !up) { rises++; up = true; }
    if (way < -1e-6) up = false;
  }
  assert.ok(rises <= 3, `${rises} rises`);
});

test('the flip shows every drawing', () => {
  const seen = new Set();
  for (let t = 9; t < 12.2; t += 0.01) seen.add(openingAt(t, 14).flip);
  for (let i = 0; i <= 14; i++) assert.ok(seen.has(i), `drawing ${i}`);
});
