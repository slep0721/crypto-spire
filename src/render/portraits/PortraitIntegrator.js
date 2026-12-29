import { PROTECTED_ASSET_MAP, createVisualRng } from '../../bridge/contracts.js';
import { Layer, createRigState, evaluateRigPose } from '../rigs/RigEngine.js';
import { bitmap, glow, line, fill, hashKey } from '../rigs/phase0Rigs.js';

const originals = new Map();
const TAU = Math.PI * 2;
export function portraitPath(actor) {
  const file = (actor.portraitSrc || actor.art || '').split('/').pop().replace(/\.png$/i,'');
  return PROTECTED_ASSET_MAP['assets/' + file + '.png'] || null;
}

function loadOriginal(src) {
  if (!originals.has(src)) {
    const pending = new Promise(resolve => {
      const photo = new Image();
      photo.decoding = 'async';
      photo.onload = () => resolve(photo);
      photo.onerror = () => { originals.delete(src); resolve(null); };
      photo.src = src;
    });
    originals.set(src,pending);
  }
  return originals.get(src);
}

// Cache the original-resolution matte by decoded image. Never sample photo
// pixels or rescale the face during this pass. Both backends use this texture.
const mattes = new WeakMap();
function ovalMatte(img, lee) {
  if (!mattes.has(img)) {
    mattes.set(img, bitmap(img.naturalWidth,img.naturalHeight,(c,w,h)=>{
      c.drawImage(img,0,0);
      c.translate(w/2,h/2);
      c.scale(w/2,h/2);
      // Preserve the upper center and let the shoulders fall into the bronze.
      const shadow=c.createRadialGradient(0,-.23,.30,0,0,1);
      shadow.addColorStop(0,'#181b1b00');
      shadow.addColorStop(.42,'#181b1b00');
      shadow.addColorStop(.76,lee?'#181a1b9e':'#181a1b62');
      shadow.addColorStop(1,'#111416fc');
      c.globalCompositeOperation='source-atop';
      c.fillStyle=shadow;
      c.fillRect(-1,-1,2,2);
      const matte=c.createRadialGradient(0,0,0,0,0,1);
      matte.addColorStop(0,'#fff');
      matte.addColorStop(lee?.78:.86,'#fff');
      matte.addColorStop(.96,'#ffffff45');
      matte.addColorStop(1,'#ffffff00');
      c.globalCompositeOperation='destination-in';
      c.fillStyle=matte;
      c.fillRect(-1,-1,2,2);
    }));
  }
  return mattes.get(img);
}

function medallion(rift,rng) {
  const brass=rift?'#65736c':'#816746';
  const lip=rift?'#9da499':'#ae9367';
  return bitmap(560,560,c=>{
    c.translate(280,280);
    const arc=(r,a,b,color,width)=>{
      c.beginPath(); c.arc(0,0,r,a,b);
      c.lineWidth=width; c.strokeStyle=color; c.stroke();
    };
    c.beginPath(); c.arc(0,0,242,0,TAU);
    c.fillStyle='#16191a'; c.fill();
    arc(244,0,TAU,'#100f0f',23);
    arc(244,0,TAU,'#42382c',14);
    arc(238,0,TAU,brass,3);
    arc(251,0,TAU,'#78654a',2);
    // Broken bead-work, verdigris and pointed quatrefoil settings.
    for(let i=0;i<12;i++){
      c.rotate(TAU/12);
      arc(245,.04,.48,brass,4);
      arc(249,.08,.14+rng()*.29,i%4?lip:'#546660',1.7);
      line(c,'M-20 -254Q-4 -254 0 -268Q4 -254 20 -254','#141211',7);
      line(c,'M-20 -254Q-4 -254 0 -268Q4 -254 20 -254',brass,3);
      if(i%3===2){
        const clasp='M-11 -245L0 -276L11 -245L0 -224Z';
        fill(c,clasp,brass);line(c,clasp,'#181615',4);
        fill(c,'M-6 -245L0 -264L5 -245L0 -237Z','#384942');
        line(c,'M-7 -246L0 -266',lip,2);
      }
      for(let j=0;j<7;j++){
        const a=.055+rng()*.39;
        arc(241+rng()*7,a,a+.01+rng()*.04,'#1e1b1870',1+rng()*3);
      }
    }
  });
}

// Each stage layer is independent. The original remains an unmodified image
// source, and its registration is preserved during quality switches.
export class PortraitIntegrator {
  constructor(src, phase = 0) {
    const rng = createVisualRng(hashKey(src));
    const rift = src.includes('wang_tiaowu');
    const lee = /boss_lee(?:_awakened)?\.png$/i.test(src);
    this.state = createRigState({ id:'portrait', width:200, height:220, bones:[] },phase);
    const { root,body } = this.state;
    const shadow = bitmap(512,84,c=>{
      glow(c,256,44,252,'#060410',.96,.145);
      glow(c,256,43,176,'#000008',.87,.1);
    });
    this.shadow = new Layer(shadow).pivot(256,42).scale(.45);
    root.children = [this.shadow,body];
    // Move as one object during a hit, cast, fall or idle breath.
    this.mount = body.add(new Layer());
    this.halo = this.mount.add(new Layer(medallion(rift,rng)).pivot(280,280));
    this.photo = this.mount.add(new Layer());
    this.photo.portrait = true;
    this.fade = root.add(new Layer(bitmap(510,120,c=>{
      glow(c,255,76,254,'#110d20',.88,.22);
      for(let i=0;i<130;i++){
        const x = rng()*456;
        glow(c,x,68+rng()*18,18+rng()*34,'#140f20',.17,.32);
      }
    })).pivot(255,80).scale(.45));
    const front = root.add(new Layer());
    const dust = bitmap(28,40,c=>{
      glow(c,14,20,13,rift?'#687e80':'#907548',.81);
      fill(c,'M14 1L18 18L14 38L10 22Z',rift?'#aab5aa':'#cab182');
    });

    this.dust = Array.from({length:8},(_,i)=>({
      node:front.add(new Layer(dust).pivot(14,20).scale(.08+rng()*.16)),
      phase:rng(), x:(i%2?1:-1)*(43+rng()*74), speed:.09+rng()*.16,
    }));
    this.ready = loadOriginal(src).then(img=>{
      if (!img) return false;
      this.photo.ink = ovalMatte(img,lee);
      const s = Math.min(200 / img.naturalWidth, 220 / img.naturalHeight);
      this.photo.pivot(img.naturalWidth*.5,img.naturalHeight*.5).scale(s);
      this.halfHeight=img.naturalHeight*s*.5;
      this.mount.y=-this.halfHeight;
      this.halo.scale(img.naturalWidth*s/478,img.naturalHeight*s/478);
      return true;
    });
  }

  update(dt, light) {
    const s = this.state;
    evaluateRigPose(s,dt);
    const t = s.time;
    this.shadow.alpha = this.fade.alpha = s.body.alpha;
    this.mount.y = -(this.halfHeight??0) - 1.4 - 1.8*Math.sin(t*2.4);
    this.mount.rotation = .009*Math.sin(t*1.7);
    this.photo.light = light;
    this.halo.light = light;
    for(const mote of this.dust) {
      const u = (mote.phase + t * mote.speed)%1;
      mote.node.at(mote.x + 12*Math.sin(5*u + mote.x), -u*199);
      mote.node.rotation = Math.sin(t+u)*.64;
      mote.node.alpha = Math.sin(u*Math.PI) * s.body.alpha;
    }
  }
}
