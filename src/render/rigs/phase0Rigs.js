import { createVisualRng } from '../../bridge/contracts.js';

const TAU = Math.PI * 2;
const black = '#141010';
const gold = ['#453a2d','#735e40','#9e8253','#c0a878'];
const iron = ['#202628','#2c3238','#454d54','#828a87'];
const red = ['#381817','#4d1a18','#782a26','#a75746'];
const bone = ['#514537','#877459','#b8a98e','#d7caae'];
const purple = ['#231f29','#302737','#3d3347','#7f6c87'];
const teal = ['#1a343a','#265357','#417978','#8eae9b'];
const inkStone = ['#25212b','#38323b','#514958','#88828a'];
const leather = ['#231c18','#3e3026','#584233','#897052'];
const robe = ['#192c34','#233940','#2b454f','#668386'];
const pine = ['#172620','#22322a','#2c3f36','#66745e'];
const jade = ['#1b3939','#315b5a','#608b80','#acc4ae'];
const rock = ['#272d2a','#414742','#59605a','#93917b'];

export function bitmap(width, height, draw) {
  const ink = document.createElement('canvas');
  ink.width = Math.max(1, Math.ceil(width));
  ink.height = Math.max(1, Math.ceil(height));
  // Bakes are immutable texture sources. Rasterize them on the CPU once to
  // avoid a deferred GPU readback for every texture at the first frame.
  const ctx = ink.getContext('2d', { willReadFrequently: true });
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  draw(ctx, ink.width, ink.height);
  return ink;
}

export function hashKey(key) {
  let n = 2166136261;
  for (const c of key) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
}

export function glow(c, x, y, radius, color, strength = 1, yScale = 1) {
  c.save();
  c.translate(x, y);
  c.scale(1, yScale);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  c.globalAlpha *= strength;
  c.fillStyle = g;
  c.fillRect(-radius, -radius, 2 * radius, 2 * radius);
  c.restore();
}

export function line(c, path, color, width = 1) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke(typeof path === 'string' ? new Path2D(path) : path);
}

export function fill(c, path, color) {
  c.fillStyle = color;
  c.fill(typeof path === 'string' ? new Path2D(path) : path);
}

function ellipse(x, y, rx, ry = rx) {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, 0, 0, TAU);
  return p;
}

// Clip pigment flecks, broken strokes and scraped highlights to the painted silhouette.
// A single texture is shared by all materials. No game RNG or external assets are used.
let bristles;
export function brushTexture(c, rng, w, h, density = .6) {
  bristles ??= bitmap(256, 256, b => {
    const rnd = createVisualRng(37181);
    for (let i = 0; i < 4400; i++) {
      const x = rnd() * 256, y = rnd() * 256, length = rnd() ** 5 * 13 + .4;
      b.globalAlpha = rnd() * .36;
      b.strokeStyle = rnd() < .55 ? '#141513' : '#ded5b7';
      b.lineWidth = .34 + rnd() * 1.6;
      b.beginPath();
      b.moveTo(x, y);
      b.lineTo(x + length, y + length * (rnd() - .5) * .67 + rnd() * 1.6);
      b.stroke();
    }
  });
  c.save();
  c.globalCompositeOperation = 'source-atop';
  c.globalAlpha = density;
  c.fillStyle = c.createPattern(bristles, 'repeat');
  const dx = rng() * 250, dy = rng() * 250;
  c.translate(-dx, -dy);
  c.fillRect(0, 0, w + 256, h + 256);
  c.restore();
}

function painter(c, rng) {
  const stroke = (d, color = black, w = 1.5) => line(c, d, color, w);
  const flat = (d, color) => fill(c, d, color);
  const paint = (d, colors, y0, y1, width = 2.6) => {
    const path = typeof d === 'string' ? new Path2D(d) : d;
    // Opaque gouache planes. Vary the edge and break up the dry lower
    // brush pass once per part, never as per-frame noise.
    if (width) {
      c.save();
      c.translate(rng()*.85-.45,.7);
      stroke(path,black,width*1.73);
      c.restore();
    }
    flat(path,colors[2]);
    c.save();c.clip(path);
    const span=Math.max(1,y1-y0), split=y0+span*(.53+rng()*.21);
    flat(`M-180 ${split-24}L-21 ${split-4}L-8 ${split+3}L15 ${split-1}L180 ${split-36}V240H-180Z`,colors[1]);
    flat(`M-180 ${y1-27}L-18 ${y1-4}L8 ${y1-1}L180 ${y1-26}V240H-180Z`,colors[0]);
    flat(`M-90 ${y0+span*.21}L-2 ${y0+span*.13}L90 ${y0-6}V-220H-90Z`,colors[3]+'94');
    stroke(path,colors[3]+'69',width*1.85);
    c.restore();
    if(width)stroke(path,black,width*.82);
  };
  const gem=(x,y,size,color='#9e4335')=>{
    c.save();c.translate(x,y);c.scale(size,size);
    const d='M0 -1.4L.82 -.2L0 1.35L-.86 0Z';
    stroke(d,black,.68);stroke(d,'#ac905f',.33);flat(d,color);
    flat('M-.86 0L0 1.35L.82 -.2L0 .15Z','#281e2196');
    flat('M0 -1.4L-.86 0L-.2 -.2Z','#e6d8b6bc');
    c.restore();
  };
  return { c, stroke, flat, paint, gem };
}

function rigBuilder(id, width, height) {
  const bones = [];
  const rng = createVisualRng(hashKey(id));
  // Bounds are local [left, top, width, height] relative to each joint.
  function add(name, parent, x, y, bounds, draw, angle = 0) {
    const [l, t, w, h] = bounds;
    const resolution = 2.5;
    const ink = bitmap(w * resolution, h * resolution, (c, cw, ch) => {
      c.save();
      c.scale(resolution, resolution);
      c.translate(-l, -t);
      draw(painter(c, rng));
      c.restore();
      if (name !== 'shadow') brushTexture(c, rng, cw, ch, .58);
    });
    bones.push({ id: name, parent, x, y, ink, pivotX: -l * resolution, pivotY: -t * resolution, resolution, angle });
  }
  const rw = width * .49;
  add('shadow', null, 0, -1, [-rw, -16, rw * 2, 32], ({ c }) => {
    glow(c, 0, 0, rw, '#0b0f0e', .92, 15 / rw);
    glow(c, 0, 1, rw * .71, '#0a0807', 1, 8 / rw);
  });
  return { add, rig: { id, width, height, bones } };
}


function sword({flat,stroke,gem,paint}){
  paint('M-4 25L-5 -18H5L4 25Z',leather,-18,25);
  stroke('M-4 1L4 -2M-4 7L4 4M-4 13L4 10M-4 19L4 16','#927656',1.8);
  // The recessed fuller and several nicks survive reduction to hand size.
  paint('M-13 -17L-13 -49L-9 -53L-13 -54L-12 -96L-3 -121L11 -101L12 -78L8 -74L12 -73L14 -17L0 -9Z',iron,-117,-10,3.7);
  flat('M-3 -116L8 -99L10 -79L5 -72L10 -71L11 -20L1 -15Z','#626b6d');
  flat('M-3 -117L-7 -94L-6 -28L-10 -23L-11 -49L-7 -54L-11 -56L-10 -95Z','#adb5ae');
  flat('M-3 -109L1 -97L4 -34L0 -24L-3 -36Z','#30383d');
  stroke('M-9 -77L-4 -83M-9 -75L-6 -78M5 -42L11 -49M4 -54L6 -55','#22292b',1.5);
  stroke('M10 -69L11 -54M-4 -108L-2 -102','#a6ab9d',1.6);
  paint('M-6 -16L-22 -21L-29 -31L-28 -15L-8 -6L0 3L9 -6L26 -11L29 -27L18 -19L6 -17L0 -26Z',gold,-25,1,3);
  flat('M-22 -17L-5 -13L0 -5L21 -13L6 -12L0 -20L-5 -15Z','#503e30');
  gem(0,-13,6,'#932f29');
  paint('M-6 20L4 19L7 25L0 30L-7 26Z',gold,18,29);
}

function legs(add,heavy=false){
  for(const sign of [-1,1]){
    add(sign<0?'backLeg':'frontLeg',null,sign*(heavy?19:14)-4,-68,[-37,-15,78,87],({c,paint,stroke,flat})=>{
      c.transform(heavy?1.17:1,0,sign*.21,1,0,0);
      paint('M-15 -9L12 -9L12 14L7 30L-12 36L-16 10Z',leather,-7,33);
      paint('M-13 25L11 24L9 52L21 58L23 66H-14L-11 53L-15 38Z',iron,23,66,3);
      paint('M-17 26L-3 19L14 25L10 37L0 42L-13 36Z',heavy?purple:iron,19,42,2.7);
      flat('M-12 27L-2 22L9 26L-5 28L-10 34Z','#778080');
      flat('M-9 40L-3 43L-6 55L-12 61Z','#626a68');
      stroke('M-12 60L4 56L15 60M-13 65H20',black,2.4);
      stroke('M-10 48L7 50M-10 52L6 54','#846c4e',1.7);
    });
  }
}
function hero(){
  // Faithful 2D articulated rig of original DES 衛士:
  // iconic large golden wolf-visor helm + silver hair tuft + crimson tattered cape +
  // dark forged-iron chestplate with gold bands + angled broad steel greatsword with ruby guard.
  const {rig,add}=rigBuilder('des_hero',198,196);
  const desGold = ['#6b340c','#b86b14','#e3a634','#fce69d'];
  const desCape = ['#2b0808','#6e1414','#a82420','#cf4c3a'];
  const desIron = ['#1e1b19','#3d3834','#635d57','#99928a'];
  const desSteel = ['#52606e','#8f9eab','#cfd8e3','#f2f6fa'];
  add('backCape',null,-18,-132,[-74,-16,96,144],({paint,flat,stroke})=>{
    paint('M12 -6C-16 12 -32 62 -36 108L-14 95L-2 108L12 92L24 48Z',desCape,-6,108,3.2);
    flat('M6 6C-12 28 -20 64 -26 98L-12 88L2 60Z','#450c0c');
    stroke('M-28 96L-14 88L-2 98L8 84','#c25942',1.8);
  });
  add('backLeg',null,-12,-66,[-26,-10,54,74],({paint,stroke})=>{
    paint('M-4 -4L14 -4L4 56L-16 56Z',desCape,-4,56,2.8);
    paint('M-16 32L6 30L8 60L-20 60Z',desIron,30,60,2.6);
    stroke('M-14 34H4','#948b82',1.8);
  });
  add('frontLeg',null,14,-66,[-24,-10,56,74],({paint,stroke})=>{
    paint('M-14 -4L4 -4L18 56L-2 56Z',desCape,-4,56,2.8);
    paint('M-6 32L16 30L24 60L-4 60Z',desIron,30,60,2.6);
    stroke('M-4 34H14','#948b82',1.8);
  });
  add('torso',null,-4,-74,[-42,-68,84,84],({paint,flat,stroke})=>{
    paint('M-28 -54L28 -54L22 8L-22 8Z',desIron,-54,8,3.4);
    flat('M-22 -48H22L18 -10H-18Z','#4a443f');
    stroke('M-24 -38Q0 -30 24 -38M-22 -20Q0 -12 22 -20','#d48a24',2.8);
    paint('M-23 -6H23L20 9H-20Z',desGold,-6,9,2.4);
    flat('M-6 -4H6V6H-6Z','#3a1b08');
    stroke('M-6 -4H6V6H-6Z','#f5d06b',1.6);
  });
  add('rag','torso',-18,-62,[-40,-18,52,66],({paint,stroke})=>{
    // Iconic silver hair tuft sweeping out from behind the golden wolf helm
    paint('M10 -10C-14 -2 -22 24 -12 42L8 28Z',desSteel,-10,42,2.5);
    stroke('M2 0C-10 8 -14 22 -8 34','#e8eff7',1.5);
  });
  add('head','torso',2,-56,[-44,-66,94,82],({paint,flat,stroke,c})=>{
    // Signature large geometric golden wolf-visor helm (exact original DES silhouette)
    paint('M-26 -46L-2 -30L28 -54L32 -10L4 12L-26 -6Z',desGold,-54,12,3.6);
    flat('M-22 -38L-2 -26L4 8L-22 -8Z','#a86016');
    stroke('M-2 -30L4 12','#6e380a',2.4);
    stroke('M-20 -32L-7 -35M11 -37L22 -43','#fef0b8',2.2);
    glow(c,12,-18,16,'#fde047',.28);
    flat('M-17 -20L-3 -14L-8 -10Z','#fef08a');
    flat('M5 -16L24 -24L21 -14Z','#fef08a');
    line(c,'M-17 -20L-3 -14L-8 -10ZM5 -16L24 -24L21 -14Z','#2b1203',1.3);
  });
  add('frontArm','torso',12,-34,[-18,-18,46,44],({paint})=>{
    paint('M-10 -8L14 -12L20 12L-6 18Z',desIron,-12,18,2.6);
  });
  add('weapon','frontArm',8,2,[-24,-62,134,88],({paint,flat,stroke,gem})=>{
    // Angled broad silver-steel greatsword pointing forward-up + ruby guard
    paint('M4 -4L96 -38L106 -33L98 -22L14 10Z',desSteel,-38,10,3);
    flat('M16 -2L94 -32L96 -28L18 3Z','#f8fafc');
    paint('M-4 -16L10 -21L17 12L3 17Z',desGold,-21,17,2.6);
    gem(6,-2,5.5,'#dc2626');
    paint('M-16 2L0 -4L4 6L-12 12Z',leather,-4,12,2.2);
  },0);
  add('shoulder','torso',-24,-48,[-26,-24,52,48],({paint,stroke})=>{
    paint('M-18 6C-13 -14 10 -14 18 2L6 22L-16 16Z',desGold,-14,22,2.9);
    stroke('M-8 -2L8 6','#fef0b8',1.8);
  });
  return rig;
}

function slime() {
  const { rig, add } = rigBuilder('slime_blue', 157, 111);
  add('torso',null,0,-3,[-79,-105,157,110],({c,paint,flat,stroke})=>{
    c.globalAlpha = .91;
    paint('M-71 -9Q-76 -20 -57 -33C-47 -54 -50 -87 -17 -95Q-1 -100 16 -93Q48 -85 53 -41Q54 -30 66 -27Q85 -9 59 -3Q30 4 9 -1Q-14 4 -35 -2Q-62 3 -71 -9Z',teal,-99,-4,3.8);
    flat('M-61 -14Q-37 -25 -36 -60Q-24 -39 6 -37Q33 -36 48 -56Q50 -25 61 -16Q31 -5 4 -14Q-36 -7 -61 -14Z','#1c4042');
    flat('M-52 -29Q-37 -48 -41 -62Q-31 -97 4 -91Q-26 -81 -29 -66Q-38 -33 -52 -29Z','#8aafa6ba');
    stroke('M-63 -12Q-54 -6 -39 -8M6 -87Q25 -84 31 -71M28 -9L47 -11','#86ada0',2.7);
    for (const [x,y,r] of [[-24,-73,6],[-33,-61,2],[35,-29,3],[-45,-22,4],[16,-81,3]]) {
      flat(ellipse(x,y,r,r*.68),'#c2d1bcb8');
    }
    glow(c,4,-36,35,'#709a8b',.21);
  });
  add('drip','torso',-45,-39,[-26,-9,40,44],({paint,stroke})=>{
    paint('M9 -6Q1 3 -10 4C-21 8 -23 24 -16 29Q-7 33 -5 22Q-6 12 9 11Z',teal,-9,31,1.8);
    stroke('M-14 10L-17 19','#acbfa5',2);
  });
  add('core','torso',2,-33,[-26,-25,52,51],({c,stroke})=>{
    glow(c,0,0,23,'#ad8553',.24);
    c.rotate(.51);
    stroke(ellipse(0,-7,6.4),'#d8bc78',3);
    stroke('M0 0V14H6M0 9H4','#d8bc78',3);
  });
  for (const d of [-1,1]) add(d<0?'eyeL':'eyeR','torso',12+d*19,-59,[-15,-14,31,28],({c,flat,stroke})=>{
    c.rotate(-d * .33);
    flat(ellipse(0,0,10,8),black);
    flat(ellipse(2,0,5,5.6),'#d9b76e');
    stroke('M-1 -3L3 -4','#e5d8b0',2);
  });
  return rig;
}

function worm() {
  const {rig,add} = rigBuilder('worm',193,140);
  for (const [name,x,y,r] of [['tail',-60,-25,.64],['segment',-26,-37,.91],['neck',8,-51,1],['head',47,-68,1]]) {
    add(name,null,x,y,[-44,-52,91,101],({c,paint,flat,stroke,gem})=>{
      c.scale(r,r);
      paint('M-36 11Q-44 -19 -19 -33L-27 -45L-7 -37Q19 -40 32 -22L38 9L25 29L9 37L-9 41L-27 31Z',iron,-41,35,3);
      flat('M-30 12L-14 25L8 23L21 8L23 24L8 35L-11 37Z','#442828');
      paint('M-35 2Q-18 -33 14 -33L25 -26Q-5 -26 -14 -2L-20 15Z',inkStone,-35,16,2);
      stroke('M-32 2L-19 14L-9 -5Q-3 -18 19 -24M-20 18L-7 29L14 26','#af7951',2.1);
      if (name === 'head') {
        flat('M1 3L35 -8L40 9L25 31L8 21Z',black);
        for (let i=0;i<4;i++) flat('M'+(6+i*8)+' '+(3-i*2)+'l7 -2l-1 12Z','#cabd99');
        gem(14,-13,6,'#c97639');
        glow(c,15,-13,21,'#b05628',.6);
      } else gem(-12,1,3,'#ae583a');
    });
  }
  add('jaw','head',9,13,[-12,-19,56,45],({paint,flat})=>{
    paint('M-8 -2L14 5L34 -8L28 10L15 17L-5 12Z',bone,-8,18);
    for(let i=0;i<3;i++) flat('M'+(6+i*9)+' '+(4-i*4)+'l3 -10l4 8Z','#cfc2a1');
  });
  add('antenna','head',0,-29,[-36,-45,79,53],({stroke,c,flat})=>{
    for(const d of [-1,1]){
      const x=d*23+4;
      const a='M0 0Q'+(d*8)+' -28 '+x+' -30';
      stroke(a,black,5);stroke(a,'#ab7749',1.6);
      glow(c,x,-30,13,'#bb7740'); flat(ellipse(x,-30,3.5),'#dabc7c');
    }
  });
  return rig;
}

function wheel({ c, stroke, paint, flat }, r, n, narrow=false) {
  stroke(ellipse(0,0,r),black,12);
  stroke(ellipse(0,0,r),'#6a5138',8);
  stroke(ellipse(0,0,r-3),'#b19663',1.7);
  for (let i=0;i<n;i++) {
    c.save(); c.rotate(i*TAU/n); c.translate(0,-r);
    if (!narrow || i%3===0) paint('M-6 2L-7 -10L5 -10L7 3Z',gold,-11,5,1.8);
    else flat('M-1 -4H1V3H-1Z','#b4996f');
    if (i%3===0) stroke('M-3 5L0 12L3 5','#b89967',1.5);
    c.restore();
  }
}
function eye() {
  const { rig,add }=rigBuilder('eye',226,164);
  for(const d of [-1,1]) add(d===-1?'wingL':'wingR',null,d*39,-90,[-81,-67,162,132],({c,paint,stroke})=>{
    c.scale(d,1);
    paint('M-4 5L27 -32L69 -56L59 -26L69 -31L51 1L56 8L32 23L26 41L16 26L5 38Z',bone,-56,39,3.2);
    paint('M0 10L28 -21L56 -42L32 0L18 17L15 6Z',iron,-34,14,2);
    stroke('M32 -25L21 26M49 -37L32 15M65 -51L37 -22L3 14','#c4b48d',2.8);
  });
  add('torso',null,0,-85,[-57,-57,114,114],({paint})=>paint(ellipse(0,0,51),inkStone,-46,48,3.7));
  add('ring','torso',0,0,[-68,-68,136,136],p=>wheel(p,50,18));
  add('head','torso',0,0,[-53,-40,106,80],({paint,stroke})=>{
    paint('M-46 -3Q-7 -54 46 0Q8 48 -46 -3Z', ['#954940','#baa284','#d2be94','#e0d4b9'],-25,29,3.7);
    stroke('M-43 -6L-29 -7L-19 -3M37 6L25 5L21 11','#9d473b',1.2);
  });
  add('pupil','head',4,0,[-26,-29,52,58],({c,paint,flat})=>{
    paint(ellipse(0,0,17,21),red,-20,19);
    flat('M0 -20Q-13 -1 0 20Q13 2 0 -20Z',black);
    glow(c,-4,-6,10,'#bd6c42',.65); flat(ellipse(-4,-8,3.5),'#fffbd1');
  });
  return rig;
}

function obelisk(){
  const {rig,add}=rigBuilder('elite_obelisk',202,232);
  add('counterRing',null,0,-116,[-96,-96,192,192],p=>wheel(p,79,36,true));
  add('torso',null,0,-116,[-64,-112,128,221],({paint,stroke,flat})=>{
    paint('M0 -106L38 -67L51 37L0 96L-49 40L-36 -66Z',inkStone,-103,81,4);
    flat('M0 -102L37 -65L49 34L0 90Z','#27232b');
    flat('M0 -103L-34 -67L0 -54L35 -66Z','#675d67');
    stroke('M0 -102V-57L-32 -66M0 -53L35 -64M-46 35L0 60L47 33','#a28754',2.4);
    stroke('M-28 -57L-21 -29L-32 -16L-15 -10L-21 12L4 23L-2 40L9 69M-17 -10L11 -24L20 -47L37 -54','#b66e42',2);
    stroke('M-30 -54L-20 -28M8 23L17 15L40 29','#be9d60',1.1);
  });
  add('ring','torso',0,0,[-64,-64,128,128],p=>wheel(p,48,24,true));
  add('head','torso',0,-7,[-41,-44,82,88],({paint,stroke})=>{
    paint('M0 -36L35 4L0 39L-34 4Z',gold,-36,37,3);
    stroke('M0 -26L22 3L0 30L-22 3Z',black,6);
  });
  add('core','head',0,0,[-44,-44,88,88],({gem,c})=>{
    gem(0,0,17,'#b76937'); glow(c,0,0,41,'#c28148',.28);
  });
  for(const d of [-1,1]) add(d<0?'stoneL':'stoneR',null,d*69,-55+d*15,[-30,-38,60,87],({paint,stroke})=>{
    paint('M-9 -26L12 -17L17 4L0 28L-18 4Z',inkStone,-24,25);
    stroke('M-7 -23L-4 1L14 6M-4 1L-16 5','#9e805b',1.5);
    paint('M-20 19L-11 26L-16 41L-24 28Z',iron,17,40,1.5);
  });
  return rig;
}

// The legacy pet uses an independent anchor. Keep the curls and muzzle legible
// even when that DOM box is smaller than a card icon.
function poodle() {
  const {rig,add}=rigBuilder('black_poodle',137,118);
  const coat=['#100e19','#242131','#4e465c','#988198'];
  add('tail',null,-30,-48,[-39,-47,48,56],({stroke,paint})=>{
    stroke('M1 0Q-24 -2 -23 -26',black,10);
    paint(ellipse(-23,-29,13),coat,-43,-19,2);
  });
  for(const d of [-1,1]) add(d<0?'backLeg':'frontLeg',null,d*20-4,-35,[-16,-7,36,45],({paint})=>{
    paint('M-10 -3L7 -1L5 21Q18 21 14 32H-10Z',coat,0,29);
    paint(ellipse(-1,21,12,8),coat,11,29,1.8);
  });
  add('torso',null,-5,-30,[-47,-47,87,59],({paint,stroke})=>{
    paint('M-39 -23Q-37 -39 -24 -32Q-14 -45 1 -36Q22 -46 31 -25Q41 -7 23 5Q14 14 -3 6Q-19 14 -30 2Q-43 4 -39 -23Z',coat,-44,9);
    stroke('M-23 -28Q-11 -35 -9 -26M-17 -17Q-9 -25 -4 -16',coat[2],2.7);
  });
  add('head','torso',27,-36,[-42,-51,87,89],({paint,stroke,flat,gem})=>{
    paint(ellipse(2,-3,28,30),coat,-34,28,3.6);
    paint('M-22 -12Q-38 -33 -20 -37Q-14 -53 3 -41Q20 -51 22 -35Q40 -32 29 -14Q6 -5 -22 -12Z',coat,-46,-10);
    paint('M-22 -19Q-44 -16 -36 3Q-43 20 -22 22Q-10 17 -16 1Z',coat,-18,19);
    paint(ellipse(22,8,17,12),coat,-2,18,1.9);
    flat(ellipse(34,3,7,5),black);
    flat(ellipse(10,-5,5),'#cfaa6c');
    flat(ellipse(12,-5,3),black);
    flat(ellipse(9,-7,1.8),'#fff9dd');
    stroke('M-13 23L14 27','#963c32',7);gem(8,28,4);
  });
  return rig;
}

function specter(id, heroClass, nemesis) {
  const { rig, add } = rigBuilder(id, nemesis ? 211 : 184, 216);
  const cloth = nemesis ? purple : [iron,red,purple,teal][hashKey(id)%4];
  const light = nemesis ? '#8bb19c' : heroClass ? '#c7a360' : '#b76549';
  add('backCape',null,-7,-158,[-84,-29,144,186],({paint,flat,stroke})=>{
    paint('M-27 -10L15 -12L42 95L29 141L14 116L-3 148L-34 130L-47 150L-45 114L-76 133L-55 99L-71 103L-43 36Z',cloth,-17,149,3.5);
    flat('M-27 -8L-44 92L-56 110L-30 96L-19 37L-15 115L13 132L0 22Z','#17171bcc');
    stroke('M-17 3L-49 88L-39 77M-31 101L-35 120',cloth[2],2.5);
  });
  add('rag',null,-36,-129,[-67,-11,87,132],({paint})=>{
    paint('M10 -5Q1 33 -48 52L-38 49L-61 83L-43 73L-49 104Q-36 76 -13 65L-23 66L13 13Z',cloth,-4,94,1.7);
  });
  add('torso',null,-5,-81,[-53,-93,113,165],({paint,stroke,flat})=>{
    paint('M-42 -64L-11 -81L36 -67L23 -15L45 43L17 29L24 62L-7 34L-28 62L-22 27L-45 44L-28 -19Z',cloth,-78,60,3.5);
    flat('M-29 -44L-8 -14L-19 24L1 17L15 40L9 1L30 -43Z',black);
    stroke('M-36 -60L0 -35L31 -59M-25 -29L-3 -6L21 -22M-28 -15L-5 4L17 -11',gold[2],2.7);
  });
  add('head','torso',4,-67,[-48,-63,98,89],({paint,flat,stroke,c})=>{
    paint('M-39 0Q-32 -47 0 -57Q28 -50 35 -8L43 10L8 19L-24 11Z',cloth,-61,8,3.2);
    flat('M-24 -6L5 -40L28 -10L19 11L2 17Z',black);
    stroke('M-29 -6L4 -44L31 -12',gold[2],2);
    flat('M-10 -16L4 -11L6 -6L-6 -10ZM10 -10L23 -17L20 -10L11 -6Z',light);
    glow(c,7,-12,23,light,.33);
  });
  add('backArm','torso',29,-47,[-16,-14,48,72],({paint,stroke})=>{
    paint('M-11 -8L14 0L26 32L13 52L-3 47L-8 22Z',cloth,-11,47);
    stroke('M2 42L19 46M7 38L22 40',bone[2],3);
  });
  add('frontArm','torso',-30,-47,[-25,-19,75,85],({paint,stroke})=>{
    paint('M-17 -7L6 -13L13 26L39 33L35 51L-11 44L-19 21Z',cloth,-14,51);
    stroke('M12 27L9 44M22 30L18 47M32 34L27 47',gold[2],2.4);
  });
  if (nemesis) add('weapon','frontArm',36,43,[-80,-151,188,215],({paint,stroke,gem,c})=>{
    stroke('M-27 55L66 -131',black,11);
    stroke('M-27 55L66 -131','#866872',6);
    stroke('M-29 54L64 -132','#ae9467',1.5);
    paint('M96 -141L72 -106Q-17 -145 -71 -38Q-48 -143 53 -137L69 -147L72 -132Z',iron,-145,-73,3);
    stroke('M68 -108Q-12 -142 -68 -43',light,2);
    gem(61,-123,10,light); glow(c,61,-123,26,light,.4);
  });
  else add('weapon','frontArm',34,45,[-34,-126,69,162],sword,.62);
  add('core','torso',4,-38,[-39,-41,78,80],({gem,c,flat})=>{
    flat('M-9 7Q-17 -8 -1 -28L0 -8L11 -20L11 5Z',light+'a0');
    gem(0,0,9,light); glow(c,0,0,36,light,.27);
  });
  return rig;
}

export function createFallbackRig(artKey, isHero = false) {
  return specter(String(artKey || 'unknown'), isHero, false);
}

const factories = new Map([
  ['des_hero', hero],
  ['tdes_hero', fortress],
  ['aes_hero', matrixMage],
  ['rsa_hero', courier],
  ['black_poodle', poodle],
  ['slime_blue', slime],
  ['slime_green', acidSlime],
  ['worm', worm],
  ['eye', eye],
  ['leech', leech],
  ['golem', golem],
  ['verify_golem', verifier],
  ['phantom', phantom],
  ['wraith', lanternWraith],
  ['hound', hound],
  ['sentry', sentry],
  ['elite_obelisk', obelisk],
  ['elite_nemesis', () => specter('elite_nemesis', false, true)],
  ['boss_colossus', bossColossus],
  ['boss_mitm', bossMitm],
  ['boss_ddos', bossDdos],
  ['boss_inquisitor', bossInquisitor],
  ['boss_automaton', bossAutomaton],
]);
const HERO_ID_TO_RIG = Object.freeze({
  des: 'des_hero',
  '3des': 'tdes_hero',
  tdes: 'tdes_hero',
  aes: 'aes_hero',
  rsa: 'rsa_hero',
});
const cache = new Map();
export function createPhase0Rig(artKey, isHero = false) {
  const raw = String(artKey || 'unknown');
  const id = HERO_ID_TO_RIG[raw.toLowerCase()] || raw;
  const key = (isHero ? 'ally:' : 'foe:') + id;
  if (!cache.has(key)) {
    if (cache.size >= 36) cache.delete(cache.keys().next().value);
    cache.set(key, factories.get(id)?.() ?? createFallbackRig(id, isHero));
  }
  return cache.get(key);
}


function fortress(){
  // Faithful 2D articulated rig of original 3DES 堡壘:
  // geometric triple-banded royal-violet heavy armor + iconic pentagonal visor-slit helm
  // (glowing pink-violet slit, NO medieval hood) + massive crystal-ring paladin shield!
  const {rig,add}=rigBuilder('tdes_hero',198,198);
  const vBody = ['#190d2e','#461d7d','#7330ba','#a977e0'];
  const vSteel = ['#1d1844','#4a248f','#7848c4','#c7b6f7'];
  add('backCape',null,-28,-132,[-42,-12,68,128],({paint})=>{
    paint('M12 -4C-12 24 -18 72 -14 106L18 94L26 48Z',vBody,-4,106,3);
  });
  add('backLeg',null,-16,-64,[-22,-8,44,68],({paint,stroke})=>{
    paint('M-10 -4L10 -4L8 56L-16 56Z',vSteel,-4,56,2.8);
    stroke('M-10 12H8M-12 36H8','#9d6ae0',1.8);
  });
  add('frontLeg',null,14,-64,[-22,-8,44,68],({paint,stroke})=>{
    paint('M-10 -4L10 -4L16 56L-8 56Z',vSteel,-4,56,2.8);
    stroke('M-8 12H10M-8 36H12','#9d6ae0',1.8);
  });
  add('torso',null,-4,-72,[-48,-72,96,90],({paint,stroke})=>{
    paint('M-40 -62L40 -62L30 8L-30 8Z',vBody,-62,8,3.6);
    // Triple E-D-E horizontal bands
    stroke('M-30 -44H30M-26 -26H26M-21 -8H21','#d8b4fe',2.4);
  });
  add('head','torso',0,-64,[-34,-54,68,62],({paint,flat,stroke,c})=>{
    // Iconic pentagonal heavy helm with horizontal pink-violet visor slit
    paint('M-26 -36L0 -50L26 -36L24 2L-24 2Z',vSteel,-50,2,3.4);
    stroke('M0 -48V0','#e9d5ff',1.8);
    flat('M-18 -22H18V-11H-18Z','#140726');
    glow(c,0,-16,18,'#f0abfc',.35);
    flat('M-14 -19H14V-14H-14Z','#f0abfc');
    stroke('M-10 -16.5H10','#fdf4ff',1.3);
  });
  add('shoulder','torso',-36,-54,[-24,-24,52,52],({paint})=>{
    paint('M-18 4C-12 -18 14 -18 22 4L6 28L-16 20Z',vSteel,-18,28,3);
  });
  add('frontArm','torso',28,-46,[-16,-16,42,48],({paint})=>{
    paint('M-8 -8L16 -6L20 26L-4 28Z',vBody,-8,28,2.6);
  });
  add('weapon','frontArm',20,16,[-44,-66,86,132],({paint,flat,stroke,c})=>{
    // Iconic massive crystal-ring violet paladin shield
    paint('M-26 -52L32 -40L26 32L-4 54L-32 28Z',vSteel,-52,54,3.8);
    stroke('M-20 -44L24 -34L19 27L-4 44L-25 23Z','#e9d5ff',2.2);
    glow(c,-2,-2,26,'#f0abfc',.32);
    line(c,ellipse(-2,-2,15,15),'#f0abfc',2.8);
    flat('M-2 -14L8 -2L-2 10L-12 -2Z','#fae8ff');
    line(c,'M-2 -14L8 -2L-2 10L-12 -2Z','#2e1065',1.5);
  },0);
  return rig;
}

function matrixMage(){
  // Faithful 2D articulated rig of original AES-256 矩陣師:
  // iconic large geometric cyan-obsidian DIAMOND CRYSTAL MASK (no face, no wizard book!) +
  // flowing cerulean star-matrix robe + floating 4x4 arcane crystal matrix grid!
  const {rig,add}=rigBuilder('aes_hero',204,198);
  const aesRobe = ['#061b2c','#0c4669','#1283b8','#67c5f0'];
  const aesMask = ['#081220','#0c3b5e','#0e7db8','#bae6fd'];
  add('backCape',null,-8,-126,[-48,-8,96,128],({paint})=>{
    paint('M-26 -2L26 -2L44 114L18 104L0 118L-18 104L-44 114Z',aesRobe,-2,118,3.2);
  });
  add('torso',null,-8,-72,[-52,-68,104,142],({paint,flat,stroke})=>{
    paint('M-26 -58L26 -58L46 62L20 52L0 68L-20 52L-46 62Z',aesRobe,-58,68,3.4);
    flat('M-24 -54L-44 -14L-22 -18Z','#085885');
    flat('M24 -54L44 -14L22 -18Z','#085885');
    stroke('M-26 -54L-44 -14L-22 -18ZM26 -54L44 -14L22 -18Z','#38bdf8',2);
    stroke('M-12 -52L-2 54M12 -52L2 54','#7dd3fc',1.8);
  });
  add('head','torso',0,-76,[-42,-44,84,88],({paint,flat,stroke,c})=>{
    // Signature large geometric diamond prism mask with glowing pale-cyan center eye
    glow(c,0,0,34,'#38bdf8',.24);
    paint('M0 -36L34 0L0 36L-34 0Z',aesMask,-36,36,3.4);
    stroke('M0 -36L34 0L0 36L-34 0Z','#5cc9f5',2.6);
    paint('M0 -22L20 0L0 22L-20 0Z',aesRobe,-22,22,2.2);
    stroke('M0 -22L20 0L0 22L-20 0Z','#bae6fd',1.6);
    flat(ellipse(0,0,9,9),'#e0f2fe');
    flat(ellipse(0,0,4,4),'#ffffff');
  });
  // Floating 4x4 arcane cipher matrix hovering beside the mage (replaces RPG book!)
  add('core','torso',56,-52,[-36,-38,72,76],({flat,stroke,c})=>{
    glow(c,0,0,34,'#38bdf8',.28);
    flat('M0 -30L28 -14L28 16L0 32L-28 16L-28 -14Z','rgba(14,165,233,0.22)');
    stroke('M0 -30L28 -14L28 16L0 32L-28 16L-28 -14Z','#7dd3fc',2.2);
    flat('M-18 -18H18V18H-18Z','rgba(8,40,64,0.92)');
    stroke('M-18 -18H18V18H-18Z','#38bdf8',2.2);
    stroke('M-6 -18V18M6 -18V18M-18 -6H18M-18 6H18','#7dd3fc',1.6);
    flat('M-5 -5H5V5H-5Z','#e0f2fe');
  });
  add('ring','core',0,0,[-42,-42,84,84],({c})=>{
    c.strokeStyle='rgba(125,211,252,0.55)';
    c.lineWidth=1.8;
    c.setLineDash([7,6]);
    c.beginPath();c.ellipse(0,0,34,34,0,0,TAU);c.stroke();
    c.setLineDash([]);
  });
  return rig;
}

function courier(){
  // Faithful 2D articulated rig of original RSA 密鑰使 (`rsaFigure()`):
  // rotating antique-gold astrolabe halo + symmetrical ivory-gold seraphic wings +
  // ivory-gold crown & midnight-plum mask with crimson diamond gem +
  // ivory & burgundy ceremonial robe + floating golden Key & sealed Envelope emblems!
  const {rig,add}=rigBuilder('rsa_hero',208,204);
  const rsaIvory = ['#9e7741','#d6b072','#f5e1b5','#fff6d9'];
  const rsaPlum = ['#1d1022','#421d33','#632b46','#8f4863'];
  const rsaCrimson = ['#591722','#9e2c3c','#cc4450','#eba088'];
  add('ring',null,0,-128,[-66,-66,132,132],({c})=>{
    c.fillStyle='rgba(102,80,66,0.22)';
    c.beginPath();c.ellipse(0,0,58,58,0,0,TAU);c.fill();
    c.strokeStyle='#e8c476';c.lineWidth=2;
    c.beginPath();c.ellipse(0,0,58,58,0,0,TAU);c.stroke();
    c.setLineDash([3,7]);c.strokeStyle='#d6a85c';c.lineWidth=1.8;
    c.beginPath();c.ellipse(0,0,51,51,0,0,TAU);c.stroke();
    c.setLineDash([]);
  });
  for(const d of [-1,1]){
    add(d<0?'wingL':'wingR',null,d*10,-114,[-92,-96,184,132],({c,paint,flat})=>{
      c.scale(d,1);
      paint('M4 18L78 -78L72 -34L54 -22L68 -26L60 -6L44 2L54 2L26 26Z',rsaIvory,-78,26,2.4);
      flat('M12 10L68 -54L50 -20L32 4L48 -2L28 18Z','#cca060');
    });
  }
  add('backCape',null,0,-116,[-74,-12,148,118],({paint,flat})=>{
    paint('M-4 -4Q-56 26 -68 96L-8 88L8 88L68 96Q56 26 4 -4Z',rsaPlum,-4,96,2.8);
    flat('M-12 -2L-38 24L-54 66L-28 56ZM12 -2L38 24L54 66L28 56Z','#f7e0ae');
  });
  add('torso',null,0,-76,[-56,-62,112,138],({paint,flat,stroke})=>{
    paint('M-34 -50L0 -34L34 -50L26 -8L50 54L4 64L-50 54L-26 -8Z',rsaIvory,-50,64,3);
    paint('M-30 -48L0 -26L30 -48L0 42Z',rsaPlum,-48,42,3);
    stroke('M-30 -48L0 -26L30 -48L0 42Z','#d9a85d',2.6);
    paint('M0 -34L11 -20L0 -4L-11 -20Z',rsaCrimson,-34,-4,2.4);
    stroke('M0 -34L11 -20L0 -4L-11 -20Z','#f7d478',1.8);
  });
  add('head','torso',0,-66,[-42,-58,84,74],({paint,flat,stroke})=>{
    paint('M-32 6L-36 -20L-22 -44L0 -56L24 -42L38 -8L28 12L0 32Z',rsaIvory,-56,32,2.8);
    flat('M0 -54L24 -40L35 -10L4 -30L-34 -18Z','#e0b770');
    paint('M-30 -12L2 -28L28 -12L23 6L2 24L-22 7Z',rsaPlum,-28,24,3);
    stroke('M-30 -12L2 -28L28 -12L23 6L2 24L-22 7Z','#a47446',2.6);
    flat('M-22 -10L-5 -5L-9 0L-20 -4ZM22 -10L5 -5L9 0L20 -4Z','#fff2a0');
    paint('M0 -46L7 -32L0 -19L-7 -32Z',rsaCrimson,-46,-19,1.8);
    stroke('M0 -46L7 -32L0 -19L-7 -32Z','#fae28e',1.5);
  });
  // Floating golden Key emblem (right) & sealed Cipher Envelope (left)
  add('stoneR','torso',56,-18,[-26,-26,52,52],({c,paint,stroke})=>{
    c.rotate(.72);
    paint(ellipse(-8,0,9,9),rsaIvory,-9,9,2.2);
    stroke('M1 0H20M12 0V7M18 0V6','#f2c05e',3.4);
  });
  add('stoneL','torso',-54,-14,[-24,-18,48,36],({c,paint,stroke,flat})=>{
    c.rotate(-.32);
    paint('M-16 -10H16V10H-16Z',rsaIvory,-10,10,2.2);
    stroke('M-15 -9L0 2L15 -9','#996233',2);
    flat(ellipse(0,2,3.5,3.5),'#cc4450');
  });
  return rig;
}

const acid=['#29351f','#475a2f','#788c44','#afbb78'];
const rust=['#38201f','#582d24','#8c4331','#bd754d'];
function acidSlime(){
  const {rig,add}=rigBuilder('slime_green',171,124);
  add('torso',null,0,-4,[-85,-110,170,118],({paint,flat,stroke})=>{
    paint('M-78 -12Q-76 -26 -58 -29Q-49 -42 -41 -63Q-21 -100 6 -86Q25 -109 43 -78Q47 -65 46 -52Q66 -48 62 -24Q91 -12 75 -4Q55 5 34 -3Q6 3 -21 -2Q-70 4 -78 -12Z',acid,-91,-6,3.7);
    flat('M-70 -13Q-41 -20 -31 -56Q-13 -26 18 -34Q43 -37 45 -53Q60 -44 54 -28L68 -12Q30 -4 5 -14L-33 -9Z','#41512c');
    flat('M-45 -46Q-28 -91 0 -82L-21 -68L-26 -53Z','#a2ac68');
    stroke('M-62 -12L-32 -15M19 -81Q32 -91 37 -74','#b4b779',3);
    for(const [x,y,r] of [[-12,-70,6],[30,-68,4],[48,-31,3],[-52,-21,5],[22,-18,3]])paint(ellipse(x,y,r),acid,y-r,y+r,1.5);
  });
  add('drip','torso',43,-46,[-9,-9,38,53],({paint,flat})=>{
    paint('M-5 -4Q17 -5 23 13Q27 39 15 35Q10 33 11 20L4 16Z',acid,-5,36,2.1);
    flat(ellipse(17,27,2,4),'#bbbc7b');
  });
  add('core','torso',-17,-31,[-26,-23,52,49],({paint,flat,stroke})=>{
    paint('M-15 -10L-4 -16L10 -13L17 1L10 7L10 14H-5L-6 9L-15 6Z',bone,-15,14,2.5);
    flat(ellipse(-6,0,5),black);flat(ellipse(8,-3,4),black);
    stroke('M-1 10V14M5 9V14',black,2);
  },-.3);
  for(const d of [-1,1])add(d<0?'eyeL':'eyeR','torso',10+d*18,-54,[-14,-12,28,25],({c,flat})=>{
    c.rotate(-d*.42);flat(ellipse(0,0,12,7),black);
    flat(ellipse(3,0,5,4),'#e1bd62');flat(ellipse(5,-1,2,4),black);
  });
  add('stoneL','torso',-20,-97,[-16,-17,31,31],({paint})=>paint(ellipse(0,0,9),acid,-8,9,2.3));
  add('stoneR','torso',3,-105,[-9,-9,18,18],({paint})=>paint(ellipse(0,0,5),acid,-4,5,1.8));
  return rig;
}

function leech(){
  const {rig,add}=rigBuilder('leech',201,157);
  add('tail',null,-53,-24,[-48,-45,77,69],({paint,stroke})=>{
    paint('M19 -13Q-24 4 -37 -37Q-42 -15 -31 7Q-15 24 14 18Z',red,-32,18,3.2);
    stroke('M-26 -11L-34 0M-18 -6L-24 11M-7 -4L-10 17','#a96852',2.8);
  });
  add('segment',null,-20,-40,[-49,-49,89,92],({paint,stroke,flat})=>{
    paint('M-41 31Q-19 27 -30 -8Q-26 -35 8 -40L31 -17Q6 -6 16 18Q22 44 -41 31Z',rust,-35,36,3.7);
    flat('M-28 2L-11 -14L-5 -2L8 -10L10 16L-3 25L-23 22Z','#522323');
    stroke('M-16 -28L12 -13M-25 -12L4 1M-24 3L10 13M-28 18L6 27',black,3);
  });
  add('neck',null,2,-79,[-43,-49,80,82],({paint,stroke})=>{
    paint('M-35 18Q-37 -31 -9 -41Q11 -50 30 -27L20 10L2 29Z',red,-40,27,3.5);
    stroke('M-32 -7L10 11M-26 -21L21 -3M-11 -36L28 -18','#ab6351',3.2);
  });
  add('head',null,39,-99,[-55,-52,104,102],({paint,stroke,flat})=>{
    paint('M-48 -12L-21 -43L12 -47L40 -27L41 4L24 36L-9 42L-37 25Z',rust,-47,41,3.7);
    flat(ellipse(11,1,31,38),'#291414');
    stroke('M-17 -9Q-2 -44 24 -30L37 -16M-24 -26L-34 -2','#c08364',3.2);
    for(let i=0;i<5;i++)flat(ellipse(-25+i*7,-20-i*4,2.5),'#d39a63');
  });
  add('ring','head',11,0,[-38,-38,76,76],({c,paint})=>{
    for(let i=0;i<11;i++){
      c.rotate(TAU/11);
      paint('M-6 -27L5 -29L1 -14Z',bone,-28,-15,1.4);
    }
  });
  add('jaw','head',-18,16,[-20,-18,85,60],({paint,flat})=>{
    paint('M-13 -6L20 12L44 4L58 -12L51 14L31 26L6 26L-12 16Z',red,-8,21,3);
    flat('M9 5L14 -8L22 11L28 12L36 -6L41 5Z','#cab994');
  });
  return rig;
}

// Granite fists and slabs share a construction, but the verifier has a
// different stance, a hanging metal seal, and a pivoted balance mechanism.
function rockyArm(add,d,metal=false){
  const tone=metal?gold:rock;
  add(d<0?'frontArm':'backArm','torso',d*44,-42,[-50,-37,100,128],({c,paint,flat,stroke})=>{
    c.scale(d,1);
    paint('M-20 -16L16 -29L37 -5L29 27L6 34L-15 9Z',tone,-26,26,3.5);
    paint('M7 24L34 21L44 47L36 72L12 81L-12 62L-6 38Z',metal?iron:rock,20,75,3.8);
    flat('M12 27L28 26L36 42L22 34L1 42Z',metal?'#8a7659':'#85836b');
    stroke('M-4 48L21 57L40 47M1 52L0 67M11 56L12 77M23 57L25 72',black,2.6);
    if(metal)stroke('M-7 42L12 47L40 39M-6 48L12 53L41 45','#a68b58',3);
    else{
      flat('M-18 -14L14 -30L34 -10L29 1L16 -7L11 1L0 -6L-7 5Z','#59623e');
      stroke('M-9 -14L6 -20M9 -19L18 -16','#999a61',3);
      stroke('M18 1L5 9L10 18L3 24M8 11L22 13',black,2);
    }
  },d*.07);
}
function golem(){
  const {rig,add}=rigBuilder('golem',206,179);
  for(const d of [-1,1])add(d<0?'backLeg':'frontLeg',null,d*26,-45,[-30,-22,64,72],({paint,stroke})=>{
    paint('M-21 -14L13 -13L22 9L17 22L30 32L24 42L-21 42L-23 18Z',rock,-16,40,3.6);
    stroke('M-20 20L4 15L19 22M1 27L6 40',black,2.8);
  });
  add('torso',null,0,-65,[-64,-88,124,112],({paint,flat,stroke})=>{
    paint('M-53 -55L-40 -76L19 -80L53 -57L44 -15L16 14L-21 11L-45 -14Z',rock,-80,10,4.3);
    flat('M-44 -50L-16 -62L26 -56L36 -31L13 -6L-21 -17Z','#3d443e');
    flat('M-47 -62L-38 -74L13 -80L35 -70L16 -62L6 -52L-16 -62L-29 -50Z','#68704a');
    stroke('M-18 -49L-3 -36L-13 -19L4 -6L-2 9M-6 -32L15 -32L31 -45',black,3.6);
  });
  rockyArm(add,1);
  add('head','torso',9,-68,[-42,-45,87,76],({paint,flat,stroke})=>{
    paint('M-34 -18L-17 -37L13 -33L34 -25L37 2L25 19L-14 22L-30 10Z',rock,-38,21,3.7);
    flat('M-35 -17L-15 -39L15 -34L28 -29L17 -19L10 -23L4 -15L1 -21L-21 -19L-25 -3Z','#646f40');
    flat('M-15 -7L31 -13L27 1L-8 5Z',black);
    flat('M-8 -5L4 -3L6 1L-7 0ZM16 -5L27 -10L25 -4L16 -1Z','#d2b176');
    stroke('M-13 12L26 9M-19 -14L-9 -20L-12 -28',black,2.7);
  });
  rockyArm(add,-1);
  add('core','torso',7,-26,[-17,-22,36,44],({gem})=>gem(0,0,9,'#89954c'));
  return rig;
}
function verifier(){
  const {rig,add}=rigBuilder('verify_golem',206,196);
  for(const d of [-1,1])add(d<0?'backLeg':'frontLeg',null,d*23,-54,[-29,-16,60,74],({paint,stroke})=>{
    paint('M-17 -11H18L16 24L25 44L24 52H-22L-18 24Z',iron,-10,47,3.7);
    stroke('M-17 20H17M-20 37H21','#907348',5);
  });
  add('torso',null,0,-77,[-59,-86,118,125],({paint,flat,stroke})=>{
    paint('M-48 -57L-27 -80H26L47 -64L36 3L9 27L-33 9Z',gold,-72,20,4);
    flat('M-44 -50L-2 -64L42 -50L27 1L7 17L-22 4Z','#34413d');
    stroke('M-26 -5L7 17L28 0M-21 4L6 25L25 8','#9d824f',3);
  });
  rockyArm(add,1,true);
  add('head','torso',1,-72,[-37,-47,76,67],({paint,stroke,flat})=>{
    paint('M-30 -35L0 -40L30 -35L32 -12L21 12L-19 13L-30 -12Z',gold,-37,12,3.5);
    flat('M-26 -23L26 -26L19 -6L-15 -2Z',black);
    stroke('M-12 -16H20M-8 4H18','#91a98e',3.5);
    stroke('M-26 -30L21 -32','#c0a36e',2);
  });
  add('ring','torso',3,-27,[-44,-44,88,88],p=>wheel(p,29,12,true));
  add('core','torso',3,-27,[-26,-26,52,52],({paint,stroke})=>{
    paint(ellipse(0,0,19),jade,-19,19,3);
    stroke('M-13 0L-4 9L14 -11','#d0c493',5);
  });
  rockyArm(add,-1,true);
  return rig;
}

function phantom(){
  const {rig,add}=rigBuilder('phantom',196,193);
  add('backCape',null,-20,-124,[-77,-48,101,155],({paint,flat,stroke})=>{
    paint('M13 -27Q-31 -52 -65 -10L-33 -17Q-67 9 -68 59L-51 48L-67 87L-19 49L-34 98L11 53Z',inkStone,-28,83,3);
    flat('M-19 -13L-45 24L-52 55L-23 31Z','#2e2a32');
    stroke('M-19 -21L-37 -10M-36 12L-56 35','#80727c',2);
  });
  add('torso',null,-1,-99,[-60,-50,116,136],({paint,flat,stroke})=>{
    paint('M-36 -33L-4 -43L38 -18L23 12Q7 46 -45 75L-28 47L-53 56L-24 17Z',robe,-36,68,3.4);
    flat('M-19 -21L17 -12L12 14L-18 41L-4 9Z','#171c21');
    stroke('M-26 -23L3 -8L26 -12M-23 -9L-3 5L15 1','#77827b',2);
  });
  add('rag','torso',-5,5,[-22,-11,69,92],({paint,stroke})=>{
    paint('M-6 -4Q-11 25 12 32L3 22Q24 34 -13 67Q37 47 32 22L38 28L22 -2Z',robe,-4,66,2.5);
    stroke('M8 6L22 25L17 37','#899891',2.3);
  });
  add('head','torso',14,-36,[-48,-56,87,81],({paint,flat,stroke})=>{
    paint('M-40 -18L-21 -41L4 -51L29 -28L31 0L3 19L-32 0Z',inkStone,-50,18,3.6);
    paint('M-17 -27L5 -39L27 -25L25 -5L9 15L-11 2Z',bone,-36,12,2.8);
    flat('M-12 -21L6 -14L8 -8L-8 -12ZM14 -14L24 -21L20 -11L13 -9Z',black);
    stroke('M7 -35L5 -25L12 -20L8 -11L12 -2L8 12','#413430',2.3);
  });
  for(const d of [-1,1])add(d<0?'frontArm':'backArm','torso',d*31,-16,[-29,-28,78,89],({c,paint,stroke,flat})=>{
    c.scale(d,1);
    paint('M-15 -10L9 -17L25 -2L30 18L17 8L22 51L7 36L-4 52L-11 21Z',inkStone,-14,47,2.8);
    flat('M17 11L26 11L42 24L36 35L32 23L28 35Z','#a9a591');
    stroke('M19 10L22 26L17 22',black,2.4);
  });
  return rig;
}
function lanternWraith(){
  const {rig,add}=rigBuilder('wraith',201,218);
  add('backCape',null,-21,-154,[-70,-31,105,179],({paint,flat})=>{
    paint('M-10 -22L23 2Q-3 54 -8 113L-50 138L-31 105L-63 115L-44 81L-54 60L-39 43Z',pine,-22,112,3.5);
    flat('M-17 -7L-36 35L-35 77L-22 61L-35 104L-13 91Z','#111c1b');
  });
  add('torso',null,-12,-85,[-57,-80,109,158],({paint,stroke,flat})=>{
    paint('M-40 -49L-16 -72L18 -65L36 -49L14 -4L42 61L20 49L14 69L-8 51L-32 68L-19 26L-51 50L-32 -6Z',pine,-72,59,3.6);
    flat('M-27 -35L-9 21L-23 40L-4 29L9 48L4 -19Z','#15201d');
    stroke('M-31 -55L-2 -11L26 -43M-10 -13L-2 17L14 41','#8b7e58',2.6);
  });
  add('head','torso',6,-68,[-46,-57,88,82],({paint,stroke,flat})=>{
    paint('M-39 -17L-17 -47L17 -52L34 -18L31 7L-7 16L-40 5Z',robe,-48,13,3.5);
    flat('M-23 -9L12 -35L25 -15L16 5L0 13Z',black);
    stroke('M-26 -8L10 -40L32 -20','#88907c',2);
    flat(ellipse(2,-11,3,5),'#a0b79b');flat(ellipse(15,-15,3,5),'#a0b79b');
  });
  add('rag','torso',-21,-42,[-39,-14,53,126],({paint})=>{
    paint('M-9 -8L7 -4L-8 39L-10 92L-19 83L-31 102L-21 27Z',robe,-6,92,2.6);
  });
  add('frontArm','torso',-14,-42,[-25,-24,112,78],({paint,stroke,flat})=>{
    paint('M-16 -14L11 -8L27 17L57 7L59 28L22 42L-16 31Z',pine,-13,41,3);
    flat('M15 17L57 6L42 17L18 25Z','#586350');
    paint('M53 9L70 -1L80 6L79 19L71 13L56 22Z',bone,0,20,2.3);
    stroke('M58 6L62 20M67 5L71 13',black,2);
  });
  add('antenna','frontArm',76,10,[-32,-5,65,97],({paint,stroke,flat})=>{
    stroke('M0 0V24L-18 39H19L0 24',black,5);
    paint('M-22 34L0 20L20 34L15 71L0 81L-15 71Z',gold,26,72,3.2);
    flat('M-14 39H13L10 65H-10Z','#617b60');
    flat('M0 64Q-10 57 -3 48L1 53L5 39Q13 61 0 64Z','#d8ce8b');
    stroke('M-19 36H17M-15 68H15M-6 37L-5 67M7 37L5 67',black,2.7);
  });
  return rig;
}

function hound(){
  const {rig,add}=rigBuilder('hound',239,151);
  add('tail',null,-58,-63,[-60,-65,69,79],({paint,flat})=>{
    paint('M5 10Q-47 5 -48 -44L-54 -59L-33 -46L-37 -57L-16 -29L-29 -32Q-22 -11 5 -12Z',iron,-54,5,3);
    flat('M-43 -44L-30 -33L-37 -34L-30 -15Z','#707472');
  });
  for(const d of [-1,1])add(d<0?'backLeg':'frontLeg',null,d*42,-64,[-38,-27,78,96],({c,paint,stroke,flat})=>{
    c.transform(1,0,d*.15,1,0,0);
    paint(d<0?'M-17 -16L10 -5L16 16L-9 32L-4 48L8 53L10 62H-19L-27 29L-18 14Z':
      'M-16 -14L16 -20L24 4L6 30L9 47L24 53L25 62H-6L-12 29Z',iron,-16,59,3.4);
    stroke('M-14 19L5 24M-6 44L8 42','#83694a',3.4);
    for(let i=0;i<3;i++)flat(`M${(d<0?-8:7)+i*6} 61l1 -6l4 6Z`,'#c3b897');
  });
  add('torso',null,-5,-68,[-77,-55,141,82],({paint,flat,stroke})=>{
    paint('M-67 -5L-52 -28L-24 -30L-12 -23L20 -43L54 -37L56 7L31 20L-16 11L-38 19Z',iron,-41,14,3.6);
    flat('M-62 -5L-32 -19L11 -16L24 -34L53 -29L36 -7L9 -2L-8 -6Z','#626865');
    stroke('M-31 -24L-22 8M-16 -19L-5 10M-4 -21L10 10',black,3.2);
  });
  add('neck','torso',37,-19,[-41,-55,84,88],({paint,stroke})=>{
    paint('M-27 22L-33 -12L-15 -9L-23 -39L-5 -30L-6 -50L32 -26L34 12L9 28Z',iron,-45,20,3.3);
    stroke('M6 -33L22 22',red[2],10);stroke('M9 -34L25 18',gold[2],2);
  });
  add('head','neck',33,-9,[-36,-48,86,86],({paint,flat,stroke})=>{
    paint('M-28 -4L-28 -43L-7 -27L12 -31L24 -12L44 -6L42 7L27 14L-3 19L-23 10Z',iron,-38,15,3.6);
    flat('M-23 -35L-19 -12L-9 -22ZM-12 -12L17 -21L20 -12L4 -3Z',black);
    flat('M-2 -11L14 -16L9 -9Z','#d99b5a');
    flat('M33 -7L44 -6L41 1L34 2Z',black);
    stroke('M-8 -16L17 -24M22 -7L30 -4','#7e8381',2.5);
    flat('M5 7L42 4L36 22L28 12L12 21Z','#cdc2a5');
  });
  add('jaw','head',-4,10,[-10,-7,59,34],({paint,flat})=>{
    paint('M-6 -2L15 7L44 1L38 14L9 21Z',iron,0,18,3);
    flat('M16 5L21 -5L23 6L29 5L34 -2L33 11Z','#bfb496');
  });
  return rig;
}

function sentry(){
  const {rig,add}=rigBuilder('sentry',181,192);
  add('counterRing',null,0,-99,[-83,-83,166,166],p=>wheel(p,66,18,true));
  add('torso',null,0,-98,[-60,-92,120,184],({paint,flat,stroke})=>{
    paint('M0 -85L54 -4L0 82L-52 -2Z',gold,-80,79,4.3);
    flat('M0 -80L1 76L50 -4Z','#5b4c37');
    flat('M0 -62L40 -4L-1 17L-36 -4Z','#2b3937');
    stroke('M-42 8L0 30L44 6M-31 27L0 46L32 25','#af9768',3);
  });
  for(const d of [-1,1])add(d<0?'wingL':'wingR','torso',d*39,-8,[-42,-60,83,125],({c,paint,stroke})=>{
    c.scale(d,1);
    paint('M0 -9L22 -51L36 -13L19 44L-4 58L11 9Z',gold,-51,48,3.2);
    stroke('M21 -31L24 -5L14 26','#5f8474',4);
  });
  add('head','torso',0,-10,[-38,-32,76,67],({paint,stroke})=>{
    paint('M-32 0L0 -24L32 -1L0 24Z',iron,-23,25,3);
    stroke('M-26 -1L0 -17L27 -1L0 16Z','#ab925f',3);
  });
  add('pupil','head',0,0,[-20,-21,40,42],({gem})=>gem(0,0,10,'#89a88b'));
  return rig;
}

function bossColossus() {
  const { rig, add } = rigBuilder('boss_colossus', 248, 246);
  add('legs', null, 0, -48, [-84, -46, 168, 96], ({ paint, flat, stroke }) => {
    paint('M-64 -34L-24 -38L-16 38L-72 44Z', iron, -38, 44, 4.4);
    paint('M22 -38L64 -32L74 44L16 38Z', iron, -38, 44, 4.4);
    flat('M-60 -6L-20 -10L-18 8L-64 12Z', '#191d20');
    flat('M20 -10L62 -6L66 12L18 8Z', '#191d20');
    stroke('M-52 -24L-28 -26M28 -26L52 -24', '#8d7a56', 2.6);
  });
  add('backArm', 'torso', -66, -34, [-54, -26, 86, 134], ({ paint, stroke }) => {
    paint('M-22 -14L18 -18L26 62L-8 96L-44 68Z', iron, -18, 96, 4);
    stroke('M-24 20L18 14M-28 52L14 48', '#8d7a56', 2.4);
  });
  add('torso', null, 0, -118, [-88, -82, 176, 152], ({ paint, flat, stroke }) => {
    paint('M-76 -66L-32 -76L32 -76L76 -66L66 28L38 62L-38 62L-66 28Z', iron, -76, 62, 4.8);
    flat('M-54 -48L54 -48L44 26L0 48L-44 26Z', '#1b2024');
    paint('M-74 -58L-34 -74L-26 -28L-66 -18Z', rock, -74, -18, 3.4);
    paint('M34 -74L74 -58L66 -18L26 -28Z', rock, -74, -18, 3.4);
    stroke('M-34 -42L0 -10L34 -42M-42 18L0 42L42 18', '#987c4c', 3);
  });
  add('core', 'torso', 0, -6, [-36, -36, 72, 72], ({ paint, gem, c }) => {
    paint('M0 -28L26 0L0 28L-26 0Z', rust, -28, 28, 3.2);
    gem(0, 0, 12, '#c97e48');
    glow(c, 0, 0, 32, '#a85a32', 0.25);
  });
  add('head', 'torso', 0, -76, [-42, -46, 84, 72], ({ paint, flat, stroke }) => {
    paint('M-32 -34L0 -42L32 -34L26 18L-26 18Z', iron, -42, 18, 4);
    flat('M-20 -12H20V-2H-20Z', '#141010');
    flat('M-14 -10H-4V-4H-14ZM4 -10H14V-4H4Z', '#b85b3a');
    stroke('M-24 -26L0 -32L24 -26', '#9e8253', 2.4);
  });
  add('frontArm', 'torso', 66, -34, [-32, -30, 88, 140], ({ paint, stroke }) => {
    paint('M-18 -18L24 -14L44 68L10 98L-24 62Z', iron, -18, 98, 4.2);
    paint('M-22 52L46 48L40 94L-14 96Z', gold, 48, 96, 3.2);
    stroke('M-10 68H34M-8 82H30', '#141010', 2.4);
  });
  return rig;
}

function bossMitm() {
  const { rig, add } = rigBuilder('boss_mitm', 228, 232);
  add('backCape', null, 0, -186, [-92, -16, 184, 198], ({ paint, flat, stroke }) => {
    paint('M0 -8L-72 44L-82 170L0 148Z', robe, -8, 170, 4.2);
    paint('M0 -8L72 44L82 170L0 148Z', purple, -8, 170, 4.2);
    flat('M-4 6H4V146H-4Z', '#141010');
    stroke('M-54 88L-14 74M54 88L14 74', '#9e8253', 2.6);
  });
  add('torso', null, 0, -118, [-64, -74, 128, 146], ({ paint, flat, stroke }) => {
    paint('M0 -68L48 -10L0 64L-48 -10Z', inkStone, -68, 64, 4.4);
    flat('M0 -54L36 -10L0 48L-36 -10Z', '#1b1d24');
    stroke('M0 -64V60', '#b8a98e', 2.4);
  });
  add('head', 'torso', 0, -48, [-42, -46, 84, 86], ({ paint, flat, stroke }) => {
    paint('M0 -38L32 0L0 36L-32 0Z', bone, -38, 36, 3.6);
    flat('M-16 -4L-5 -10L-3 2Z', '#4d828e');
    flat('M16 -4L5 -10L3 2Z', '#8c5e8a');
    stroke('M0 -34V32', '#141010', 2.4);
  });
  for (const d of [-1, 1]) {
    add(d < 0 ? 'backArm' : 'frontArm', 'torso', d * 48, -12, [-36, -30, 72, 92], ({ c, paint, stroke }) => {
      c.scale(d, 1);
      paint('M-12 -18L22 -6L26 48L2 54L-14 14Z', d < 0 ? robe : purple, -18, 54, 3.2);
      stroke('M10 18Q28 6 24 -12', '#a89262', 2.6);
    });
  }
  return rig;
}

function bossDdos() {
  const { rig, add } = rigBuilder('boss_ddos', 236, 232);
  add('ring', null, 0, -116, [-104, -104, 208, 208], p => wheel(p, 84, 18, false));
  add('counterRing', null, 0, -116, [-86, -86, 172, 172], p => wheel(p, 64, 14, true));
  add('torso', null, 0, -116, [-68, -78, 136, 156], ({ paint, flat, stroke }) => {
    paint('M0 -72L60 -36L60 36L0 72L-60 36L-60 -36Z', rust, -72, 72, 4.6);
    flat('M0 -50L42 -24L42 24L0 50L-42 24L-42 -24Z', '#221716');
    stroke('M0 -68V-50M0 50V68M-56 -34L-42 -24M56 -34L42 -24M-56 34L-42 24M56 34L42 24', '#9e8253', 2.8);
  });
  add('core', 'torso', 0, 0, [-34, -34, 68, 68], ({ paint, gem, c }) => {
    paint('M4 -24L-14 4H2L-6 24L16 -4H0Z', gold, -24, 24, 2.6);
    gem(0, 0, 9, '#c78a46');
    glow(c, 0, 0, 30, '#a35e2e', 0.24);
  });
  for (const [name, x, y] of [['stoneL', -86, -42], ['stoneR', 86, -42], ['wingL', -88, 38], ['wingR', 88, 38]]) {
    add(name, 'torso', x, y, [-22, -22, 44, 44], ({ paint }) => {
      paint('M0 -16L14 -4L8 16L-12 12L-16 -6Z', rock, -16, 16, 2.6);
    });
  }
  return rig;
}

function bossInquisitor() {
  const { rig, add } = rigBuilder('boss_inquisitor', 234, 238);
  add('backCape', null, 0, -190, [-78, -12, 156, 198], ({ paint, flat, stroke }) => {
    paint('M-28 -6L28 -6L66 176L0 184L-66 176Z', inkStone, -6, 184, 4.4);
    flat('M-18 16L18 16L36 168L-36 168Z', '#1b1a20');
    stroke('M-46 154H46M-34 166H34', '#9e8253', 2.8);
  });
  add('torso', null, 0, -124, [-58, -68, 116, 134], ({ paint, stroke }) => {
    paint('M-44 -58L44 -58L52 42L0 60L-52 42Z', iron, -58, 60, 4.2);
    paint('M-12 -52H12V54H-12Z', gold, -52, 54, 2.8);
    stroke('M-34 -24H34M-28 10H28', '#9e8253', 2.6);
  });
  add('head', 'torso', 0, -68, [-36, -48, 72, 74], ({ paint, flat, stroke }) => {
    paint('M0 -44L30 -8L20 20L-20 20L-30 -8Z', bone, -44, 20, 3.6);
    flat('M-16 -6H16V2H-16Z', '#141010');
    stroke('M0 -40V-14M-14 -24H14', '#9e8253', 2.6);
  });
  add('frontArm', 'torso', 44, -22, [-24, -42, 92, 112], ({ paint, stroke }) => {
    paint('M-12 -14L20 -8L24 38L-4 42Z', inkStone, -14, 42, 3.2);
    stroke('M14 -34H62M38 -34V32', '#b29764', 3.4);
    paint('M4 -12L24 -12L14 10Z', gold, -12, 10, 2.2);
    paint('M52 -12L72 -12L62 10Z', gold, -12, 10, 2.2);
  });
  return rig;
}

function bossAutomaton() {
  const { rig, add } = rigBuilder('boss_automaton', 244, 238);
  add('ring', null, -58, -126, [-54, -54, 108, 108], p => wheel(p, 42, 12, false));
  add('counterRing', null, 58, -126, [-54, -54, 108, 108], p => wheel(p, 42, 12, true));
  add('legs', null, 0, -44, [-74, -40, 148, 86], ({ paint, stroke }) => {
    paint('M-56 -32L-18 -34L-24 36L-64 40Z', gold, -34, 40, 4);
    paint('M18 -34L56 -32L64 40L24 36Z', gold, -34, 40, 4);
    stroke('M-46 0H-24M24 0H46', '#141010', 2.6);
  });
  add('torso', null, 0, -118, [-72, -74, 144, 142], ({ paint, flat, stroke }) => {
    paint('M-58 -64L58 -64L66 26L34 58L-34 58L-66 26Z', gold, -64, 58, 4.6);
    flat('M-40 -42H40V22L0 42L-40 22Z', '#24221f');
    stroke('M-50 -20H50M-46 14H46', '#141010', 2.8);
  });
  add('core', 'torso', 0, -8, [-28, -28, 56, 56], ({ gem, c }) => {
    gem(0, 0, 13, '#729c98');
    glow(c, 0, 0, 28, '#557d7a', 0.24);
  });
  add('head', 'torso', 0, -72, [-38, -40, 76, 66], ({ paint, flat, stroke }) => {
    paint('M-30 -28L0 -36L30 -28L26 18L-26 18Z', iron, -36, 18, 3.8);
    flat(ellipse(0, -4, 14, 10), '#141010');
    flat(ellipse(0, -4, 7, 5), '#95b8b0');
    stroke('M-22 -24L22 -24', '#9e8253', 2.2);
  });
  for (const d of [-1, 1]) {
    add(d < 0 ? 'backArm' : 'frontArm', 'torso', d * 64, -26, [-28, -24, 62, 118], ({ c, paint, stroke }) => {
      c.scale(d, 1);
      paint('M-14 -16L22 -12L28 72L-4 82L-18 52Z', gold, -16, 82, 3.6);
      stroke('M-8 24H20M-6 52H22', '#141010', 2.4);
    });
  }
  return rig;
}

