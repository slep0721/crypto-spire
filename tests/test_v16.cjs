'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const html = require('node:fs').readFileSync(require('node:path').join(__dirname,'..','crypto_spire.html'),'utf8');
const noop = () => {};
function element() {
  return {
    style:{setProperty:noop,removeProperty:noop}, classList:{add:noop,remove:noop,toggle:noop,contains:()=>false},
    dataset:{}, children:[], addEventListener:noop, removeEventListener:noop, appendChild:noop, remove:noop,
    setAttribute:noop, removeAttribute:noop, querySelector:()=>null, querySelectorAll:()=>[],
    getBoundingClientRect:()=>({x:0,y:0,left:0,top:0,width:120,height:110,right:120,bottom:110})
  };
}
const storage = new Map();
const env = {
  console, assert, URL, URLSearchParams, TextEncoder, performance, noop,
  document:{...element(),body:element(),documentElement:element(),getElementById:element,
    createElement:element,createElementNS:element,createDocumentFragment:element},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  location:{href:'http://localhost/',protocol:'http:',search:''},navigator:{userAgent:''},
  requestAnimationFrame:noop, cancelAnimationFrame:noop, clearInterval:noop, setInterval:noop, clearTimeout:noop,
  setTimeout:(fn,ms)=>{ if(ms<2000) queueMicrotask(fn); }, addEventListener:noop,removeEventListener:noop,
  matchMedia:()=>({matches:false,addEventListener:noop}),Audio:class {addEventListener(){} pause(){} play(){return Promise.resolve();}}
};
env.window = env;
vm.createContext(env);
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],env,{filename:'crypto_spire.html'});
// Keep turn resolution, drawing, relics, intent selection and card costs in the game engine.
for (const name of ['renderCombat','renderHand','showScreen','updateTopBar','updateTimer','saveFloorSnapshot',
  'showTurnBanner','pulseAura','popUnitText','spawnSlashVFX','spawnDiscardFly','spawnExhaustEmberVFX','spawnExhaustFly',
  'spawnDamageText','spawnFloatText','triggerUnitClassAnim','playAesNodeVfx','pulseAesSlot',
  'sleep','animSleep','playSfx','scheduleBgmSync','ensureExhaustFxCanvas','getExhaustFxSprites','cancelCardDrag',
  'mpCloseAllySupport','clearWangDialogue','stopWangVoice','stopLeeChamberIntro','showFsToast','spawnBlockVFX']) env[name]=noop;
async function run() {
  const {heroes,cards,relics,enemies,events} = GAME_DATA;
  function setup(id='RSA',seed=1,route='archive') {
    Math.random = createSeededRng(seed);
    const hero = heroes[id];
    G = {hero, hp:hero.maxHp,maxHp:hero.maxHp,gold:99,relics:[hero.relicId],potions:[null,null,null],
      act:1,floor:1,map:{totalFloors:16},act1Variant:route,ascension:0,normalFightCount:0,usedEvents:[],
      act1BossId:actOnePool(route)[0],act1Boss2Id:actOnePool(route)[1],deck:hero.starterDeck.map(id=>cloneCard(id))};
    isBusy=false;
    currentScreenId='scr-combat';
    return G;
  }
  setup();
  const pool = Object.values(cards).filter(c => c.hero === 'RSA' && !c.token);
  const allRsa = Object.values(cards).filter(c => c.hero === 'RSA');
  assert.equal(pool.length,55);
  assert.equal(allRsa.length,56);
  assert.equal(pool.filter(c=>c.mpOnly).length,6);
  assert.equal(heroes.RSA.starterDeck.length,10);
  assert.ok(!availableCardTemplates(true).some(c => c.id === 'rsa_shard'));
  const seenSvgs = new Set();
  for(const card of allRsa) {
    const base = JSON.stringify(card);
    const up = cloneCard(card.id,true);
    assert.ok(up.desc && (up.desc!==card.desc || up.cost<card.cost),card.id);
    assert.equal(restoreDeckCard(up).desc,up.desc);
    assert.equal(JSON.stringify(card),base);
    const artSvg = getCardArtSVG(card.art);
    assert.match(artSvg,/<svg/);
    assert.ok(!seenSvgs.has(artSvg), 'Duplicate RSA card art: ' + card.id);
    seenSvgs.add(artSvg);
  }
  for(const e of enemies.filter(e=>e.id.startsWith('en_ar_'))) {
    const unit = createEncounterRoomData(e.tier,1,e.id).enemies[0];
    assert.match(getEnemySpriteSVG(unit.art),/<svg/);
    for(let i=0;i<12;i++) {
      rollEnemyIntent(unit);
      assert.ok(unit.intent.cat,e.id);
      assert.ok(unit.intent.cat!=='attack'||unit.intent.baseDamage>0,e.id);
    }
  }
  assert.equal(events.filter(e=>e.id.startsWith('ev_ar_')).length,12);
  for (const h of Object.keys(heroes)) {
    setup(h);
    const m = createEncounterRoomData('boss').enemies[0];
    assert.equal(m.mirrorRole,h);
    assert.equal(mpSerializeEnemy(m).mirrorRole,h);
    assert.match(getEnemySpriteSVG(m.art),/<svg/);
  }
  setup();
  G.isMultiplayer=true;
  MP.players=[{heroId:'AES'},{heroId:'RSA'}];
  assert.deepEqual(createEncounterRoomData('boss').enemies.map(e=>e.mirrorRole),['AES','RSA']);
  assert.equal(createEncounterRoomData('boss',2).enemies[0].id,'en_ar_dial');
  MP.players=[];
  winCombat=()=>{G.won=true;isBusy=false;};
  triggerCombatDefeat=()=>{G.lost=true;isBusy=false;};
  async function start(id,seed,enemy,dummy=false) {
    setup(id,seed);
    const room=createEncounterRoomData('enemy',1,enemy);
    if(dummy) room.enemies[0].hp=room.enemies[0].maxHp=10000;
    await startCombatFromSnapshot(room);
    return G.combat;
  }
  const c=await start('RSA',1,'en_ar_wax',true), target=c.enemies[0];
  // 1) Cipher bypasses Artifact, triggers starter relic (+4 block first cipher/turn)
  target.artifact = 2;
  c.hand=['rsa_key','rsa_order','rsa_guard','rsa_rush'].map(id=>cloneCard(id));
  await playCard(0,0); // rsa_key: 5 dmg + 4 cipher, +4 block (rel_postmark)
  assert.equal(target.artifact, 2); // Cipher did NOT consume Artifact
  assert.deepEqual([c.energy,c.block,target.hp,target.cipher],[2,4,9995,4]);
  await playCard(0,0); // rsa_order: 8 cipher + 1 weak (weak consumes 1 artifact, cipher still applies!)
  assert.equal(target.artifact, 1);
  assert.equal(target.cipher, 12);
  // 2) Early Private-Key execution via rsa_rush: 4 dmg brings HP from 16 -> 12, cipher=12 >= 12 => immediate execute +1 energy!
  target.hp = 16;
  c.energy = 1;
  await playCard(1,0); // rsa_rush (0 cost)
  assert.equal(target.hp, 0);
  assert.equal(c.rsaExecCount, 1);
  assert.equal(c.energy, 2); // +1 energy refund on execute

  // 3) Enemy turn-end automatic Doom/Cipher execution (bypasses block)
  const cExec = await start('RSA',3,'en_ar_wax',true), tExec = cExec.enemies[0];
  tExec.hp = 18; tExec.block = 30; tExec.cipher = 18;
  assert.equal(isEnemyCipherLethal(tExec), true);
  await endPlayerTurn();
  assert.equal(tExec.hp, 0);
  assert.equal(cExec.rsaExecCount, 1);

  // 4) Key Shard (0-cost draw 2 exhaust) + Euler Engine (rsa_aurora) + Bell + Castle + Quill relic
  const c2 = await start('RSA',2,'en_ar_wax',true), t2 = c2.enemies[0];
  G.relics.push('rel_rsa_quill');
  c2.hand = [cloneCard('rsa_aurora',true), cloneCard('rsa_bell'), cloneCard('rsa_castle',true), cloneCard('rsa_meteor')];
  c2.energy = 5;
  await playCard(0,-1); // rsa_aurora+ (0 cost): +1 aurora, adds 1 rsa_shard to hand
  assert.equal(c2.rsaPowers.aurora, 1);
  assert.ok(c2.hand.some(x => x.id === 'rsa_shard'));
  await playCard(0,-1); // rsa_bell (1 cost): +5 cipher on shard play
  await playCard(0,-1); // rsa_castle+ (1 cost): +6 block on shard play, retain all block
  assert.deepEqual([c2.rsaPowers.bell, c2.rsaPowers.castle, c2.rsaRetain], [5, 6, Infinity]);
  const shardIdx = c2.hand.findIndex(x => x.id === 'rsa_shard');
  await playCard(shardIdx, -1); // plays shard: +5 cipher, +6 block, -1 cost to next non-shard!
  assert.equal(c2.rsaAuroraDiscount, 1);
  assert.equal(t2.cipher, 5);
  assert.equal(c2.block, 10); // +6 castle+ and +4 rel_postmark (first cipher applied this turn via bell)
  const meteor = c2.hand.find(x => x.id === 'rsa_meteor');
  assert.equal(getCardPlayCost(meteor, c2), 2); // 3 -> 2 discounted by Euler Engine!
  // Test unlimited retain block from rsa_castle+
  c2.block = 80;
  await endPlayerTurn();
  assert.ok(c2.block >= 70);

  // 5) rsa_flood scaling hits with target cipher, rsa_edict scaling dmg, rsa_cache double, rsa_red chain spread
  const c3 = await start('RSA',4,'en_ar_wax',true), t3 = c3.enemies[0];
  const t3b = {...t3, uid:'dummy2', hp:100, maxHp:100, cipher:0};
  c3.enemies.push(t3b);
  t3.cipher = 20; t3.hp = 100;
  assert.equal(calcCardRawDmg(cloneCard('rsa_edict'), t3), 35);
  assert.equal(calcCardRawDmg(cloneCard('rsa_edge'), t3), 10);
  assert.equal(calcCardRawDmg(cloneCard('rsa_edge',true), t3), 15);
  const hpBeforeFlood = t3.hp;
  c3.hand = [cloneCard('rsa_flood')]; c3.energy = 3;
  await playCard(0, 0); // 4 dmg * (3 + 20/10) = 20 dmg
  assert.equal(hpBeforeFlood - t3.hp, 20);
  c3.hand = [cloneCard('rsa_cache', true)]; // 0-cost double cipher: 20 -> 40
  await playCard(0, 0);
  assert.equal(t3.cipher, 40);
  // Chain spread on execute (rsa_red 50%)
  c3.rsaPowers.red = 50;
  t3.hp = 40;
  assert.equal(executeCipherEnemy(c3, t3), true);
  assert.equal(t3.hp, 0);
  assert.equal(t3b.cipher, 20); // 50% of 40 transferred!

  // 6) Multiplayer serialization & co-op support cards
  const sent=[];
  mpBroadcastAllyCardEffect=e=>sent.push(e);
  G.isMultiplayer=true;
  t3b.cipher = 10;
  assert.equal(mpSerializeEnemy(t3b).cipher, 10);
  resolveRsaCard(c3, cloneCard('rsa_mp_pact', true), t3b);
  assert.equal(sent[0].block, 11);
  assert.equal(t3b.cipher, 22); // +12 AOE cipher
  G.isMultiplayer=false;

  // 7) Smoke test every single RSA card (56 cards, upgraded)
  const cSmoke = await start('RSA',5,'en_ar_wax',true), tSmoke = cSmoke.enemies[0];
  for(const card of allRsa) {
    tSmoke.hp = 10000; tSmoke.cipher = 10;
    cSmoke.hand=[cloneCard(card.id,true), cloneCard('rsa_guard')];
    cSmoke.energy=4;
    const playedBefore=cSmoke.playedThisTurn;
    await playCard(0,0);
    assert.equal(cSmoke.playedThisTurn,playedBefore+1,card.id);
    assert.ok(Number.isFinite(cSmoke.energy+cSmoke.block+tSmoke.hp+(tSmoke.cipher||0)),card.id);
  }

  // 8) Forgotten Archive "封頁" (draw -1) status icon & lifecycle
  const cSeal = await start('DES', 19, 'en_ar_eye', true);
  assert.equal(cSeal.enemies[0].intent.archiveSeal, true, 'ar_eye turn 1 should intend archiveSeal');
  assert.notEqual(getStatusIconSVG('archive_seal'), getStatusIconSVG('artifact'), 'archive_seal must have dedicated SVG');
  await endPlayerTurn();
  assert.equal(cSeal.archiveSeal, 0, 'archiveSeal consumed on draw');
  assert.equal(cSeal.archiveSealTurn, 1, 'archiveSealTurn stays visible during affected player turn');
  assert.equal(cSeal.hand.length, 4, 'archiveSeal reduces next turn draw by 1');
  await endPlayerTurn();
  assert.equal(cSeal.archiveSealTurn, 0, 'archiveSealTurn clears after affected turn ends');
  assert.equal(cSeal.hand.length, 5, 'normal draw restored after archiveSeal expires');

  // 9) All status effect icons across the entire game must be 100% unique (zero generic/reused icons)
  const usedStatusKeys = new Set();
  for (const m of __htmlSource.matchAll(/createStatusBadge\([^,]+,\s*'([^']+)'/g)) usedStatusKeys.add(m[1]);
  for (const m of __htmlSource.matchAll(/\b(?:e?tipIco)\('([^']+)'\)/g)) usedStatusKeys.add(m[1]);
  assert.ok(usedStatusKeys.size >= 80, `expected >= 80 distinct status keys, got ${usedStatusKeys.size}`);
  const seenLegacySvgs = new Map();
  const seenOptIds = new Map();
  const seenOptSvgs = new Map();
  const fallbackLegacySvg = getStatusIconSVG('__nonexistent_key__');
  const normalizeSvg = (s) => s.replace(/csoi_\d+_/g, 'csoi_X_');
  for (const key of usedStatusKeys) {
    const legacySvg = getStatusIconSVG(key);
    assert.ok(legacySvg && (key === 'artifact' || legacySvg !== fallbackLegacySvg), `missing legacy status SVG for ${key}`);
    assert.ok(!seenLegacySvgs.has(legacySvg), `duplicate legacy status SVG: ${key} vs ${seenLegacySvgs.get(legacySvg)}`);
    seenLegacySvgs.set(legacySvg, key);

    const optId = __optIcons.mapStatusKey(key);
    assert.notEqual(optId, 'status.generic', `status key ${key} fell back to status.generic`);
    assert.ok(optId.startsWith('status.'), `status key ${key} must map to a dedicated status.* icon, got ${optId}`);
    assert.ok(!seenOptIds.has(optId), `duplicate opt status icon mapping: ${key} and ${seenOptIds.get(optId)} -> ${optId}`);
    seenOptIds.set(optId, key);

    const optSvg = normalizeSvg(__optIcons.render(optId, { size: 20 }));
    assert.ok(!seenOptSvgs.has(optSvg), `duplicate rendered opt status SVG: ${key} vs ${seenOptSvgs.get(optSvg)}`);
    seenOptSvgs.set(optSvg, key);
  }
  for (const rsaKey of ['cipher', 'rsa_power_ward', 'rsa_power_sting', 'rsa_seal_pow', 'rsa_power_income', 'rsa_power_fort', 'rsa_power_aurora', 'rsa_power_quill', 'rsa_dawn_cipher', 'rsa_oath_cipher']) {
    assert.ok(usedStatusKeys.has(rsaKey), `RSA status key ${rsaKey} must be registered and used`);
  }

  // 10) RSA cards that shuffle shards into drawPile use pile-insert animation & insert exact shard count
  const cInj = await start('RSA', 23, 'en_ar_wax', true);
  cInj.enemies[0].hp = 500;
  for (const [cardId, upgraded, expectedShards] of [['rsa_answer', false, 2], ['rsa_gale', false, 2], ['rsa_copy', true, 4]]) {
    cInj.drawPile = [];
    cInj.discardPile = [];
    cInj.hand = [cloneCard(cardId, upgraded)];
    cInj.energy = 3;
    const wrapsSeen = [];
    const origAppend = document.body.appendChild;
    document.body.appendChild = (el) => {
      if (el?.className?.includes('inject-card-wrap')) wrapsSeen.push(el);
      return origAppend(el);
    };
    await playCard(0, -1);
    document.body.appendChild = origAppend;
    assert.equal(wrapsSeen.length, expectedShards, `${cardId} should animate ${expectedShards} shard inserts`);
    const totalShards = [...cInj.drawPile, ...cInj.hand].filter(x => x.id === 'rsa_shard').length;
    assert.equal(totalShards, expectedShards, `${cardId} should insert ${expectedShards} rsa_shard cards`);
  }

  // 11) 密文轉嫁 (rsa_address): copies cipher to another enemy when multi-target, or onto the target itself when solo
  const cCopy = await start('RSA', 29, 'en_ar_wax', true);
  const solo = cCopy.enemies[0];
  solo.hp = 500;
  solo.cipher = 10;
  cCopy.hand = [cloneCard('rsa_address', false), cloneCard('rsa_address', true)];
  cCopy.energy = 3;
  await playCard(0, 0); // 50% of 10 = +5 onto solo -> 15
  assert.equal(solo.cipher, 15, 'rsa_address solo should apply 50% copied cipher onto target');
  await playCard(0, 0); // 100% of 15 = +15 onto solo -> 30
  assert.equal(solo.cipher, 30, 'rsa_address+ solo should apply 100% copied cipher onto target');
  const partner = { ...solo, uid: 'partner_copy', hp: 500, maxHp: 500, cipher: 0 };
  cCopy.enemies.push(partner);
  cCopy.hand = [cloneCard('rsa_address', false)];
  await playCard(0, 0); // 50% of 30 = +15 onto partner, solo stays 30
  assert.equal(solo.cipher, 30, 'rsa_address multi should keep source enemy cipher unchanged');
  assert.equal(partner.cipher, 15, 'rsa_address multi should copy 50% cipher onto another enemy');
  const samples = {};
  for (const a of [0,4]) for (const route of Object.keys(ACT1_POOLS)) {
    const totals=[];
    for (const kind of ['easy','hard','elite','boss']) {
      let vitality=0, attack=0;
      const count = kind==='boss'?3:90;
      for(let i=0;i<count;i++) {
        setup('DES',i*317+71,route);
        G.floor={easy:2,hard:10,elite:10,boss:16}[kind];
        G.normalFightCount=kind==='easy'?0:5;
        G.ascension=a;
        G.act1BossId=actOnePool(route)[i%3];
        const room=createEncounterRoomData(['easy','hard'].includes(kind)?'enemy':kind);
        for(const e of room.enemies) {
          if(route==='archive') assert.match(e.id,/^en_ar_/);
          vitality+=e.hp;
          for(let t=0;t<4;t++) {
            rollEnemyIntent(e);
            if(e.intent.cat==='attack') attack+=e.intent.baseDamage*e.intent.hits;
          }
        }
      }
      totals.push([Math.round(vitality/count),Math.round(attack/count)]);
    }
    samples[a] ??= {};
    samples[a][route] = totals;
    console.log('A'+a,route,'HP / first four intents',totals);
  }
  for(const {archive,corridor,human_city} of Object.values(samples)) {
    archive.forEach((group,i) => group.forEach((value,k) => {
      const reference = (corridor[i][k]+human_city[i][k])/2;
      assert.ok(Math.abs(value-reference)/reference < 0.12, 'Archive encounter outside baseline range');
    }));
  }
  // A fixed, simple policy: use free cards, cover incoming hits, then play attacks.
  const results={};
  const opponents=['en_sniff','en_mod','en_cto','en_hc_guard','en_ar_wax','en_ar_ink','en_ar_page','en_ar_moth','en_ar_eye','en_ar_binder','en_ar_quill','en_ar_folio','en_jam','en_golem','en_hc_knight','en_hc_bell'];
  for (const id of Object.keys(heroes)) {
    let turns=0, damage=0, wins=0;
    const n=48;
    for(let i=0;i<n;i++) {
      const combat=await start(id,100+i,opponents[i%opponents.length]);
      const e=combat.enemies[0];
      for(let t=0;t<10&&!G.won&&!G.lost;t++) {
        turns++;
        for(let j=0;j<10&&!G.won;j++) {
          const need=e.intent.cat==='attack' ? getEnemyAttackHits(e,combat).reduce((a,b)=>a+b,0)-combat.block : 0;
          const score=k=> k.cost>combat.energy||isCardUnplayable(k)?-1 :
            k.cost===0?100: need>2&&k.block>0?70 : k.type==='attack' ? 20+k.damage+(k.cipher||0)+(k.vuln?6:0) : (k.cipher?20+k.cipher+(k.weak?4:0):0);
          const card=combat.hand.slice().sort((a,b)=>score(b)-score(a))[0];
          if(!card||score(card)<0) break;
          await playCard(combat.hand.indexOf(card),0);
        }
        if(!G.won) await endPlayerTurn();
      }
      if(G.won) wins++;
      damage+=G.maxHp-G.hp;
    }
    results[id]={turns:turns/n,hpLost:damage/n,wins};
  }
  console.log('Opening encounters',results);
  assert.equal(results.RSA.wins,48);
  const baseline = [results.DES,results['3DES'],results.AES];
  for (const key of ['turns','hpLost']) {
    const values = baseline.map(r=>r[key]);
    assert.ok(results.RSA[key]>=Math.min(...values) && results.RSA[key]<=Math.max(...values));
  }
}
const timeout=setTimeout(()=>{console.error('Turn failed to settle');process.exitCode=1;},30000);
import('../src/ui/icons/iconRegistry.js')
  .then(({ createIconProvider }) => {
    env.__htmlSource = html;
    env.__optIcons = createIconProvider();
    return vm.runInContext('('+run.toString()+')()', env);
  })
  .then(()=>console.log('[PASS] v1.6'))
  .catch(e=>{console.error(e);process.exitCode=1;})
  .finally(()=>clearTimeout(timeout));
