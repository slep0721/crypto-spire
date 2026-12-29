/** @typedef {import("../../bridge/contracts.js").ActorView} ActorView */
/** @typedef {import("../../bridge/contracts.js").RectCSS} RectCSS */
/** @typedef {"idle" | "anticipation" | "attack" | "hurt" | "cast" | "death"} Motion */

// Local coordinates are CSS pixels in the stage and design units inside a rig.
// Both renderers traverse this same retained, parent-relative display tree.
export class Layer {
  x = 0;
  y = 0;
  sx = 1;
  sy = 1;
  rotation = 0;
  alpha = 1;
  pivotX = 0;
  pivotY = 0;
  additive = false;
  children = [];
  portrait = false;
  light = null;
  flash = 0;
  burn = 0;
  constructor(ink = null) { this.ink = ink; }
  add(child) { this.children.push(child); return child; }
  at(x, y) { this.x = x; this.y = y; return this; }
  pivot(x, y) { this.pivotX = x; this.pivotY = y; return this; }
  scale(x, y = x) { this.sx = x; this.sy = y; return this; }
}

export function createRigState(rig, phase = 0) {
  const root = new Layer();
  const body = new Layer();
  const joints = new Map();
  // Joint transforms are independent of atlas size, resolution and registration.
  for (const bone of rig.bones) {
    const parent = bone.id === 'shadow' ? root : joints.get(bone.parent ?? '') ?? body;
    const joint = parent.add(new Layer().at(bone.x, bone.y));
    joint.add(new Layer(bone.ink).pivot(bone.pivotX, bone.pivotY).scale(1 / bone.resolution));
    joints.set(bone.id, joint);
  }
  root.add(body);
  return { rig, root, body, joints, motion: 'idle', time: phase, elapsed: 0, freeze: 0,
    aimLean: 0, aimGoal: 0, follow: 0, swing: 0, heavy: false, flash: 0 };
}

export function anchorRig(state, actor, rect) {
  const scale = Math.min(rect.width / state.rig.width, rect.height / state.rig.height);
  state.root.at(rect.cx, rect.bottomY).scale(actor.facing * scale, scale);
  state.root.alpha = actor.downed ? 0.53 : 1;
}

export function playMotion(s, motion, heavy = false) {
  if (s.motion === 'death') return;
  s.motion = motion;
  s.elapsed = 0;
  s.heavy = heavy;
  if (motion === 'hurt') s.flash = heavy ? 1 : .78;
}

// All time values are seconds. Freeze is consumed per rig, including a partial last frame.
export function hitStop(s, milliseconds = 48) {
  s.freeze = Math.max(s.freeze, milliseconds / 1000);
}

const sat = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => { const u = sat(x); return u * u * (3 - 2 * u); };
const { sin, cos, PI } = Math;
const lengths = {
  idle: Infinity, anticipation: .118, attack: .37, hurt: .36, cast: .64, death: 1.04,
};

/**
 * Integrate a retained paper-doll hierarchy in place. The same evaluated root
 * is consumed by the GPU quad renderer and the Canvas affine traversal.
 * @param {ReturnType<typeof createRigState>} s
 * @param {number} dt elapsed seconds
 * @returns {Layer}
 */
export function evaluateRigPose(s, dt) {
  const frozen = Math.min(dt, s.freeze);
  s.freeze -= frozen;
  dt -= frozen;
  s.time += dt;
  s.elapsed += dt;
  s.flash = Math.max(0, s.flash - dt * 6.2);
  if (s.elapsed >= lengths[s.motion] && s.motion !== 'death') {
    s.elapsed -= lengths[s.motion];
    s.motion = s.motion === 'anticipation' ? 'attack' : 'idle';
  }
  const t = s.time;
  const u = sat(s.elapsed / lengths[s.motion]);
  const breath = .66 * sin(2.8 * t) + .25 * sin(4.13 * t + .8) + .09 * cos(7.1 * t);
  const wind = s.motion === 'anticipation' ? ease(u) : s.motion === 'attack' ? 1 - ease(u * 6) : 0;
  const slash = s.motion === 'attack' ? ease(u * 4.6) * (1 - ease((u - .29) / .71)) : 0;
  const hurt = s.motion === 'hurt' ? sin(PI * Math.sqrt(u)) * (1 - u) : 0;
  const cast = s.motion === 'cast' ? Math.pow(sin(PI * u), 1.4) : 0;
  const fall = s.motion === 'death' ? ease(u * 1.5) : 0;
  const spring = 1 - Math.exp(-dt * 12);
  s.aimLean += (s.aimGoal - s.aimLean) * spring;
  const thrust = slash * (s.heavy ? 1.3 : 1) - .34 * wind - .62 * hurt;
  s.follow += (thrust - s.follow) * spring;
  s.swing += (slash - .52 * wind - .75 * cast - s.swing) * (1 - Math.exp(-dt * 29));
  const h = s.rig.height;
  const floating = ['eye', 'elite_nemesis', 'elite_obelisk'].includes(s.rig.id);
  const rise = floating ? 5.2 * sin(2 * t) - 3 : 0;
  const lean = .055 * s.aimLean;
  s.body.at(h * (.19 * thrust + lean * .48 - .1 * fall), rise - h * (.055 * cast + .032 * slash));
  s.body.rotation = .094 * thrust + lean - .42 * fall;
  s.body.scale(1 + .1 * hurt + .07 * fall, 1 - .49 * fall - .065 * hurt);
  s.body.flash = s.flash;
  s.body.burn = s.motion === 'death' ? ease((u - .06) / .93) : 0;
  s.body.alpha = 1 - ease((s.body.burn - .66) * 3);
  for (const b of s.rig.bones) {
    const p = s.joints.get(b.id);
    p.at(b.x, b.y).scale(1);
    p.rotation = b.angle ?? 0;
    p.alpha = 1;
    switch (b.id) {
      case 'shadow':
        p.x += thrust * h * .12;
        p.scale(1 + .11 * slash + rise * .008, 1 + rise * .01);
        p.alpha = 1 - s.body.burn;
        break;
      case 'torso':
        p.y -= 2.3 * breath;
        p.rotation += .13 * thrust - .16 * hurt + .014 * sin(2 * t) - .07 * cast;
        p.sy += .018 * breath;
        if (s.rig.id === 'slime_blue') {
          const jelly = .095 * sin(4.8 * t) + .19 * wind - .19 * slash + .28 * hurt;
          p.scale(1 + jelly * .78, 1 - jelly);
          p.y = b.y;
        }
        break;
      case 'head':
        p.rotation += -.065 * thrust - .42 * hurt - .2 * cast + .035 * cos(2.8 * t);
        p.y -= breath;
        break;
      case 'shoulder': case 'backArm':
        p.rotation -= .21 * slash + .27 * cast;
        break;
      case 'frontArm':
        p.rotation += .69 * slash - .46 * wind - .68 * cast + .04 * sin(t * 2.8 - .8);
        break;
      case 'weapon':
        p.rotation += .59 * s.swing + .026 * sin(2.8 * t - 1.45) - .27 * hurt;
        break;
      case 'backCape': case 'rag':
        p.rotation += .095 * sin(2.7 * t + (b.id === 'rag' ? 1.7 : 0)) +
          .048 * cos(4.7 * t) + .26 * s.follow + .16 * cast;
        p.sx += .12 * s.follow;
        break;
      case 'frontLeg': case 'backLeg':
        p.rotation += (b.id === 'frontLeg' ? -.26 : .23) * thrust;
        break;
      case 'core': case 'stoneL': case 'stoneR':
        p.y += 4 * sin(3.1 * t + b.x * .1);
        p.rotation += .13 * sin(1.9 * t + b.x);
        p.scale(1 + .05 * sin(4 * t) + .23 * cast);
        break;
      case 'eyeL': case 'eyeR':
        p.sy = 1 - .92 * Math.pow(Math.max(0, cos(t * 1.56)), 120);
        p.x += s.aimLean * 3;
        break;
      case 'drip':
        p.sy += .28 * sin(t * 4 - .9);
        break;
      case 'tail': case 'segment': case 'neck':
        p.y += 5 * sin(4.1 * t - b.x * .039);
        p.rotation += .082 * cos(4.1 * t - b.x * .039) + .1 * slash;
        break;
      case 'jaw': p.rotation += .1 * sin(t * 3.7) + .62 * (wind + slash); break;
      case 'antenna': p.rotation += .22 * cos(t * 4.1) - .32 * s.follow; break;
      case 'wingL': case 'wingR':
        p.rotation += (b.id === 'wingL' ? -1 : 1) * (.18 * sin(t * 3.4) - .4 * cast);
        break;
      case 'ring': case 'counterRing':
        p.rotation += (b.id === 'ring' ? 1 : -1) * (t * .28 + cast * .8);
        break;
      case 'pupil':
        p.x += 7 * s.aimLean + 3 * sin(1.7 * t);
        p.y += 3 * cos(t * 1.3);
        p.sx += cast * .45;
        break;
    }
  }
  return s.root;
}

// Flatten a local-to-parent transform only for drawing. Skeleton updates never
// change layout rectangles, so a displaced sprite retains its original hit area.
const identity = { a:1, b:0, c:0, d:1, x:0, y:0, alpha:1, flash:0, burn:0 };
// Project both local axes, including negative scales and rotated ancestors.
// A parent sprite outside the viewport can still have a visible child.
function inView(ink, w, viewport) {
  if (w.x >= 0 && w.x < viewport.width && w.y >= 0 && w.y < viewport.height) return true;
  const ax = w.a * ink.width, bx = w.c * ink.height;
  if (w.x + Math.max(0, ax) + Math.max(0, bx) <= 0 ||
      w.x + Math.min(0, ax) + Math.min(0, bx) >= viewport.width) return false;
  const ay = w.b * ink.width, by = w.d * ink.height;
  return w.y + Math.max(0, ay) + Math.max(0, by) > 0 &&
         w.y + Math.min(0, ay) + Math.min(0, by) < viewport.height;
}

export function walkLayers(layer, draw, viewport, parent = identity) {
  if (layer.alpha <= .001 || !layer.sx || !layer.sy) return;
  const w = layer.world ??= {};
  if (layer.rotation === 0) {
    w.a = parent.a * layer.sx;
    w.b = parent.b * layer.sx;
    w.c = parent.c * layer.sy;
    w.d = parent.d * layer.sy;
  } else {
    const cos = Math.cos(layer.rotation), sin = Math.sin(layer.rotation);
    w.a = (parent.a * cos + parent.c * sin) * layer.sx;
    w.b = (parent.b * cos + parent.d * sin) * layer.sx;
    w.c = (parent.c * cos - parent.a * sin) * layer.sy;
    w.d = (parent.d * cos - parent.b * sin) * layer.sy;
  }
  w.x = parent.x + parent.a * layer.x + parent.c * layer.y - layer.pivotX * w.a - layer.pivotY * w.c;
  w.y = parent.y + parent.b * layer.x + parent.d * layer.y - layer.pivotX * w.b - layer.pivotY * w.d;
  w.alpha = layer.alpha * parent.alpha;
  w.light = layer.light ?? parent.light;
  w.flash = layer.flash || parent.flash;
  w.burn = layer.burn || parent.burn;
  w.portrait = layer.portrait || parent.portrait;
  w.additive = layer.additive || parent.additive;
  if (layer.ink && (!viewport || inView(layer.ink, w, viewport))) draw(layer.ink, w);
  for (const child of layer.children) walkLayers(child, draw, viewport, w);
}
