import assert from 'node:assert/strict';
import test from 'node:test';
import { WheelGate, axis, command, follow, release, wheelPixels } from '../src/scripts/input.ts';

test('one turn of a mouse wheel is one slide', () => {
  const gate = new WheelGate();
  assert.equal(gate.push(100, 0), 1);
  assert.equal(gate.push(100, 60), 0);
  assert.equal(gate.push(100, 900), 1);
  assert.equal(gate.push(-100, 1800), -1);
});

test('the inertia of a trackpad gives one slide, not ten', () => {
  const gate = new WheelGate();
  let moves = 0, now = 0;
  for (let delta = 60; delta > 0.5; delta *= 0.95) { moves += Math.abs(gate.push(delta, now)); now += 16; }
  assert.equal(moves, 1);
  assert.equal(gate.push(80, now + 700), 1);
});

test('a very small move of the wheel does nothing', () => {
  const gate = new WheelGate();
  assert.equal(gate.push(12, 0), 0);
  assert.equal(gate.push(12, 400), 0);
});

test('after the text scrolled, the same gesture does not turn the page', () => {
  const gate = new WheelGate();
  gate.hold(0);
  for (let now = 16; now < 1500; now += 16) assert.equal(gate.push(40, now), 0);
  assert.equal(gate.push(100, 2300), 1);
});

test('wheel units', () => {
  assert.equal(wheelPixels(3, 0, 900), 3);
  assert.equal(wheelPixels(3, 1, 900), 54);
  assert.equal(wheelPixels(1, 2, 900), 900);
});

test('a finger: direction, resistance at the ends, and the slide after it', () => {
  assert.equal(axis(3, 3), 'none');
  assert.equal(axis(-40, 8), 'x');
  assert.equal(axis(20, 40), 'y');
  assert.ok(follow(-195, 390, 3, 14) > 0.4);
  assert.ok(Math.abs(follow(195, 390, 0, 14)) <= 0.08);
  assert.ok(Math.abs(follow(-195, 390, 14, 14)) <= 0.08);
  assert.equal(release(-120, 0, 390, 3, 14), 4);
  assert.equal(release(120, 0, 390, 3, 14), 2);
  assert.equal(release(-30, -0.9, 390, 3, 14), 4);
  assert.equal(release(-30, -0.1, 390, 3, 14), 3);
  assert.equal(release(-300, 0, 390, 14, 14), 14);
});

test('keys', () => {
  const key = (name, shift = false, other = false) => ({ key: name, shift, other });
  assert.equal(command(key('ArrowRight'), true), 'next');
  assert.equal(command(key(' '), true), 'next');
  assert.equal(command(key(' ', true), true), 'back');
  assert.equal(command(key('o'), true), 'sheet');
  assert.equal(command(key('F'), true), 'full');
  assert.equal(command(key('p'), true), 'present');
  assert.equal(command(key('s'), true), 'thanks');
  assert.equal(command(key('o'), false), null, 'letter keys are off');
  assert.equal(command(key('ArrowLeft'), false), 'back');
  assert.equal(command(key('p', false, true), true), null, 'Ctrl+P prints');
});
