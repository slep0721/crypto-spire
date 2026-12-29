import assert from 'node:assert/strict';
import { Layer, walkLayers } from '../../src/render/rigs/RigEngine.js';
import { DungeonScene } from '../../src/render/scenes/DungeonScene.js';

const layout = { width:100, height:80 };
const sprite = id => new Layer({ id, width:10, height:10 });
const world = new Layer();
const outside = world.add(sprite('outside').at(-40, 10));
outside.add(sprite('child').at(44, 0));
world.add(sprite('left').at(-11, 51));
world.add(sprite('flipped').at(107, 6).scale(-1, 1));
const rotated = world.add(new Layer().at(103, 75));
rotated.rotation = Math.PI / 2;
rotated.add(sprite('rotated'));
world.add(sprite('pivoted').at(45, 83).pivot(5, 5));
world.add(sprite('below').at(30, 81));
world.add(sprite('above').at(27, -12));
const draws = bounds => {
  const ids = [];
  walkLayers(world, ink => ids.push(ink.id), bounds);
  return ids;
};
assert.deepEqual(draws(layout), ['child', 'flipped', 'rotated', 'pivoted']);
assert.deepEqual(draws({width:100, height:40}), ['child', 'flipped']);
assert.equal(draws().length, 8);

// Headless scene tests only need paint calls, bitmap dimensions and identity.
const noop = () => {};
const gradient = () => ({ addColorStop:noop });
const context = {
  save:noop, restore:noop, clip:noop, translate:noop, scale:noop, rotate:noop, transform:noop,
  beginPath:noop, arc:noop, ellipse:noop, moveTo:noop, lineTo:noop, stroke:noop, fill:noop,
  fillRect:noop, createPattern:noop, createLinearGradient:gradient, createRadialGradient:gradient,
};
globalThis.document = { createElement:() => ({ getContext:() => context }) };
globalThis.Path2D = class { moveTo(){} lineTo(){} closePath(){} };
const scene = new DungeonScene('corridor', 42);
assert.equal(scene.rng(), 0.34946794528514147); // Original post-bake sequence.
assert.equal(scene.torches[0].flame.ink, scene.torches[1].flame.ink);
assert.notEqual(scene.torches[0].flame, scene.torches[1].flame);
const mist = scene.fog[0].ink;
assert.ok(mist.width * mist.height < 512 * 144);
for (const quality of ['high', 'compat', 'eco', 'high']) {
  const count = quality === 'high' ? 23 : 8;
  scene.update(1/60, layout, {x:0, y:0}, quality);
  assert.equal(scene.activeParticles, count);
  assert.deepEqual(scene.air.children, [...scene.fog, ...scene.embers.slice(0, count).map(e => e.node)]);
}
for (const kind of ['slash', 'rune', 'scorch']) {
  for (let i = 0; i < 2; i++) scene.emit({type:'decal_spawn', kind, x:25, y:60}, layout);
  const [first, second] = scene.decals.slice(-2);
  assert.notEqual(first.node, second.node);
  assert.equal(first.node.ink === second.node.ink, kind !== 'scorch');
}
scene.update(0, {width:200, height:160}, {x:1, y:2}, 'high');
assert.equal(scene.marks.children[0].x, 50);
assert.equal(scene.fog[0].ink, mist);
scene.update(5, layout, {x:0, y:0}, 'high');
assert.equal(scene.marks.children.length, 0);
console.log('PASS retained layer visibility, scene seeds, quality changes, and sprite reuse');
