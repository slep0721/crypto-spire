// Run with node tests/test_card_motion.mjs. Simulate frames without a browser.
import assert from 'node:assert/strict';
import { createCardPhysicsController } from '../../src/ui/cards/cardPhysics.js';
import { createTargetingArrow } from '../../src/ui/cards/targetingArrow.js';

const frames = new Map();
let frameId = 0;
let now = performance.now();
globalThis.requestAnimationFrame = callback => {
  frames.set(++frameId, callback);
  return frameId;
};
globalThis.cancelAnimationFrame = id => frames.delete(id);
function frame() {
  now += 1000 / 60;
  for (const [id, callback] of [...frames]) {
    if (frames.delete(id)) callback(now);
  }
}
function settle() {
  for (let n = 0; n < 100 && frames.size; n++) frame();
  assert.equal(frames.size, 0, 'the hand must stop requesting frames');
}

const motion = Object.assign(new EventTarget(), { matches: false });
function reduce(enabled) {
  motion.matches = enabled;
  motion.dispatchEvent(new Event('change'));
}
globalThis.window = { matchMedia: () => motion };

let attributesWritten = 0;
class FakeElement extends EventTarget {
  classList = Object.assign(new Set(), {
    contains(name) { return this.has(name); },
    remove(name) { this.delete(name); },
    toggle(name, active) { if (active) this.add(name); else this.delete(name); },
  });
  children = [];
  dataset = {};
  attrs = {};
  style = {
    transform: '', zIndex: '',
    setProperty(name, value) { this[name] = value; },
    removeProperty(name) { delete this[name]; },
  };
  appendChild(el) { el.parentNode = this; el.isConnected = true; this.children.push(el); }
  removeChild(el) { el.isConnected = false; this.children.splice(this.children.indexOf(el), 1); }
  setAttribute(name, value) { attributesWritten++; this.attrs[name] = value; }
  closest() { return this; }
  contains(el) { return this.children.includes(el); }
  getBoundingClientRect() { assert.fail('pointer movement must not force card layout'); }
}
globalThis.Element = globalThis.HTMLElement = FakeElement;
globalThis.document = {
  documentElement: new FakeElement(), head: new FakeElement(), body: new FakeElement(),
  createElement: () => new FakeElement(), createElementNS: () => new FakeElement(),
  getElementById: () => null,
};

const hand = createCardPhysicsController();
const fan = new FakeElement();
const cards = fan.children;
for (let i = 0; i < 9; i++) {
  const el = new FakeElement();
  el.classList.add('sts-card');
  el.style.zIndex = String(10 + i);
  el.style.transform = 'translate3d(0px, 3px, 0px) rotate(2deg) scale(1)';
  fan.appendChild(el);
}
function hover(index) {
  const ev = new Event('pointermove');
  Object.defineProperty(ev, 'target', { value: cards[index] });
  fan.dispatchEvent(ev);
}
hand.syncHand(fan);
settle();
hover(4);
assert.equal(frames.size, 0, 'the compositor animates the hand without a JS tick');
fan.dispatchEvent(new Event('pointermove'));
assert.equal(cards[4].style.zIndex, '95', 'passing through a gap must not lower the hand');
hover(5);
assert.match(cards[4].style.transform, /-24.00px/);
assert.equal(cards[5].style.zIndex, '95');
hover(4);
settle();
assert.match(cards[4].style.transform, /-48.00px.*rotate\(0.00deg\) scale\(1.180\)/);
assert.match(cards[3].style.transform, /-24.00px/);
assert.match(cards[6].style.transform, /11.00px/);
assert.equal(cards[4].style.zIndex, '95');
for (let n = 0; n < 100; n++) hover(4);
hand.syncHand(fan);
assert.equal(frames.size, 0, 'same card and layout should stay idle');

// Simulate layoutHandFan() writing a new mobile arc outside renderCombat.
fan.dataset.layout = 'mobile';
cards[4].style.transform = 'translate3d(0px, 1px, 0px) rotate(0deg) scale(0.75)';
hover(4);
settle();
assert.match(cards[4].style.transform, /scale\(1.160\)/);
const ghost = new FakeElement();
ghost.style.transform = 'translate3d(34px, 24px, 0px) scale(1.06)';
fan.classList.add('is-dragging');
hand.setDragging(ghost, 20, 24);
hover(5);
settle();
assert.equal(cards[4].style.zIndex, '14');
assert.equal(cards[4].style.transform, 'translate3d(0px, 1px, 0px) rotate(0deg) scale(0.75)');
assert.equal(ghost.style.transform, 'translate3d(34px, 24px, 0px) scale(1.06)');
hand.setDragging(null);
fan.classList.remove('is-dragging');
hover(2);
frame();
reduce(true);
assert.equal(frames.size, 0);
assert.equal(cards[2].style.transform, 'translate3d(0px, 3px, 0px) rotate(2deg) scale(1)');
reduce(false);
settle();
assert.equal(cards[2].style.zIndex, '95');
fan.dispatchEvent(new Event('pointerleave'));
settle();
document.body.dataset.quality = 'compat';
hand.syncHand(fan);
hover(4);
assert.equal(frames.size, 0);
assert.equal(fan.classList.contains('cs-opt-physics-active'), false);
assert.equal(cards[4].style['--cs-phys-transform'], undefined);
hand.destroy();

let pending = false;
const arrow = createTargetingArrow(() => pending);
arrow.show(50, 80, 400, 45, false);
const svg = document.body.children.at(-1);
const [, spine, nodes, ring, head] = svg.children;
assert.equal(nodes.children.length, 17);
attributesWritten = 0;
frame();
assert.equal(attributesWritten, 18, 'only the 17 scales and arrowhead animate when unlocked');
pending = true;
attributesWritten = 0;
frame();
assert.equal(attributesWritten, 0, 'the pending drag flush owns this frame');
pending = false;
arrow.show(50, 80, 440, 55, false);
assert.equal(attributesWritten, 19, 'only the spine and 18 transforms change');
assert.match(head.attrs.transform, /^translate\(440.0,55.0\)/);
arrow.show(50, 80, 440, 55, true);
assert.equal(nodes.children[0].children[0].attrs.fill, 'url(#cs-ta-blood)');
assert.equal(ring.attrs.cx, '440.0');
assert.match(spine.attrs.d, /440.0,55.0$/);
attributesWritten = 0;
frame();
assert.equal(attributesWritten, 21, 'locked reticle adds three animated attributes');
reduce(true);
assert.equal(frames.size, 0);
attributesWritten = 0;
arrow.show(50, 80, 440, 55, true);
assert.equal(attributesWritten, 0);
arrow.show(50, 80, 530, 84, false);
assert.equal(ring.attrs.opacity, '0');
assert.equal(frames.size, 0);
reduce(false);
assert.equal(frames.size, 1);
arrow.hide();
assert.equal(frames.size, 0);
// Reverse callback order: if legacy flushes first it cancels the old pulse.
requestAnimationFrame(() => arrow.show(50, 80, 580, 40, false));
arrow.show(50, 80, 535, 50, false);
attributesWritten = 0;
frame();
assert.equal(attributesWritten, 19);
assert.equal(frames.size, 1);
arrow.destroy();
assert.equal(frames.size, 0);
assert.equal(document.body.children.length, 0);
console.log('Card motion and targeting checks passed.');
