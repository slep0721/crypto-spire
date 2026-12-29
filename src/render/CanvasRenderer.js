import { createVisualRng } from '../bridge/contracts.js';
import { Layer, anchorRig, createRigState, evaluateRigPose, hitStop, playMotion, walkLayers } from './rigs/RigEngine.js';
import { bitmap, createPhase0Rig, hashKey } from './rigs/phase0Rigs.js';
import { PortraitIntegrator, portraitPath } from './portraits/PortraitIntegrator.js';
import { DungeonScene } from './scenes/DungeonScene.js';
import { VfxSystem } from './vfx/VfxSystem.js';
import { FrameBudget, foregroundRatio } from './FrameBudget.js';

/** @typedef {import('../bridge/contracts.js').BattleView} BattleView */
/** @typedef {import('../bridge/contracts.js').LayoutState} LayoutState */
/** @typedef {import('../bridge/contracts.js').QualityMode} QualityMode */

function actorRect(layout,a) {
  if (!a) return null;
  const rect = a.kind==='hero'?layout.heroAnchor:a.kind==='pet'?layout.petAnchor:
    a.kind==='ally'?layout.allyAnchors[a.uid]:layout.enemyAnchors[a.uid];
  return rect ?? a.anchor;
}

// This scene is owned by the facade. The two backends can exchange it during
// a live frame, even while a portrait is decoding or an actor is dissolving.
export class BattleStage {
  constructor() {
    this.units=new Map();
    this.enemyRects=new Map();
    this.foreground=new Layer();
    this.actors=new Layer();
    this.view=null;
    this.scene=null;
    this.layout=null;
    this.activeRigs=0;
    this.ambientCount=0;
    this.resolve=uid=>this.units.get(uid)?.rect ?? this.enemyRects.get(uid);
  }
  resize(layout){
    this.layout=layout;
    for(const unit of this.units.values()){
      const rect=actorRect(layout,unit.actor);
      if(rect)unit.rect=rect;
    }
    if(layout?.enemyAnchors){
      for(const [uid,rect] of Object.entries(layout.enemyAnchors)){
        if(rect)this.enemyRects.set(uid,rect);
      }
    }
  }
  /** @param {BattleView} view */
  commit(view){
    const prev=this.view;
    this.view=view;
    this.resize(view.layout);
    if(!view.inCombat){
      this.units.clear();
      this.enemyRects.clear();
      this.scene=null;
      this.vfx=null;
      this.lastAttack=null;
      this.foreground.children=[];
      this.actors.children=[];
      this.activeRigs=this.ambientCount=0;
      return;
    }
    if(!this.scene || prev?.combatSeed!==view.combatSeed || prev?.theme!==view.theme){
      this.units.clear();
      this.enemyRects.clear();
      this.scene=new DungeonScene(view.theme,view.combatSeed);
      this.vfx=new VfxSystem(view.combatSeed);
      // 00 abyss -> 10 walls -> 20 torches -> 30 paving/decals -> 40/50
      // actors -> 60 atmosphere -> 70 attack effects -> 80 text.
      this.foreground.children=[this.actors,this.scene.air,this.vfx.root];
      this.lastAttack=null;
    }
    const seen=new Set();
    for (const a of view.actors) {
      const rect=actorRect(view.layout,a);
      // Keep original v1.6.0 DOM enemy models visible; retain enemy rects so
      // VFX impacts, battle decals, spell lighting, and hero aim lean stay aligned.
      if (a.kind==='enemy') {
        if (rect) this.enemyRects.set(a.uid,rect);
        continue;
      }
      seen.add(a.uid);
      let unit=this.units.get(a.uid);
      const src=portraitPath(a);
      const key=src??(a.art||a.heroId||a.kind);
      if (!a.visible && !unit) continue;
      if (!unit || key!==unit.key || (unit.state.motion==='death' && a.visible && a.hp>0)) {
        const phase=createVisualRng(hashKey(String(a.uid))^view.combatSeed)()*6.28;
        const portrait=src?new PortraitIntegrator(src,phase):null;
        const state=portrait?.state ?? createRigState(createPhase0Rig(key,a.kind==='hero'||a.kind==='ally'),phase);
        unit={state,portrait,key,rect,phase};
        this.units.set(a.uid,unit);
      }
      unit.actor=a;
      if (rect) unit.rect=rect;
      if (!a.visible && a.hp<=0 && unit.state.motion!=='death') playMotion(unit.state,'death');
    }
    for(const [uid,unit] of this.units) {
      if(!seen.has(uid) && unit.state.motion!=='death')this.units.delete(uid);
    }
  }
  emit(e) {
    if(!this.scene)return;
    const actor=this.units.get(e.attackerUid);
    const target=this.units.get(e.targetUid??e.uid);
    const targetRect=target?.rect ?? this.enemyRects.get(e.targetUid??e.uid);
    if(e.type==='actor_aim' && actor){
      actor.state.aimGoal=targetRect && actor.rect?
        Math.sign(targetRect.cx-actor.rect.cx)*actor.actor.facing:0;
    } else if(e.type==='attack_swing' && actor){
      playMotion(actor.state,['slash','heavy'].includes(e.style)?'anticipation':'cast',e.style==='heavy');
      this.lastAttack={actor,uid:e.targetUid,time:this.scene.time};
    } else if((e.type==='hit_impact'||e.type==='poison_tick') && target){
      const heavy=e.isCrit||e.blockBroken||e.damage>=15;
      playMotion(target.state,'hurt',heavy);
      if(heavy){
        hitStop(target.state,52);
        const swing=this.lastAttack;
        if(swing && swing.uid===e.targetUid && this.scene.time-swing.time<.45)hitStop(swing.actor.state,44);
      }
    } else if(e.type==='unit_death' && target){
      playMotion(target.state,'death');
    } else if(e.type==='card_play' && e.cardType!=='attack'){
      const hero=this.units.get('hero');
      if(hero && hero.state.motion==='idle')playMotion(hero.state,'cast');
    }
    this.scene.emit(e,this.layout);
    this.vfx.emit(e,this.resolve);
  }
  update(dt,quality){
    if(!this.scene)return;
    const {vfx,scene,layout}=this;
    vfx.update(dt);
    scene.update(dt,layout,vfx.camera,quality);
    this.actors.at(vfx.camera.x,vfx.camera.y);
    this.actors.children.length=0;
    this.ambientCount=scene.activeParticles;
    const cap=quality==='high'?600:120;
    for(const [uid,unit] of this.units){
      const {actor,state,rect,portrait}=unit;
      if(state.motion==='death' && state.elapsed>=1.04){ this.units.delete(uid); continue; }
      if(!rect || (!actor.visible && state.motion!=='death'))continue;
      anchorRig(state,actor,rect);
      const light=scene.lightAt(rect);
      if(portrait){
        // A photograph keeps its original orientation, including any lettering.
        state.root.sx=Math.abs(state.root.sx);
        portrait.update(dt,light);
        for(const dust of portrait.dust){
          if(this.ambientCount>=cap-24)dust.node.alpha=0;
          else this.ambientCount++;
        }
      } else {
        state.body.light=light;
        evaluateRigPose(state,dt);
      }
      this.actors.children.push(state.root);
    }
    this.activeRigs=this.actors.children.length;
    vfx.setBudget(cap-this.ambientCount);
  }
}

let vignette;
function canvasPaper(){
  return vignette??=bitmap(768,512,(c,w,h)=>{
    const rng=createVisualRng(31461);
    c.save(); c.scale(w,h);
    const g=c.createRadialGradient(.5,.46,.18,.5,.5,.7);
    g.addColorStop(0,'#130b1a00');g.addColorStop(.61,'#150b2026');g.addColorStop(1,'#0c0817b3');
    c.fillStyle=g;c.fillRect(0,0,1,1);c.restore();
    c.fillStyle='#1c0d2530';
    for(let i=0;i<34000;i++)c.fillRect(rng()*w,rng()*h,rng()*1.65,.75);
  });
}

// Matte and rim are cached per source, never composited onto the original.
// Canvas does not read pixels from a photograph (works with isolated file URLs).
const masks=new WeakMap();
function maskFor(ink,color,dir){
  let entry=masks.get(ink);
  if(!entry){entry=new Map();masks.set(ink,entry);}
  const key=dir+color;
  if(!entry.has(key)){
    if(entry.size>=5)entry.delete(entry.keys().next().value);
    const scale=Math.min(1,768/Math.max(ink.width,ink.height));
    entry.set(key,bitmap(ink.width*scale,ink.height*scale,(c,w,h)=>{
      c.drawImage(ink,0,0,w,h);
      c.globalCompositeOperation='source-in';c.fillStyle=color;c.fillRect(0,0,w,h);
      if(dir){
        c.globalCompositeOperation='destination-out';
        c.drawImage(ink,-dir*4,3,w,h);
      }
    }));
  }
  return entry.get(key);
}

function burnInto(canvas,image,amount){
  const size=Math.min(1,540/Math.max(image.width,image.height));
  const w=canvas.width=Math.ceil(image.width*size),h=canvas.height=Math.ceil(image.height*size);
  const c=canvas.getContext('2d');
  c.drawImage(image,0,0,w,h);
  const rng=createVisualRng(8175);
  const step=Math.max(4,Math.ceil(w/40));
  for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
    const edge=(1-y/h)*.4+rng()*.4+.1*Math.sin(x*.067)+.095-amount*1.1;
    if(edge<0)c.clearRect(x,y,step,step);
    else if(edge<.094){
      c.globalCompositeOperation='source-atop'; c.fillStyle=edge<.05?'#ffdc72':'#eb591d';
      c.fillRect(x,y,step,step);
    }
  }
  return canvas;
}

// On software Canvas and very large displays, keep the room canvas small
// and composite just the visible character area at display resolution.
class ActorPatch {
  constructor(){
    const canvas=this.canvas=document.createElement('canvas');
    canvas.className='cs-opt-actors';
    canvas.style.position='absolute';
    canvas.setAttribute('aria-hidden','true');
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.expand=this.expand.bind(this);
  }
  expand(ink,w){
    const ax=w.a*ink.width,bx=w.c*ink.height,ay=w.b*ink.width,by=w.d*ink.height;
    this.left=Math.min(this.left,w.x+Math.min(0,ax)+Math.min(0,bx));
    this.right=Math.max(this.right,w.x+Math.max(0,ax)+Math.max(0,bx));
    this.top=Math.min(this.top,w.y+Math.min(0,ay)+Math.min(0,by));
    this.bottom=Math.max(this.bottom,w.y+Math.max(0,ay)+Math.max(0,by));
  }
  fit(stage,dpr,host){
    const {layout}=stage;
    this.left=layout.width;this.top=layout.height;this.right=this.bottom=0;
    walkLayers(stage.actors,this.expand,layout);
    if(this.left>=this.right || this.top>=this.bottom){
      this.canvas.remove();
      return false;
    }
    const left=Math.max(0,Math.floor(this.left*dpr)),top=Math.max(0,Math.floor(this.top*dpr));
    const width=Math.round(layout.width*dpr),height=Math.round(layout.height*dpr);
    const right=Math.min(width,Math.ceil(this.right*dpr)),bottom=Math.min(height,Math.ceil(this.bottom*dpr));
    const c=this.canvas;
    // Leave a small guard band for idle breathing and camera shake.
    if(this.dpr!==dpr || this.width!==width || this.height!==height ||
        left<this.x || top<this.y || right>this.x+c.width || bottom>this.y+c.height){
      this.dpr=dpr;this.width=width;this.height=height;
      const pad=Math.ceil(18*dpr);
      this.x=Math.max(0,left-pad);this.y=Math.max(0,top-pad);
      c.width=Math.min(width,right+pad)-this.x;
      c.height=Math.min(height,bottom+pad)-this.y;
      c.style.left=this.x/dpr+'px';c.style.top=this.y/dpr+'px';
      c.style.width=c.width/dpr+'px';c.style.height=c.height/dpr+'px';
    }
    if(c.parentNode!==host)host.appendChild(c);
    return true;
  }
}

export class CanvasRenderer {
  constructor(quality='compat',stage=new BattleStage()){
    this.stage=stage;
    this.quality=quality;
    this.backend='unmounted';
    this.frame=0;
    this.fps=0;
    this.contextLostCount=0;
    this.budget=new FrameBudget();
    this.visibility=()=>{
      this.resetClock();
      if(document.hidden){
        cancelAnimationFrame(this.frame);
        this.frame=0;
      }else this.schedule();
    };
    this.tick=this.tick.bind(this);
    this.draw=this.draw.bind(this);
  }
  createContext() {
    // This canvas only draws. A frequent-read hint forces software compositing
    // even on devices with an accelerated 2D backend.
    this.ctx=this.canvas.getContext('2d',{alpha:false});
    if(!this.ctx)throw Error('無法初始化 Canvas 2D');
    this.scratch=document.createElement('canvas');
    this.scratch.getContext('2d',{willReadFrequently:true});
    this.backend='canvas2d';
  }
  mount(container){
    if(this.canvas)this.destroy();
    this.canvas=document.createElement('canvas');
    this.canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:block';
    this.canvas.setAttribute('aria-hidden','true');
    this.createContext();
    this.resume(container);
    return Promise.resolve();
  }
  resume(container){
    container.appendChild(this.canvas);
    this.host=container;
    this.resetClock();
    document.addEventListener('visibilitychange',this.visibility);
    if(this.stage.layout)this.resize(this.stage.layout);
    if(this.stage.scene)this.stage.update(0,this.quality);
    this.schedule();
  }
  pause(){
    document.removeEventListener('visibilitychange',this.visibility);
    cancelAnimationFrame(this.frame);
    this.frame=0;
    this.canvas?.remove();
    this.dropPatch();
    this.host=null;
  }
  dropPatch(){
    this.patch?.canvas.remove();
    this.patch=null;
    this.target=this.ctx;
  }
  fitPatch(){
    if(!this.usePatch){
      if(this.patch)this.dropPatch();
      return null;
    }
    const patch=this.patch??=new ActorPatch();
    return patch.fit(this.stage,this.dpr,this.host)?patch:null;
  }
  schedule(){
    if(this.host && this.stage.view?.inCombat && !this.frame && !document.hidden)
      this.frame=requestAnimationFrame(this.tick);
  }
  resetClock(){
    this.prev=null;this.fps=0;this.samples=0;
    this.warmup=350;
    this.budget.reset();
  }
  setQuality(mode) {
    if(this.quality===mode)return;
    this.quality=mode;
    this.budget.scale=1;
    this.resetClock();
    if(this.stage.scene)this.stage.update(0,this.quality);
    if(this.stage.layout)this.resize(this.stage.layout);
  }
  commit(view){
    const prev=this.stage.view;
    const changed=!prev?.inCombat || prev.combatSeed!==view.combatSeed || prev.theme!==view.theme;
    this.stage.commit(view);
    if(view.inCombat){
      this.sizeCanvas(view.layout);
      if(changed)this.stage.update(0,this.quality);
    }
    else if(prev?.inCombat){
      cancelAnimationFrame(this.frame);
      this.frame=0;
      this.dropPatch();
      this.resetClock();
    }
    this.schedule();
  }
  emit(event){ this.stage.emit(event); }
  resize(layout) {
    this.stage.resize(layout);
    this.sizeCanvas(layout);
  }
  sizeCanvas(layout){
    if(!this.canvas)return;
    this.dpr=foregroundRatio(layout);
    this.sceneDpr=this.budget.resize(layout,this.quality);
    this.roomWidth=Math.max(1,Math.round(layout.width*this.sceneDpr));
    this.roomHeight=Math.max(1,Math.round(layout.height*this.sceneDpr));
    this.usePatch=this.sceneDpr<this.dpr &&
      (this.backend==='canvas2d' || layout.width*layout.height*this.dpr*this.dpr>3840000);
    const ratio=this.usePatch?this.sceneDpr:this.dpr;
    const w=Math.max(1,Math.round(layout.width*ratio)),h=Math.max(1,Math.round(layout.height*ratio));
    if(this.canvas.width!==w)this.canvas.width=w;
    if(this.canvas.height!==h)this.canvas.height=h;
  }
  tick(now){
    this.frame=0;
    if(!this.host||!this.stage.view?.inCombat||document.hidden)return;
    const ms=this.prev===null?0:now-this.prev;
    // Eco saves work on 120/144 Hz displays (60/72 fps) without halving
    // 60/90 Hz phones. Always advance simulation by actual elapsed time.
    if(this.quality==='eco' && this.prev!==null && ms<8.45){
      this.schedule();
      return;
    }
    if(this.prev===null)this.mark=now;
    else {
      if(this.warmup>0)this.warmup-=ms;
      else if(this.budget.sample(ms))this.sizeCanvas(this.stage.layout);
      this.samples++;
      if(now-this.mark>=500){
        this.fps=Math.round(this.samples*1000/(now-this.mark));
        this.samples=0;this.mark=now;
      }
    }
    this.prev=now;
    this.stage.update(Math.min(.08,ms/1000),this.quality);
    this.render();
    this.schedule();
  }
  draw(ink,w){
    const c=this.target,d=this.drawRatio;
    c.setTransform(w.a*d,w.b*d,w.c*d,w.d*d,w.x*d-this.offsetX,w.y*d-this.offsetY);
    c.globalAlpha=w.alpha;
    c.globalCompositeOperation=w.additive?'lighter':'source-over';
    const src=w.burn?burnInto(this.scratch,ink,w.burn):ink;
    c.drawImage(src,0,0,ink.width,ink.height);
    if(w.light && !w.burn){
      const {direction,strength,color}=w.light;
      const dir=w.a<0?-direction:direction;
      c.globalCompositeOperation='lighter';
      c.globalAlpha=w.alpha*Math.min(1,strength*(w.portrait ? 0.94:.68));
      c.drawImage(maskFor(ink,color,dir),0,0,ink.width,ink.height);
    }
    if(w.flash){
      c.globalCompositeOperation='source-over';
      c.globalAlpha=w.alpha*w.flash;
      c.drawImage(maskFor(ink,'#fffae8',0),0,0,ink.width,ink.height);
    }
  }
  atmosphere(width,height){
    const {stage,target:c}=this;
    walkLayers(stage.scene.air,this.draw,stage.layout);
    walkLayers(stage.vfx.root,this.draw,stage.layout);
    c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';
    c.drawImage(canvasPaper(),-this.offsetX,-this.offsetY,width,height);
  }
  render(){
    const {ctx:c,stage,sceneDpr,dpr}=this;
    this.offsetX=this.offsetY=0;
    this.target=c;this.drawRatio=sceneDpr;
    c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';
    c.fillStyle='#100c1a';c.fillRect(0,0,this.roomWidth,this.roomHeight);
    walkLayers(stage.scene.root,this.draw,stage.layout);
    const patch=this.fitPatch();
    if(patch){
      // Sample the same scenery under the actors before applying fog,
      // particles and paper to both regions in the original layer order.
      this.target=patch.ctx;this.drawRatio=dpr;
      this.offsetX=patch.x;this.offsetY=patch.y;
      patch.ctx.drawImage(this.canvas,-patch.x,-patch.y,patch.width,patch.height);
      walkLayers(stage.actors,this.draw,stage.layout);
      this.atmosphere(patch.width,patch.height);
      this.target=c;this.drawRatio=sceneDpr;
      this.offsetX=this.offsetY=0;
    }else{
      walkLayers(stage.actors,this.draw,stage.layout);
    }
    this.atmosphere(this.roomWidth,this.roomHeight);
  }
  getDiagnostics(){
    const s=this.stage;
    return {backend:this.backend,quality:this.quality,fps:this.fps,pixelRatio:this.dpr,scenePixelRatio:this.sceneDpr,activeRigs:s.activeRigs,
      activeParticles:s.ambientCount+(s.vfx?.items.length??0),
      activeDecals:s.scene?.decals.length??0,contextLostCount:this.contextLostCount,theme:s.view?.theme??'corridor'};
  }
  destroy(){
    this.pause();this.canvas=null;this.ctx=null;this.scratch=null;this.target=null;
    this.backend='unmounted';
  }
}
