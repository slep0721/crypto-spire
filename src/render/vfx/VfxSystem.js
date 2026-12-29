import { createVisualRng } from '../../bridge/contracts.js';
import { Layer } from '../rigs/RigEngine.js';
import { bitmap, brushTexture, hashKey, line, fill } from '../rigs/phase0Rigs.js';

const atlas = new Map();
function cache(key, make) {
  if (!atlas.has(key)) {
    if (atlas.size > 100) atlas.delete(atlas.keys().next().value);
    atlas.set(key,make());
  }
  return atlas.get(key);
}

const steel = ['#89a6ab','#b6cdd0','#e5e8dc'];
const ochre = ['#a67442','#d1a45e','#ead5a8'];
const blood = ['#822828','#bd473a','#e08160'];
const venom = ['#67843d','#8fae52','#bde07d'];
const HITSTOP = .040;

function swingPigment(e) {
  if(e.element==='poison' || e.style==='poison' || e.color==='#82d933') return venom;
  if(e.element==='blood' || e.style==='blood') return blood;
  return e.style==='heavy'||e.style==='cipher' ? ochre : steel;
}

function mote(material,color){
  return cache(material+color,()=>bitmap(64,64,c=>{
    c.translate(32,32);
    if(material==='mist'){
      fill(c,'M-25 1Q-30 -13 -14 -12Q-8 -30 9 -17L11 -9Q30 -5 22 10Q19 19 7 16Q-11 27 -16 11Z',color+'85');
      fill(c,'M-15 4Q-8 -8 3 -18Q-2 -5 7 4Q2 15 -15 4Z',color);
      line(c,'M-12 0L-8 -5M14 -20L15 -24','#c6cb8e',3);
    } else if(material==='shard'){
      const d='M-2 -29L16 -6L4 8L-5 29L-14 3Z';
      fill(c,d,color);line(c,d,'#263438',3);
      fill(c,'M-2 -27L-5 24L-12 3Z','#49626b');
      line(c,'M0 -22L11 -6L7 0','#d4ded9',3);
    } else {
      fill(c,'M-31 1L-6 -3L-12 -5L13 -6L29 0L12 5L-8 4L0 2Z',color);
      fill(c,'M-8 0L15 -3L22 -1L11 1Z','#e5d7b5');
      line(c,'M-17 8L0 6',color,2);
    }
  }));
}

function ribbon(palette,heavy){
  const [shade,body,edge]=palette;
  return cache('arc'+body+heavy,()=>bitmap(512,284,(c,w,h)=>{
    const rng=createVisualRng(hashKey(body));
    c.save(); c.scale(2,2);
    const d=heavy ? 'M3 136Q37 50 131 22L119 28Q179 7 253 4Q190 14 134 41L148 31Q82 52 3 136Z'
      : 'M4 132Q63 32 172 16L155 21Q195 9 251 5Q146 27 92 60L103 51Q61 71 4 132Z';
    line(c,d,'#120b0d',2.4);fill(c,d,shade);
    fill(c,'M9 127Q64 37 177 17L156 24L244 6Q132 28 72 71L79 64Z',body);
    fill(c,'M15 118Q81 27 233 8Q171 19 114 41L123 35Q59 63 15 118Z',edge);
    // Taper the separated bristles along the same curve as the contact edge.
    for(let i=0;i<13;i++){
      const t=rng()*.86, a=1-t;
      const x=8*a*a+132*t*a+246*t*t;
      const y=130*a*a+48*t*a+6*t*t+(rng()-.5)*(heavy?32:18);
      const k=.06+rng()*.21;
      line(c,`M${x} ${y}l${(58+122*t)*k} ${(-106+88*t)*k}`,i%3?body:edge,.65+rng()*1.4);
    }
    if(heavy) fill(c,'M24 81Q52 41 110 27L73 43Z',body);
    c.restore();brushTexture(c,rng,w,h,.94);
  }));
}

function numberInk(label,color){
  return cache(label+color,()=>bitmap(Math.max(152,label.length*60+44),136,(c,w)=>{
    c.translate(w*.5,66);
    c.font='900 84px "Trebuchet MS", "Segoe UI", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
    c.textAlign='center'; c.textBaseline='middle';
    c.lineJoin='round'; c.miterLimit=2;
    // Clean short drop shadow (0, 4) under solid black outline.
    c.strokeStyle='rgba(8, 5, 7, 0.85)'; c.lineWidth=14;
    c.strokeText(label,0,4);
    c.strokeStyle='#0c080a'; c.lineWidth=14;
    c.strokeText(label,0,0);
    c.fillStyle=color;
    c.fillText(label,0,0);
  }));
}

export class VfxSystem {
  constructor(seed) {
    this.rng=createVisualRng(seed^0x58c1e);
    this.root=new Layer();
    this.fx=this.root.add(new Layer());
    this.text=this.root.add(new Layer());
    this.camera={x:0,y:0};
    this.shake={life:0,duration:1,amount:0};
    this.items=[];
    this.hitstop=0;
    this.budget=110;
  }
  setBudget(total) {
    this.budget=Math.max(0,total);
    while(this.items.length>this.budget) this.remove(0);
  }
  remove(i){
    const [item]=this.items.splice(i,1);
    const group=item.kind==='number'?this.text:this.fx;
    group.children.splice(group.children.indexOf(item.node),1);
  }
  spawn(kind,ink,x,y,duration,size,extra={}){
    if(!this.budget)return;
    if(this.items.length>=this.budget){
      const i=this.items.findIndex(m=>m.kind==='spark'||m.kind==='mist'||m.kind==='shard');
      this.remove(Math.max(i,0));
    }
    const group=kind==='number'?this.text:this.fx;
    const node=group.add(new Layer(ink).pivot(ink.width/2,ink.height/2).at(x,y).scale(size));
    // Source-over keeps overlapping strikes opaque instead of blowing out to white.
    this.items.push({kind,node,x,y,duration,size,t:0,vx:0,vy:0,g:0,angle:0,spin:0,...extra});
  }
  spray(x,y,count,material,colors,force=1){
    const rng=this.rng;
    for(let i=0;i<count;i++){
      const direction=rng()*Math.PI*2, speed=(65+rng()*255)*force;
      const m=material==='mist', s=material==='shard', rise=material==='ember'||m;
      const vx=rise?(rng()-.5)*84:Math.cos(direction)*speed;
      const vy=rise?-28-rng()*159:Math.sin(direction)*speed-38;
      this.spawn(rise&&!m?'spark':material,mote(material,colors[i%colors.length]),
        x+(rng()-.5)*(rise?83:9),y+(rng()-.5)*(rise?68:9),
        rise ? 0.56+rng()*.91:.26+rng()*(s ? 0.67:.4),(.13+rng()*.33)*(m?2.2:1),{
          vx,vy,g:rise?-28:s?581:376,spin:s?19*(rng()-.5):0,angle:Math.atan2(vy,vx),
        });
    }
  }
  emit(e,resolve) {
    const r=resolve(e.targetUid??e.uid);
    const x=r?.cx,y=r?.cy;
    const hitNumber=(label,color,big=false,dx=0)=>{
      const side=dx?Math.sign(dx):(this.rng()<.5?-1:1);
      const shiftX=dx+side*(18+this.rng()*20);
      this.spawn('number',numberInk(String(label),color),x+shiftX,y+4,.92,big ? 0.52:.40,
        {vx:side*(52+this.rng()*56)+dx*.5,vy:big?-178:-152,g:410,big});
    };
    if(e.type==='screen_shake'){
      const duration=Math.max(e.durationMs/1000,.01);
      this.shake={life:duration,duration,amount:Math.min(18,e.intensity)};
    } else if(e.type==='card_exhaust'){
      this.spray(e.x,e.y,27,'ember',ochre);
      const card=cache('exhaust',()=>bitmap(102,132,c=>{
        fill(c,'M7 8H96V125H7Z','#41162b');
        line(c,'M7 8H96V125H7ZM52 24L81 68L52 107L22 68Z',ochre[1],4);
      }));
      this.spawn('burn',card,e.x,e.y,.51,.73,{vy:-53,spin:-.28});
    } else if(e.type==='card_play'){
      for(let i=0;i<10;i++){
        const u=i/11;
        this.spawn('spark',mote('spark',ochre[2]),e.fromX,e.fromY,.25+u*.14,.13+u*.18,{
          vx:(e.toX-e.fromX)*u*3.25, vy:(e.toY-e.fromY)*u*3.25,
          angle:Math.atan2(e.toY-e.fromY,e.toX-e.fromX),
        });
      }
    } else if(!r) return;
    else if(e.type==='attack_swing'){
      const heavy=e.style==='heavy', palette=swingPigment(e);
      const dir=(resolve(e.attackerUid)?.cx??0)>x?-1:1;
      for(let i=0;i<(heavy?3:1);i++) this.spawn('ribbon',ribbon(palette,heavy),x,y,.24+i*.038,
        Math.max(.25,Math.min(.71,r.width/300))*(heavy?1.24:1),{dir,delay:.027*i,trail:i});
    } else if(e.type==='hit_impact'){
      if(e.isCrit || e.blockBroken || e.damage>=15) this.hitstop=HITSTOP;
      if(e.blocked || e.blockBroken){
        this.spray(x,y,18,'spark',steel);
        if(e.blockBroken)this.spray(x,y,19,'shard',steel,1.08);
        if(e.blocked)hitNumber(e.blocked,'#7ec8e8',e.blockBroken,e.damage?-34:0);
      }
      if(e.damage){
        const poison=e.element==='poison';
        this.spray(x,y,e.isCrit?35:18,poison?'mist':'spark',poison?venom:[blood[0],ochre[1],blood[2]],e.isCrit?1.23:.83);
        hitNumber(e.damage,poison?'#8fd462':'#ffffff',e.isCrit||e.blockBroken,e.blocked?30:0);
      }
    } else if(e.type==='poison_tick'){
      this.spray(x,y,14,'mist',venom);
      hitNumber(e.amount,'#8fd462');
    } else if(e.type==='shield_gain'){
      this.spray(x,y,12,'spark',steel,.63);
      hitNumber('+'+e.amount,'#7ec8e8');
    } else if(e.type==='unit_death'){
      this.spray(x,y,e.isBoss?67:32,'ember',[ochre[1],blood[1],ochre[2]]);
    }
  }
  update(dt){
    // Keep the first contact frame for 40 ms, including partial frames.
    // Camera and legibility timers run on real time.
    const held=Math.min(dt,this.hitstop);
    this.hitstop-=held;
    const shake=this.shake;
    shake.life=Math.max(0,shake.life-dt);
    const f=shake.amount*(shake.life/shake.duration)**1.8;
    this.camera.x=f?f*(this.rng()*2-1):0;
    this.camera.y=f?f*(this.rng()*2-1):0;
    for(let i=this.items.length-1;i>=0;i--){
      const p=this.items[i],node=p.node;
      const contact=p.kind==='ribbon'||p.kind==='spark'||p.kind==='shard'||p.kind==='mist';
      const t=(p.t+=contact?dt-held:dt)-(p.delay||0),u=t/p.duration;
      if(u>=1){ this.remove(i);continue; }
      if(u<0){node.alpha=0;continue;}
      node.at(p.x+p.vx*t,p.y+p.vy*t+p.g*t*t*.5);
      node.rotation=p.angle+p.spin*t;
      node.alpha=1-u**2;
      if(p.kind==='number'){
        const pop=u<0.18 ? 0.72+(u/0.18)*0.48 : u<0.34 ? 1.2-((u-0.18)/0.16)*0.2 : 1;
        node.scale(p.size*(p.big ? pop*1.08 : pop));
        node.rotation=0;
        node.alpha=Math.min(1,(1-u)*3.4);
      } else if(p.kind==='ribbon'){
        const lead=1-(1-u)**4*.48;
        node.scale(p.dir*p.size*(.38+lead*.82),p.size);
        node.x+=p.dir*(lead-.66)*95;
        node.y+=p.trail*13;
        node.rotation=p.dir*(.04-.29*u);
        node.alpha=(1-u*u)/(1+p.trail*1.8);
      } else if(p.kind==='mist') node.scale(p.size*(.3+u*1.24));
      else if(p.kind==='burn')node.burn=u;
      else if(p.kind==='spark'){
        node.scale(p.size*(1.3-u),p.size*.76);
        node.rotation=Math.atan2(p.vy+p.g*t,p.vx);
      }
    }
  }
}
