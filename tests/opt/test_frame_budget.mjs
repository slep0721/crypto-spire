import assert from 'node:assert/strict';
import { FrameBudget, foregroundRatio, stagePixelRatios } from '../../src/render/FrameBudget.js';
import { CanvasRenderer } from '../../src/render/CanvasRenderer.js';

const hd = { width: 1280, height: 720, dpr: 1 };
const phone = { width: 390, height: 844, dpr: 3 };
const budget = new FrameBudget();
assert.equal(budget.resize(hd, 'high'), 1);
assert.equal(budget.resize(phone, 'high'), 2);
assert.equal(foregroundRatio(phone), 3);
assert.equal(foregroundRatio({ ...phone, dpr:4 }), 3);
assert.equal(foregroundRatio({ width:3840, height:2160, dpr:2 }), 1);
assert.equal(foregroundRatio({ width:8192, height:320, dpr:1 }), .5);
const uneven = new FrameBudget();
uneven.resize(hd, 'high');
for (let i=0; i<60; i++) uneven.sample(i % 6 === 0 ? 30 : 10);
assert.ok(uneven.pixelRatio < 1, 'repeated stalls should reduce room cost even above 60 fps');
assert.equal(foregroundRatio(hd), 1);
for (const mode of ['high','eco','compat']) {
  const { floor, ceiling } = stagePixelRatios({ width:3840, height:2160, dpr:2 }, mode);
  assert.ok(ceiling * ceiling * 3840 * 2160 <= (mode === 'high' ? 3840001 : 1296001));
  assert.ok(ceiling >= floor && floor > 0);
}
function frames(n, ms) {
  for (let i = 0; i < n; i++) budget.sample(ms);
}
frames(14, 16.67);
budget.sample(150);
frames(80, 16.67);
assert.equal(budget.pixelRatio, 2, 'one expensive card must not reduce detail');
frames(30, 34);
assert.ok(budget.pixelRatio < 2);
frames(100, 40);
const min = budget.pixelRatio;
assert.equal(min, stagePixelRatios(phone, 'high').floor);
assert.equal(foregroundRatio(phone), 3, 'the room budget must not reduce character detail');
frames(12, 16.67);
assert.equal(budget.pixelRatio, min);
budget.sample(5000);
assert.equal(budget.pixelRatio, min);
frames(330, 16.67);
assert.ok(budget.pixelRatio > min, 'quality should recover gradually after sustained headroom');
frames(700, 8.33);
assert.equal(budget.pixelRatio, 2);

// Feed the same clock used by WebGL and Canvas deterministic refresh ticks.
let next, draws, elapsed;
const listeners = new Set();
globalThis.document = {
  hidden:false, addEventListener:(k,f) => listeners.add(f), removeEventListener:(k,f) => listeners.delete(f)
};
globalThis.requestAnimationFrame = fn => {
  assert.ok(!next, 'more than one stage loop');
  next = fn;
  return 1;
};
globalThis.cancelAnimationFrame = () => { next = undefined; };
for (const quality of ['high','eco','compat']) for (const hz of [60,90,120,144]) {
  const stage = {
    view: {inCombat:true}, layout:hd, resize() {}, update(dt) { elapsed += dt; },
    commit(view) { this.view = view; },
  };
  const renderer = new CanvasRenderer(quality, stage);
  renderer.canvas = { remove() {} };
  renderer.render = () => { draws++; };
  renderer.resume({appendChild() {}});
  draws = elapsed = 0;
  for (let i = 0; i <= hz * 2; i++) {
    const cb = next;
    next = undefined;
    cb(i * 1000 / hz);
  }
  const fps = quality === 'eco' && hz >= 120 ? hz/2 : hz;
  assert.equal(draws, 2 * fps + 1);
  assert.equal(renderer.fps, fps);
  assert.ok(Math.abs(elapsed - 2) < .0001);
  document.hidden = true;
  for (const listener of listeners) listener();
  assert.equal(next, undefined);
  document.hidden = false;
  for (const listener of listeners) listener();
  assert.equal(typeof next, 'function');
  renderer.commit({inCombat:false});
  assert.equal(next, undefined);
  assert.equal(renderer.fps, 0);
  renderer.destroy();
  assert.equal(listeners.size, 0);
}
console.log('PASS stage budgets, frame cadence, visibility, and combat stop');
