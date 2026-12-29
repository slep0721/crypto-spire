import { createVisualRng } from '../../bridge/contracts.js';
import { Layer } from '../rigs/RigEngine.js';
import { bitmap, brushTexture, fill, glow, hashKey, line } from '../rigs/phase0Rigs.js';

const TAU = Math.PI*2;
const ink = '#141718';
const crimsonInk = '#140c0f';
const slate = ['#343d3f','#40494a','#495151','#343b3b','#494942'];
const basalt = ['#202426','#2b3033','#25292b','#303639','#252826'];
const crimsonSlate = ['#332024','#3e262a','#26181b','#462c2e','#2c1d20'];
const crimsonBasalt = ['#1e1114','#2c181d','#241418','#311c20','#1a1013'];
const obsidianCrimson = ['#1f1317','#2b1a20','#24151a','#311d23','#190f13'];
// Top wash, distant haze, reflected light, practical lights (x,y in mural space).
const palettes = {
  corridor:     ['#170d11','#4d2a30','#c49a63',[[453,351,1],[1431,428,.70]]],
  'human-city': ['#303c45','#839196','#c4ac7b',[[1239,324,.93]]],
  archive:      ['#211f1d','#877962','#c5a573',[[365,404,.73],[1339,282,.90]]],
  void:         ['#0c121f','#344653','#899ba5',[]],
  'final-lee':  ['#120a0d','#49292f','#b39463',[[354,369,.76],[1343,367,.76]]],
};
function wash(c,y,h,stops){
  const g=c.createLinearGradient(0,y,0,y+h);
  stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));
  return g;
}
function pick(rng,arr){return arr[Math.floor(rng()*arr.length)];}
function polygon(points){
  const p=new Path2D();
  points.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y));
  p.closePath();return p;
}
let stoneCrack;
function stone(c,pts,tone,rng,lit='#b1b6a04d',outline=ink){
  const d=polygon(pts);
  fill(c,d,tone);line(c,d,outline,2.6);
  c.save();c.clip(d);
  const [x,y]=pts[0],[x2,y2]=pts[1];
  const w=x2-x,h=pts.at(-1)[1]-y;
  fill(c,polygon([[x,y],[x2,y2],[x+w*.64,y+h*.11],[x+w*.19,y+h*.07],[x+4,y+h*.46]]),lit);
  // Broad plane of shadow broken by shallow chips in the face.
  fill(c,polygon([pts.at(-1),pts.at(-2),pts[2],[x+w*.81,y+h*.58],[x+w*.68,y+h*.84],[x+w*.21,y+h*.9]]),'#0e090b42');
  // Use the numeric vertices directly. A single backdrop otherwise serializes
  // and parses over a thousand SVG path strings just for these small flecks.
  for(let i=0;i<5;i++){
    const a=x+rng()*w,b=y+rng()*h,u=a+w*(.08+rng()*.46),v=b+rng()*6-3;
    fill(c,polygon([[a,b],[u,v],[u-13,v+1+rng()*4]]),i%2?'#140d0f3a':'#c9b5a616');
  }
  if(rng()<.5 && h>28){
    c.translate(x+w*(.18+rng()*.62),y);
    stoneCrack??=new Path2D('M0 -4L-5 11L2 16L-7 28L-5 35M2 16L11 17L13 24');
    line(c,stoneCrack,'#b39b8633',3);c.translate(-1,-1);line(c,stoneCrack,'#120b0dca',2);
  }
  c.restore();
}
function block(c,x,y,w,h,rng,palette=slate,lit='#b1b6a04d',outline=ink){
  const chip=Math.min(h*.36,4+rng()*12);
  stone(c,[[x,y+rng()*4],[x+w-chip,y],[x+w,y+chip],[x+w-1,y+h-2],
    [x+chip,y+h],[x,y+h-chip]],pick(rng,palette),rng,lit,outline);
}
function wall(c,x,y,w,h,rng,palette=slate,lit='#b1b6a04d',outline=ink){
  for(let j=0;j<h;j+=63){
    for(let i=j%2?-55:0;i<w;){
      const len=81+rng()*105;
      block(c,x+i,y+j,len,64,rng,palette,lit,outline);
      i+=len;
    }
  }
}
function moss(c,x,y,n,rng,dry=false){
  const tones=dry?['#3a2e25','#4b3d2e','#2c221c','#574534']:['#343d30','#51573b','#252f29','#676747'];
  for(let i=0;i<n;i++){
    const a=x+rng()*n*2,b=y+rng()*9,l=rng()*12;
    fill(c,polygon([[a,b],[a-3,b-4],[a-3+l,b-7],[a+4+l,b-3],[a-1+l,b+1],[a-2+l,b+1+rng()*10]]),pick(rng,tones));
  }
}
function vine(c,x,y,len,rng,dry=false){
  const leaves=dry?['#2a1e1a','#3c2b23','#4f3c2d']:['#1a251f','#293526','#444938'];
  c.save();c.translate(x,y);
  let a=0;
  for(let i=0;i<len;i+=18){
    const b=a+(rng()-.42)*12;
    line(c,`M${a} ${i-1}L${b} ${i+18}`,dry?'#231716':'#1a201d',2+4*(1-i/len));
    for(let j=0;j<(rng()<.42?0:2);j++){
      c.save();c.translate(b,i+18);c.scale(j?-1:1,1);c.rotate(rng()*.9-.5);
      fill(c,'M0 0Q12 -5 15 7L20 13Q5 13 0 0Z',pick(rng,leaves));
      line(c,'M0 0L10 6',dry?'#69533e':'#64664b',1);c.restore();
    }
    a=b;
  }
  c.restore();
}
function banner(c,x,y,w,len,rng){
  c.save();c.translate(x,y);
  // Wrought-iron rod and weathered bronze finials.
  line(c,`M${-w*.62} 0H${w*.62}`,crimsonInk,9);
  line(c,`M${-w*.58} -1H${w*.58}`,'#7d6546',2.2);
  const hw=w*.48;
  const slit=len*(.54+rng()*.18);
  const mid=len*(.82+rng()*.12);
  const body=`M${-hw} 4H${hw}L${hw+3} ${len*.55}L${hw-6} ${len}L${hw*.22} ${slit}L${-hw*.12} ${mid}L${-hw*.52} ${slit+16}L${-hw-2} ${len*.92}L${-hw-4} ${len*.44}Z`;
  fill(c,body,'#5c1c20');
  c.save();c.clip(new Path2D(body));
  // Matte cloth folds & weathered stains (strictly low-saturation crimson).
  fill(c,`M${-hw-6} 0H${-hw*.18}L${-hw*.34} ${len}H${-hw-6}Z`,'#3d1216');
  fill(c,`M${hw*.26} 0H${hw+6}V${len}H${hw*.14}Z`,'#3d1216c8');
  fill(c,`M${-hw*.08} 0H${hw*.16}L${hw*.08} ${len}H${-hw*.18}Z`,'#280c0f7a');
  // Subtle antique bronze cipher trim along top and vertical center.
  line(c,`M${-hw} 18H${hw}`,'#8b7049a8',3);
  line(c,`M0 32V${slit-18}`,'#8066427a',2.2);
  fill(c,`M0 ${len*.26}L10 ${len*.33}L0 ${len*.40}L-10 ${len*.33}Z`,'#866b4682');
  // Torn dust/fray chips.
  for(let i=0;i<10;i++){
    const a=(rng()-.5)*w*.85,b=16+rng()*(len*.75);
    fill(c,`M${a} ${b}l${6+rng()*14} ${rng()*5-2}l-5 5Z`,i%2?'#1d090b55':'#8c4a4626');
  }
  c.restore();
  line(c,body,crimsonInk,3.2);
  c.restore();
}
function chain(c,x,y,n,lean){
  c.save();c.translate(x,y);c.rotate(lean);
  for(let i=0;i<n;i++){
    c.beginPath();c.ellipse(0,0,i%2?5:2,11,0,0,i===n-1?4.5:TAU);
    c.strokeStyle='#140d0f';c.lineWidth=5;c.stroke();
    c.strokeStyle='#856d4e';c.lineWidth=1.25;c.stroke();
    c.translate(0,16);
  }
  c.restore();
}
function shafts(c,rng,beams,tint='#d1d9ce',mote='#e3e3c749'){
  for(const [x,dx,width] of beams){
    c.save();c.translate(x,0);c.transform(1,0,dx/640,1,0,0);
    const g=c.createLinearGradient(-width*.2,0,width*1.3,0);
    for(const [f,a] of [[0,'00'],[.22,'0c'],[.46,'19'],[.64,'12'],[1,'00']])g.addColorStop(f,tint+a);
    c.fillStyle=g;c.fillRect(-width*.2,0,width*1.5,630);
    for(let j=0;j<73;j++){
      c.fillStyle=j%3?mote:tint+'22';
      c.fillRect(rng()*width,rng()*564,.8+rng()*2,1+rng()*2);
    }
    c.restore();
  }
}
function mist(c,rng,y,color,count){
  for(let i=0;i<count;i++){
    glow(c,rng()*1664,y+(rng()-.5)*160,135+rng()*313,color,.11,.06+rng()*.19);
  }
}

// The left spring of a collapsed vault. The keystones are lost above the
// opening. Oblique courses meet at the pier, then fan out toward the break.
function ruin(c,rng){
  const warmLit='#a6867a38';
  fill(c,'M0 0H647L554 77L505 95L518 122L392 215L372 355L423 493L359 660H0Z','#191013');
  c.save();c.clip(new Path2D('M0 0H603L291 269L313 630H0Z'));
  wall(c,-20,-25,660,680,rng,crimsonBasalt,warmLit,crimsonInk);
  c.restore();
  const joint=(t,s)=>[407+324*t*t-s*(1-.58*t),299-315*t-s*.88*t];
  for(let i=0;i<8;i++){
    const a=i/10,b=a+.1;
    const tip=joint(b,0),base=joint(a,0);
    stone(c,[joint(b,113),tip,[tip[0]-2,tip[1]+7],base,joint(a,113)],pick(rng,crimsonSlate),rng,warmLit,crimsonInk);
    line(c,polygon([base,tip,[tip[0]-6,tip[1]-3],[base[0]-8,base[1]-3]]),'#96756b5e',2);
  }
  for(let i=0;i<6;i++) block(c,309,317+i*57,103,58,rng,crimsonSlate,warmLit,crimsonInk);
  fill(c,'M306 315H346L341 631H306Z','#10070a7e');
  for(const [y,x,w,h] of [[276,270,175,19],[294,285,143,22],[315,293,132,10],[567,291,138,22],[588,273,160,32],[618,257,184,31]]){
    block(c,x,y,w,h,rng,crimsonSlate,warmLit,crimsonInk);
  }
  // Heavy, unlit right wall. A narrow reveal catches skylight on the inner edge.
  const edge='M1161 -12L1187 71L1264 102L1243 165L1273 209L1268 273L1326 277L1344 408L1319 448L1291 565L1190 646H1680V-12Z';
  fill(c,edge,'#160d10');
  c.save();c.clip(new Path2D(edge));
  wall(c,1131,-28,555,702,rng,crimsonBasalt,warmLit,crimsonInk);
  fill(c,'M1390 -10L1475 97L1440 130L1489 140L1521 537L1401 645H1680V-10Z','#11080ba6');
  fill(c,'M1160 0L1390 54L1332 266L1388 288L1412 470L1277 558H1135Z','#a078721a');
  c.restore();
  line(c,edge,'#120a0d',6);
  for(const [x,y,w,h] of [[1192,66,193,37],[1238,108,124,41],[1251,164,103,89],[1262,249,127,24],[1313,274,90,97],[1323,371,83,68]]){
    block(c,x,y,w,h,rng,crimsonSlate,warmLit,crimsonInk);
  }
  // Weathered matte dark-crimson spire banners hanging from the broken stone courses.
  banner(c,245,148,74,238,rng);
  banner(c,1434,124,68,214,rng);
  chain(c,523,81,10,-.105);chain(c,1265,91,5,.15);
  for(const a of [[207,0,260],[458,73,92],[501,52,126],[345,286,92],[1240,78,162],[1282,152,74]])vine(c,...a,rng,true);
  for(const a of [[275,278,44],[307,570,40],[1241,159,24],[590,48,16],[1330,371,22]])moss(c,...a,rng,true);
  fill(c,'M0 0H126L149 115L128 302L188 351L222 604L315 654H0Z','#0f080aa8');
  shafts(c,rng,[[820,-352,135],[1007,-372,59]],'#c8b1a6','#d8c2aa3d');
}
function chasm(c,rng){
  // Receding broken spire aqueducts veiled in dark-crimson mist.
  fill(c,'M0 0H838L801 28L747 45L721 90L678 94L584 190L511 202L470 423H0ZM987 0H1664V550H1167L1182 367L1141 186L1074 144L1051 59Z','#251419');
  for(const [x,y,s,tone] of [[572,125,.58,'#4c2a30'],[851,89,.87,'#412329'],[925,224,.46,'#351c21'],[625,305,1.06,'#2a161b']]){
    c.save();c.translate(x,y);c.scale(s,s);
    fill(c,'M-35 720V37L-46 27L-44 15L-28 13L-20 -44L17 -12L20 0L41 -17L35 21H42V38H33V720Z',tone);
    fill(c,'M-25 700L-21 39H-6L-5 700Z','#12080b26');
    fill(c,'M30 193Q34 56 236 10L234 41Q56 93 58 246L32 338Z',tone);
    c.restore();
    mist(c,rng,y+149,'#5a3138',7);
  }
  fill(c,'M0 146L267 198L453 150L504 193L532 185L556 302L490 369L519 533L669 552L770 638H0ZM1664 0H1206L1158 91L1146 173L1061 271L1092 432L1020 555L812 628H1664Z','#1e1114');
  line(c,'M481 214Q885 572 1198 132M522 271Q900 605 1198 132','#2f1b20',3);
  mist(c,rng,481,'#49272d',24);
}
function skyline(c,rng){
  mist(c,rng,142,'#b6bcb8',37);mist(c,rng,203,'#192831',21);
  for(let j=0;j<3;j++){
    const tone=['#536268','#37474e','#232f35'][j];
    for(let x=-48;x<1700;){
      const w=65+rng()*114, y=231+93*j+rng()*102;
      const spire=rng()<.29,h=spire?154+rng()*99:45+rng()*71;
      c.save();c.translate(x,y);
      fill(c,`M-7 1L${w*.51} -${h}L${w+7} 0H${w}V420H0V0Z`,tone);
      fill(c,`M${w*.51} -${h}L${w+5} 0H${w*.48}Z`,'#0c151b4d');
      line(c,`M-7 0h${w+16}M-3 7h${w+5}`,tone,5);
      if(spire){
        line(c,`M${w*.51} -${h-9}v-48m-8 14h16`,tone,3);
        for(let i=0;i<3;i++){
          const a=w*(.21+i*.24);
          fill(c,`M${a} 58v-34l5 -8l5 8v34Z`,rng()>.91?'#a69470':'#16242b6c');
        }
      }else{
        c.fillStyle=tone;c.fillRect(12,-h*.8,12,h*.8);
        c.fillStyle='#0f1d216b';c.fillRect(7,11,w-14,4);
      }
      c.restore();x+=w*.9;
    }
    mist(c,rng,314+j*90,'#9bacae',15);
  }
}
function city(c,rng){
  fill(c,'M0 0H287L314 365Q483 417 729 409V454Q485 459 315 402L339 625H0ZM1664 0H1438L1414 97H1399V355L1347 500L1245 660H1664Z','#1c282c');
  line(c,'M150 24Q617 412 1441 46M233 0Q973 351 1431 56','#283336',4);
  for(let i=0;i<7;i++)block(c,223,87*i-6,109,88,rng,basalt);
  for(let x=0;x<1664;x+=116)block(c,x,546,115,110,rng,basalt);
  for(let x=0;x<1664;x+=189)block(c,x,523,190,28,rng);
  line(c,'M1277 534V251L1265 237L1250 251V284M1277 269Q1265 314 1239 282V324',ink,10);
  line(c,'M1274 525V253L1266 242','#756950',2.5);
  line(c,'M1219 329L1239 305L1259 329L1253 365H1226Z',ink,5);
}

function shelves(c,rng,x,y,w,rows,s){
  const spines=['#58483c','#4a3b2d','#766953','#75604b','#433f32','#604239','#474c45','#927f5d'];
  c.save();c.translate(x,y);c.scale(s,s);
  c.fillStyle='#201c19';c.fillRect(0,0,w,rows*81);
  for(let i=0;i<rows;i++){
    const base=i*81+75;
    for(let a=13;a<w-33;){
      const b=9+rng()*19,h=36+rng()*35;
      c.save();c.translate(a,base);c.rotate(rng()>.9?.21:rng()*.04);
      c.fillStyle=pick(rng,spines);c.fillRect(0,-h,b-2,h);
      c.fillStyle='#14131040';c.fillRect(b*.53,-h,b*.44,h);
      c.fillStyle='#ceb98d6a';c.fillRect(2,5-h,b-6,2);c.fillRect(1,-8,b-5,3);
      if(rng()<.42)c.fillRect(4,12-h,b-9,11);
      c.restore();a+=b;
    }
    c.fillStyle='#35291e';c.fillRect(-6,base,w+12,13);
    line(c,`M-6 ${base}h${w+10}`,'#816746',3);
    line(c,`M5 ${base+12}h${w-5}`,'#141313',5);
  }
  for(const a of [0,w-12]){
    c.fillStyle='#392d24';c.fillRect(a,0,15,rows*81);
    c.fillStyle='#69533b';c.fillRect(a+2,0,2,rows*81);
  }
  c.restore();
}
function library(c,rng){
  for(let i=0;i<6;i++) shelves(c,rng,i*294,-8,396,12,.74);
  c.fillStyle='#271e15a1';c.fillRect(0,0,1664,680);
  fill(c,'M663 627V78L783 13H960L1051 78V627Z','#423a2e');
  fill(c,'M687 543V134Q704 59 859 5Q980 61 1017 138V543Z','#8d8874');
  line(c,'M859 6V535M691 180H1017M691 325H1017M780 44V525M935 44V525','#39342c',15);
  mist(c,rng,397,'#a49275',27);
}
function stacks(c,rng){
  for(const a of [[0,0,343,8,1],[342,-45,289,9,1],[1071,-61,297,9,1],[1374,-43,310,8,1.2]])shelves(c,rng,...a);
  fill(c,'M0 0H1664V656H0Z',wash(c,0,656,['#171716ba','#1a171447','#16151395']));
  for(const x of [327,621,1058,1358]){
    line(c,`M${x} -10V640`,'#201a17',33);
    line(c,`M${x+6} -10V640`,'#523d2b',7);
    line(c,`M${x+11} -10V640`,'#85684c',2);
  }
  // A leaning ladder and loose, folded folios break the shelf rhythm.
  c.save();c.transform(1,0,-.23,1,554,105);
  for(let i=0;i<12;i++)line(c,`M0 ${31+i*46}H86`,'#362a1f',13);
  line(c,'M0 0V549M86 0V549','#1e1914',19);
  line(c,'M3 0V549M89 0V549','#645039',7);c.restore();
  for(let i=0;i<23;i++){
    c.save();c.translate(381+rng()*887,481+rng()*161);c.rotate(rng()*.94-.46);
    fill(c,'M-30 3Q-16 -8 -6 -3L32 -9L21 5L-22 11Z','#978665');
    line(c,'M-19 1L7 -1M-10 4L5 2','#5c4937',1.4);c.restore();
  }
  shafts(c,rng,[[854,-441,181]]);
}
function fissure(c,rng,points,width){
  const seam=new Path2D();seam.moveTo(...points[0]);
  for(const [x,y] of points.slice(1))seam.lineTo(x,y);
  line(c,seam,'#667b861c',width*11);line(c,seam,'#0b111b',width*4);
  line(c,seam,'#a0b0b0',width);
  for(const [x,y] of points.slice(1,-1)){
    c.save();c.translate(x,y);c.rotate(rng()*TAU);
    line(c,'M0 0L14 -28L46 -36L51 -67L82 -88','#82999a',width*.43);
    line(c,'M46 -36L73 -28L78 -39','#899a9b86',width*.36);
    for(let i=0;i<12;i++)c.fillStyle='#aab3b18d',c.fillRect(rng()*50-18,rng()*63-29,rng()*2+1,2);
    c.restore();
  }
}
function fault(c,rng){
  mist(c,rng,247,'#56697b',29);
  fissure(c,rng,[[346,-8],[455,88],[432,154],[622,178],[667,249],[844,324],[911,435],[1009,450],[1357,664]],2.5);
  fissure(c,rng,[[846,326],[913,236],[998,211],[1012,124],[1178,91],[1229,-8]],1.6);
  fissure(c,rng,[[135,573],[218,452],[398,421],[433,331],[559,274],[623,179]],1);
  fill(c,'M643 162L853 305L1008 178L907 288L851 336L818 323Z','#0d1722');
  line(c,'M663 183L849 316L915 262','#c0c4bb8c',2.4);
}
function drift(c,rng){
  for(let i=0;i<47;i++){
    c.save();c.translate(rng()*1664,rng()*607);c.rotate(rng()*TAU);
    const s=.16+rng()**3*1.23;c.scale(s,s);
    fill(c,'M-53 -32L-8 -58L42 -43L22 11L-18 52Z','#121b26');
    fill(c,'M-51 -32L-8 -57L42 -43L-16 -18Z','#43505b');
    fill(c,'M-16 -18L42 -43L20 11L-18 52Z','#23313c');
    line(c,'M-50 -32L-8 -56L38 -44','#75848b',2);
    c.restore();
  }
}
function sanctuary(c,rng){
  for(let i=0;i<18;i++){
    const x=i*99, h=129+Math.abs(8-i)*29;
    fill(c,`M${x} 636V${h}l39 -121l38 118V636Z`,i%2?'#24151a':'#1a0f13');
    line(c,`M${x+35} ${h-61}v462`,'#3a2329',4);
  }
  mist(c,rng,430,'#562e35',12);
  c.save();c.translate(838,245);
  const ring=(r,w,tone,a=0,b=TAU)=>{
    c.beginPath();c.arc(0,0,r,a,b);c.lineWidth=w;c.strokeStyle=tone;c.stroke();
  };
  for(const [r,w] of [[244,16],[229,3],[193,10],[174,3],[89,9]]){
    ring(r,w+6,'#150c0f');ring(r,w,'#6c573c');ring(r-2,1.8,'#9d8358');
    for(let j=0;j<12;j++){
      const a=rng()*TAU;ring(r,w*.68,'#4f252b',a,a+rng()*.31);
    }
  }
  for(let i=0;i<60;i++){
    c.rotate(TAU/60);
    if(i%5===0){
      fill(c,'M-8 -232L0 -257L8 -232L0 -190Z','#7c6443');
      line(c,'M-7 -232L0 -253L6 -232M0 -188V-94','#9a7f56',3);
      line(c,'M-14 -148L0 -182L13 -148L0 -136Z','#5e2c31',4);
    }else line(c,'M0 -221V-208','#7c6844',3);
  }
  c.rotate(.42);
  for(const s of [1,-1]){
    c.scale(s,s);fill(c,'M-14 0L0 -220L16 0Z','#594833');
    line(c,'M0 -206L11 -16','#a4885a',3);
  }
  ring(29,20,'#452227');ring(41,3,'#846b46');c.restore();
}
function throne(c,rng){
  const lit='#9f836830';
  for(const x of [51,237,1303,1480]){
    for(let i=0;i<8;i++)block(c,x,i*85-19,152,86,rng,obsidianCrimson,lit,crimsonInk);
    fill(c,`M${x+2} 0h98V584h-98Z`,'#12090d85');
    for(const y of [58,81,512,539,569])block(c,x-16,y,184,26,rng,obsidianCrimson,lit,crimsonInk);
  }
  for(let i=-4;i<=4;i++){
    const x=839+i*40,y=275+37*Math.abs(i);
    const d=`M${x-19} 606V${y}l19 -58l19 55V606Z`;
    fill(c,d,'#26161b');line(c,d,'#120a0d',5);
    fill(c,`M${x} ${y-48}l14 50V570h-14Z`,'#160c10');
    line(c,`M${x-15} ${y+6}l15 -44V${y+46}`,'#826a47',2.7);
  }
  for(let i=0;i<5;i++)block(c,546+i*34,618-i*23,580-i*68,25,rng,obsidianCrimson,lit,crimsonInk);
  for(const x of [610,1018])block(c,x,411,59,161,rng,obsidianCrimson,lit,crimsonInk);
}
const murals={
  corridor:[chasm,ruin], 'human-city':[skyline,city], archive:[library,stacks],
  void:[fault,drift], 'final-lee':[sanctuary,throne],
};
function backdrop(theme,p,rng,plane){
  return bitmap(1664,680,(c,w,h)=>{
    const darkCrimson=theme==='corridor'||theme==='final-lee';
    if(!plane){
      const stops=theme==='corridor'
        ? ['#170d11','#29161b','#3a1f24','#221216']
        : theme==='final-lee'
          ? ['#120a0d','#241318','#3a1f25','#160c10']
          : [p[0],p[1],p[1],p[0]];
      c.fillStyle=wash(c,0,h,stops);c.fillRect(0,0,w,h);
    }
    murals[theme][plane](c,rng);
    if(plane){
      c.fillStyle=wash(c,437,212,darkCrimson
        ? ['#160c0f00','#120a0d45','#12090cd9']
        : ['#14191900','#1014163e','#101416d9']);
      c.fillRect(0,437,w,250);
      const rubblePal=theme==='corridor'?crimsonBasalt:theme==='final-lee'?obsidianCrimson:basalt;
      const rubbleLit=darkCrimson?'#9e7f722e':'#b1b6a04d';
      const rubbleInk=darkCrimson?crimsonInk:ink;
      for(let i=0;i<90;i++){
        const x=rng()*w,sz=6+38*(Math.abs(x-w*.5)/w+.21)*rng();
        block(c,x,639-sz+rng()*10,sz*2,sz,rng,rubblePal,rubbleLit,rubbleInk);
      }
    }
    brushTexture(c,rng,w,h,plane ? .53 : .35);
  });
}

function paving(theme,rng){
  return bitmap(1664,538,(c,w,h)=>{
    const darkCrimson=theme==='corridor'||theme==='final-lee';
    const tones=theme==='void'?['#26303a','#313d45','#333a41']:
      theme==='archive'?['#514a3f','#483e33','#3c3730']:
      theme==='final-lee'?obsidianCrimson:
      theme==='corridor'?crimsonSlate:slate;
    const tileLit=theme==='corridor'?'#ad8b7d34':theme==='final-lee'?'#a88e6d2e':'#bbb89d3a';
    const tileInk=darkCrimson?crimsonInk:ink;
    c.fillStyle=theme==='corridor'?'#170d10':theme==='final-lee'?'#130a0e':'#16191b';
    c.fillRect(0,0,w,h);
    let row=0;
    for(let y=0;y<h;row++){
      const dy=18+row*9;
      // Shared joints on each course converge on a single vanishing point.
      const at=(u,z)=>793+u*(97+z*.56);
      let u=-10+row%2*.54;
      while(at(u,y)<w){
        const v=u+.83+rng()*.61;
        if(at(v,y)>=0){
          const x=at(u,y),b=at(v,y),l=at(u,y+dy),r=at(v,y+dy);
          const chip=3+rng()*9;
          stone(c,[[x+3,y+2],[b-chip,y+1],[b+1,y+5],[r-3,y+dy-2],
            [l+chip,y+dy-1],[l+1,y+dy-6]],pick(rng,tones),rng,tileLit,tileInk);
          if(rng()<.20 && theme==='corridor')moss(c,x,y,4+Math.floor(rng()*7),rng,true);
        }
        u=v;
      }
      y+=dy;
    }
    for(let i=0;i<114;i++){
      const x=rng()*w,y=rng()**2*406,s=2+rng()*10;
      const chip=new Path2D();
      chip.moveTo(x,y);chip.lineTo(x+s,y-4);
      const rim=new Path2D(chip);
      chip.lineTo(x+s+6,y+1);chip.lineTo(x+s-1,y+4);chip.closePath();
      fill(c,chip,darkCrimson?'#170c0fad':'#171916ad');
      line(c,rim,darkCrimson?'#8a7068':'#888779',1.3);
    }
    brushTexture(c,rng,w,h,.65);
    c.fillStyle=wash(c,0,h,darkCrimson
      ? ['#140a0d8a','#1a0f120e','#150b0e6b','#0f070aea','#0b0608']
      : ['#10191c8a','#171a190d','#1718186b','#0e1013ea','#0c1012']);
    c.fillRect(0,0,w,h);
  });
}
let holderInk,flameInk;
function torch(){
  holderInk??=bitmap(58,84,c=>{
    line(c,'M29 74V24M29 57L8 36M29 57L51 36','#151618',8);
    line(c,'M27 55L7 33M31 54L51 33','#685839',2);
    fill(c,'M5 17H53L44 39H14Z','#211f1d');
    line(c,'M5 17H53M13 37H44','#957044',3);
    line(c,'M12 14L16 34M23 14L25 33M35 14L33 33M46 14L42 34','#322920',4);
  });
  flameInk??=bitmap(40,64,c=>{
    fill(c,'M20 63Q1 57 6 33L13 41Q9 20 24 2Q19 21 30 33L34 24Q40 55 20 63Z','#a66838');
    fill(c,'M19 61Q8 54 16 33L19 40L23 20Q31 47 26 53L30 49Q29 60 19 61Z','#d1a259');
    fill(c,'M19 60Q14 54 21 42L25 56Z','#ebd299');
  });
  return {holder:new Layer(holderInk).pivot(29,17),flame:new Layer(flameInk).pivot(20,61)};
}

// The same four wide fog quads cross the stage every frame. Trim only the
// transparent margins, leaving two texels for filtering and the old pivot.
function fogSprite(rng,color){
  const puffs=[];
  let left=512,right=0,top=144,bottom=0;
  for(let i=0;i<19;i++){
    const x=101+rng()*310,y=55+rng()*30,r=52+rng()*60;
    puffs.push({x,y,r});
    left=Math.min(left,x-r);right=Math.max(right,x+r);
    top=Math.min(top,y-r*.31);bottom=Math.max(bottom,y+r*.31);
  }
  const x0=Math.max(0,Math.floor(left)-2),y0=Math.max(0,Math.floor(top)-2);
  const x1=Math.min(512,Math.ceil(right)+2),y1=Math.min(144,Math.ceil(bottom)+2);
  const ink=bitmap(x1-x0,y1-y0,c=>{
    for(const {x,y,r} of puffs)glow(c,x-x0,y-y0,r,color,.14,.31);
  });
  return {ink,pivotX:256-x0,pivotY:72-y0};
}

// Lowering both saturation and alpha also works for the 2D backend, which
// shares these very same premultiplied sprites and lightAt() values.
const lightInks=new Map();
function reflect(color){
  if(!/^#[a-f\d]{6}$/i.test(color))return '#b7aa92';
  const rgb=color.slice(1).match(/../g).map(h=>parseInt(h,16));
  const gray=rgb[0]*.29+rgb[1]*.6+rgb[2]*.11;
  return '#'+rgb.map(n=>Math.round(.45*n+.47*gray).toString(16).padStart(2,'0')).join('');
}
export function lightSprite(color){
  if(!lightInks.has(color)){
    if(lightInks.size>=24)lightInks.delete(lightInks.keys().next().value);
    lightInks.set(color,bitmap(256,256,c=>{
      const g=c.createRadialGradient(128,128,0,128,128,128);
      g.addColorStop(0,color);g.addColorStop(.46,color+'61');g.addColorStop(1,color+'00');
      c.fillStyle=g;c.fillRect(0,0,256,256);
    }));
  }
  const layer=new Layer(lightInks.get(color)).pivot(128,128);
  layer.additive=true;
  return layer;
}
const decalInks=new Map();
function decal(kind,rng){
  // Scorch marks are individually seeded. The other designs share immutable ink.
  const key=kind==='slash'||kind==='rune'||kind==='scorch'?kind:'ring';
  if(decalInks.has(key))return decalInks.get(key);
  const ink=bitmap(258,118,c=>{
    c.translate(129,59);
    if(kind==='scorch'){
      for(let n=0;n<32;n++)glow(c,rng()*120-60,rng()*38-19,9+rng()*39,'#0c0c0a',.74,.52);
    }else if(kind==='slash'){
      c.translate(-12,-8);
      for(let n=0;n<3;n++){
        const d='M-104 27L-23 -6L-11 -4L102 -33L18 0L-6 0Z';
        line(c,'M-102 30L-18 -1L-7 1L98 -29','#8b7870',2);
        fill(c,d,'#140c0f');c.translate(12,13);
      }
    }else{
      c.scale(1,.45);
      for(let i=0;i<8;i++){
        c.rotate(TAU/8);
        c.beginPath();c.arc(0,0,88,.11,.72);
        c.strokeStyle='#a18c58';c.lineWidth=4;c.stroke();
        line(c,kind==='rune'?'M-23 -84L0 -32L23 -84M0 -104V-69':'M0 0V-94M-19 -63L0 -43L19 -63','#bca371',3);
      }
    }
  });
  if(key!=='scorch')decalInks.set(key,ink);
  return ink;
}

const emberInks=new Map();
export class DungeonScene {
  constructor(theme='corridor',seed=0){
    this.theme=Object.hasOwn(murals,theme)?theme:'corridor';
    this.rng=createVisualRng(hashKey(this.theme)^seed);
    const p=palettes[this.theme];
    this.color=p[2];
    this.root=new Layer();
    this.far=this.root.add(new Layer(backdrop(this.theme,p,this.rng,0)));
    this.middle=this.root.add(new Layer(backdrop(this.theme,p,this.rng,1)));
    this.walls=this.root.add(new Layer());
    this.ground=this.root.add(new Layer(paving(this.theme,this.rng)));
    this.marks=this.root.add(new Layer());
    this.lightLayer=this.root.add(new Layer());
    this.air=new Layer();
    this.torches=p[3].map(([x,y,size])=>{
      const {holder,flame}=torch();
      this.walls.add(holder);this.walls.add(flame);
      const halo=this.walls.add(lightSprite(p[2]));
      return {holder,flame,halo,x,y,size};
    });
    const fog=fogSprite(this.rng,p[1]);
    this.fog=Array.from({length:4},()=>this.air.add(new Layer(fog.ink).pivot(fog.pivotX,fog.pivotY)));
    const dotTone=(this.theme==='corridor'||this.theme==='final-lee')?'#cfa98b':'#d3ceb3';
    if(!emberInks.has(dotTone))emberInks.set(dotTone,bitmap(12,12,c=>fill(c,'M3 4L8 2L10 7L5 10Z',dotTone)));
    const dot=emberInks.get(dotTone);
    this.embers=Array.from({length:23},()=>({
      node:new Layer(dot).pivot(6,6),speed:.047+this.rng()*.071,
      offset:this.rng(),x:this.rng(),dx:this.rng()-.5,
    }));
    this.time=0;
    this.decals=[];
    this.lights=[];
  }
  emit(e,layout){
    if(e.type==='decal_spawn'){
      const node=this.marks.add(new Layer(decal(e.kind,this.rng)).pivot(129,59));
      this.decals.push({node,x:e.x/layout.width,y:e.y/layout.height,life:4.8});
      if(this.decals.length>24){this.decals.shift();this.marks.children.shift();}
    }else if(e.type==='spell_light'){
      const color=reflect(e.color);
      const node=this.lightLayer.add(lightSprite(color));
      const duration=Math.max(.035,(e.durationMs??160)/1000);
      this.lights.push({node,duration,life:duration,x:(e.x??layout.width/2)/layout.width,
        y:(e.y??layout.height*.52)/layout.height,intensity:Math.min(1,e.intensity??.55),color});
      if(this.lights.length>6){this.lights.shift();this.lightLayer.children.shift();}
    }
  }
  lightAt(rect){
    const ambient=(this.theme==='corridor'||this.theme==='final-lee')?'#a3837d':'#98a7a6';
    let color=ambient,direction=rect.cx<this.width*.5?1:-1,strength=.112;
    for(const f of this.torches){
      const dist=Math.hypot(rect.cx-f.holder.x,rect.cy-f.holder.y);
      const value=.24*Math.max(0,1-dist/(this.unit*323));
      if(value>strength){
        strength=value;color=this.color;direction=rect.cx<f.holder.x?1:-1;
      }
    }
    for(const l of this.lights){
      const dist=Math.hypot(rect.cx-l.node.x,rect.cy-l.node.y);
      const power=l.node.alpha*1.93*Math.max(0,1-dist/(this.unit*412));
      if(.112+power>strength){
        color=l.color;direction=rect.cx<l.node.x?1:-1;strength=.112+power;
      }
    }
    return {color,direction,strength};
  }
  update(dt,layout,camera,quality){
    this.time+=dt;
    const t=this.time,{width:w,height:h}=layout;
    this.width=w;
    const floor=Math.min(h*.78,Math.max(h*.41,(layout.heroAnchor?.bottomY??h*.68)-h*.085));
    const unit=this.unit=Math.min(w/1100,h/710);
    const sway=2.8*Math.sin(t*.22);
    this.far.at(-w*.02+sway+camera.x*.1,-6+camera.y*.1).scale(w/1600,(floor+20)/640);
    this.middle.at(-w*.02+sway*.4+camera.x*.43,-5+camera.y*.43).scale(w/1600,(floor+10)/642);
    this.ground.at(-w*.02+camera.x,floor+camera.y).scale(w/1600,(h-floor+10)/538);
    this.marks.at(camera.x,camera.y);
    for(const f of this.torches){
      const x=this.middle.x+this.middle.sx*f.x,y=this.middle.y+this.middle.sy*f.y;
      const flicker=Math.sin(12*t+f.x)*.078+.06*Math.cos(23*t+f.x*.2)+.04*Math.cos(31*t);
      const s=unit*f.size;
      f.holder.at(x,y).scale(s*.69);
      f.flame.at(x,y).scale(s*(.56-flicker*.3),s*(.54+flicker));
      f.flame.rotation=.095*Math.sin(7*t+f.x);
      f.halo.at(x,y-s*16).scale(s*(.72+flicker*.31),s*.81);
      f.halo.alpha=.163+flicker*.19;
    }
    for(let i=this.decals.length-1;i>=0;i--){
      const d=this.decals[i];d.life-=dt;
      d.node.at(d.x*w,d.y*h).scale(unit*.64);
      d.node.alpha=Math.min(.69,d.life*d.life*.27);
      if(d.life<=0){this.decals.splice(i,1);this.marks.children.splice(i,1);}
    }
    for(let i=this.lights.length-1;i>=0;i--){
      const l=this.lights[i];l.life-=dt;
      l.node.at(l.x*w,l.y*h).scale(unit*2.34,unit*1.78);
      l.node.alpha=.26*l.intensity*Math.max(0,l.life/l.duration)**1.48;
      if(l.life<=0){this.lights.splice(i,1);this.lightLayer.children.splice(i,1);}
    }
    for(let i=0;i<this.fog.length;i++){
      const node=this.fog[i];
      node.at((.12+i*.268+.13*Math.sin(t*.115+i))*w,floor+unit*(26+25*Math.cos(t*.17+i)));
      node.scale(w/721,unit*.86);node.alpha=.26;
    }
    const active=quality==='high'?this.embers.length:8;
    if(active!==this.activeParticles){
      this.activeParticles=active;
      this.air.children.length=this.fog.length;
      for(let i=0;i<active;i++)this.air.add(this.embers[i].node);
    }
    for(let i=0;i<active;i++){
      const {node,speed,offset,x,dx}=this.embers[i];
      const u=(offset+t*speed)%1;
      node.at(x*w+unit*(dx*88*u+Math.sin(t*.73+i)*9),floor*(.98-u*.92));
      node.scale(unit*(.15+speed*1.58));node.alpha=Math.sin(Math.PI*u)*.42;
    }
  }
}

