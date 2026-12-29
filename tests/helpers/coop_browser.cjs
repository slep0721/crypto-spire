// Run with node --experimental-websocket tests/test_chrome_viewports.cjs --coop
module.exports = async function verifyCoop(cdp) {
  // Two independent page contexts, with the production controller and an in-memory transport.
  const check = require('node:assert/strict');
  const { GameRoomController } = await import('../../mp-server/src/room-logic.js');
  const sockets = [];
  let nextId = 0;
  const storage = new Map();
  const room = new GameRoomController({
    storage: { delete: key => storage.delete(key), get: key => storage.get(key), put: (key, value) => storage.set(key, value),
      deleteAll: () => storage.clear() },
    getWebSockets: () => sockets.filter(s => !s.closed),
    setAlarm() {}, deleteAlarm() {}, makeId: () => 'p' + (++nextId), makeToken: () => 'test-' + nextId,
    makeSeed: () => 42, now: () => Date.now()
  });
  await room.initRoom('R8NP');
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  const client = (id, code) => cdp.eval('window.clients[' + id + '].eval(' + JSON.stringify(code) + ')');
  await cdp.eval(`(async()=>{
    window.clients=[window];
    const frame=document.createElement('iframe');
    frame.style='position:fixed;inset:0;width:844px;height:390px;opacity:.01;pointer-events:none';
    const loaded=new Promise(resolve=>frame.onload=resolve);
    frame.src='/index.html';
    document.body.appendChild(frame);
    await loaded;
    clients.push(frame.contentWindow);
  })()`);
  for(let i=0;i<2;i++){
    const socket = { sent:[], send(s){this.sent.push(JSON.parse(s))}, close(){this.closed=true},
      serializeAttachment(a){this.att=a},deserializeAttachment(){return this.att} };
    sockets.push(socket);
    await room.handleConnect(socket,{roomCode:'R8NP',name:'Player'+i,heroId:i?'AES':'DES'});
    await client(i,`HTMLMediaElement.prototype.play = async () => {};
      fastModeEnabled=true;
      window.outbox=[];window.faults=[];
      addEventListener('unhandledrejection',e=>faults.push(String(e.reason?.stack || e.reason)));
      addEventListener('error',e=>faults.push(e.message));
      MP.connected=true;MP.roomCode='R8NP';
      MP.ws={readyState:1,send:s=>outbox.push(s),close(){}};
      openMultiplayerLobby();void 0`);
  }
  async function pump(){
    for(const [i,socket] of sockets.entries()){
      const messages=socket.sent.splice(0);
      if(messages.length)await client(i,'('+JSON.stringify(messages)+').forEach(mpHandleServerMessage)');
      for(const raw of await client(i,'outbox.splice(0)')){
        if(!socket.closed)await room.handleMessage(socket,raw);
      }
    }
  }
  async function until(condition){
    for(let n=0;n<150;n++){
      await pump();
      const states=await Promise.all([0,1].map(i=>client(i,'Boolean('+condition+')')));
      if(states.every(Boolean))return;
      await new Promise(r=>setTimeout(r,50));
    }
    for(let i=0;i<2;i++)console.log(await client(i,'[currentScreenId,MP.connected,MP.localTurnEnded,G?.combat?.turnNum,isBusy,faults]'));
    throw Error('Timeout: '+condition);
  }
  await until('MP.players.length===2');
  const archive = process.argv.includes('--archive');
  if (archive) {
    await client(1, "document.querySelector('.mp-room-hero-btn[data-hero=RSA]').click()");
    await client(0, "mpUpdateSetting('act1Variant','archive')");
    await until("MP.room.settings.act1Variant==='archive' && MP.players.some(p=>p.heroId==='RSA')");
  }
  await client(1,'mpToggleReady()');
  await client(0,'mpToggleReady()');
  await until('MP.players.length===2 && MP.players.every(p=>p.ready)');
  await client(0,'mpStartRun()');
  await until('G?.isMultiplayer && currentScreenId==="scr-neow"');
  for (let i = 0; i < 2; i++) {
    await client(i, `document.querySelector('#neow-choices button').click();
      document.querySelectorAll('#neow-choices button')[3].click();void 0`);
  }
  await until('MP.localCheckpoint?.checkpoint.phase==="neow_done"');
  for (let i = 0; i < 2; i++) await client(i, "document.querySelector('#neow-choices button').click();void 0");
  await until('G?.isMultiplayer && currentScreenId==="scr-map"');
  const node = await client(0, 'Object.values(G.map.nodes).find(n => n.floor === 1).id');
  await client(0, "grantRelic('rel_black_poodle');void 0");
  await until("G.relics.includes('rel_black_poodle')");
  for (let i = 0; i < 2; i++) {
    // Random Neow rewards can block the lethal curse or revive the host.
    await client(i, `G.potions.fill(null);G.potions[0]='pot_block';
      G.relics=G.relics.filter(id=>id==='rel_black_poodle'||GAME_DATA.relics[id].rarity==='starter');
      G.relics.push('rel_bloodkey');void 0`);
  }
  for (let i = 0; i < 2; i++) await client(i, `mpHandleMapNodeClick('${node}')`);
  await until('currentScreenId==="scr-combat" && !isBusy && G.combat.hand.length>0');
  if (archive) {
    await until("G.act1Variant==='archive' && G.combat.enemies.every(e=>e.id.startsWith('en_ar_'))");
    check.equal(await client(1,'G.hero.id'),'RSA');
  }
  const openingState = i => client(i, `[G.hp, G.potions[0], G.combat.combatSeed,
    G.combat.hand.map(card=>card.id), G.combat.drawPile.map(card=>card.id), G.combat.enemies.map(e=>e.hp)]`);
  const opening = await Promise.all([0, 1].map(openingState));
  for(let i=0;i<2;i++){
    check.equal(await client(i,"document.querySelectorAll('.party-ally').length"),1);
    check.equal(await client(i,"G.combat.pet.hp"),6);
    await client(i,`G.combat.enemies.forEach(e=>{e.hp=e.maxHp=300;e.intent={cat:'debuff',skillName:'干擾',statusList:['st_wep'],statusDest:'discard',weak:2,label:'干擾'}});renderCombat();void 0`);
  }
  await client(1, "mpShowAction('打擊', 'attack', G.combat.enemies[0].uid)");
  await pump();
  await pump();
  check.equal(await client(0, "document.querySelector('.party-action').textContent"), '打擊');
  const old=await client(1,'G.combat.hand.length');
  await client(0, `G.combat.hand.push(cloneCard('des_mp_feistel_link',false));
    renderCombat();playCard(G.combat.hand.length-1,-1)`);
  await pump();await pump();
  check.equal(await client(1,'G.combat.hand.length'),old+1);
  check.equal(await client(1,'G.combat.bonusStr'),2);
  await until('!isBusy && !G.combat._mpApplyingSupport');
  await client(1, "G.potions[0]='pot_tainted';executePotionEffect(0,0)");
  await until('G.combat.enemies[0].poison===6');
  await client(0,`G.potions[0]='pot_block';updateTopBar();document.querySelector('.party-ally').click();document.querySelector('#mp-ally-support-pop .primary').click()`);
  await pump();await pump();
  check.equal(await client(1,'G.combat.block >= 12'),true);
  check.equal(await client(0,'G.potions[0]'),null);
  if (archive) {
    await client(1, "G.combat.energy=3;G.combat.hand.push(cloneCard('rsa_mp_wings'));playCard(G.combat.hand.length-1,0)");
    await until("!isBusy");
    check.equal(await client(1,'G.combat.rsaMail.length'),1);
  }
  await client(0,'endPlayerTurn()');
  await client(1,'endPlayerTurn()');
  await until('G.combat?.turnNum===2 && !isBusy');
  for(let i=0;i<2;i++){
    check.equal(await client(i,"[...G.combat.hand,...G.combat.drawPile,...G.combat.discardPile].some(c=>c.id==='st_wep')"),true);
    check.deepEqual(await client(i,'faults'),[]);
  }
  if (archive) {
    await until("MP.isHost ? G.combat.energy===4 : G.combat.rsaMail.length===0");
    console.log('[PASS] Archive roster and delayed RSA support from guest to host');
  }
  // Fatal end-turn curse: even a downed host must finish the enemy phase.
  await client(0, `G.hp=1;G.combat.block=0;G.combat.pet.hp=0;
    G.combat.hand=[cloneCard('cur_heat_damage',false)];renderCombat();void 0`);
  await client(0, 'endPlayerTurn()');
  await client(1, 'endPlayerTurn()');
  await until('G.combat?.turnNum===3 && !isBusy');
  check.equal(await client(0,'MP.localDowned'),true);
  await client(1, "mpBroadcastAllyCardEffect({heal:15}, '救援')");
  await until('!MP.localDowned && G.hp>0 && !isBusy');
  // A guest knocked down during enemy actions must not consume the next turn's effects.
  for (let i = 0; i < 2; i++) {
    await client(i, `G.combat.enemies.forEach(e=>{e.intent={cat:'attack',baseDamage:8,hits:1,label:'攻擊 8'}});
      G.combat.aesSlots=[];G.combat.block=${i ? 0 : 100};renderCombat();void 0`);
  }
  await client(1, `G.hp=1;G.combat.pet.hp=0;G.combat.pendingNextTurnPotions=[{potionId:'pot_energy'}];void 0`);
  for (let i = 0; i < 2; i++) await client(i, 'endPlayerTurn()');
  await until('G.combat?.turnNum===4 && !isBusy');
  const turnState = ' [MP.localDowned,G.combat._mpTurnInitializedFor,G.combat.pendingNextTurnPotions.length]';
  check.deepEqual(await client(1, turnState), [true,3,1]);
  await client(0, "mpBroadcastAllyCardEffect({heal:15}, '救援')");
  await until('!MP.localDowned && G.hp>0 && !isBusy');
  check.deepEqual(await client(1, turnState), [false,4,0]);
  console.log('[PASS] Lethal enemy attack defers the guest turn and queued potion until revival');
  const savedSlot = await client(1, '({ playerId: MP.playerId, token: MP.reconnectToken })');
  await client(1, 'mpSaveAndQuit()');
  const disconnected = sockets[1];
  disconnected.close();
  await room.handleDisconnect(disconnected);
  await pump();
  const reconnect = { ...disconnected, sent: [], closed: false };
  sockets[1] = reconnect;
  await client(1, "MP.roomCode='R8NP';MP.connected=true;MP.ws={readyState:1,send:s=>outbox.push(s),close(){}};void 0");
  check.equal((await room.handleConnect(reconnect, { roomCode: 'R8NP', ...savedSlot })).isRejoin, true);
  await until('currentScreenId==="scr-combat" && G.combat.turnNum===1 && !isBusy');
  for (let i = 0; i < 2; i++) check.deepEqual(await openingState(i), opening[i]);
  console.log('[PASS] Rejoining a combat restores opening HP, potions, enemies and draw order for both players');
  for (const source of ['host', 'guest', 'poison']) {
    for (let i = 0; i < 2; i++) {
      await client(i, `G.combat.enemies = [{ ...G.combat.enemies[0], ...getEnemyTmpl('en_hc_puppeteer'),
        uid: 'master-${source}', hp: 3, maxHp: 132, block: 0, _splitTriggered: false, poison: ${source === 'poison' ? 3 : 0},
        intent: { cat: 'stun', label: '眩暈', icon: '💫' } }];
        G.combat.aesSlots=[]; G.combat.energy=3; G.combat.hand=[cloneCard('des_strike'),cloneCard('des_strike')];
        renderCombat();void 0`);
    }
    if (source === 'poison') {
      for (let i = 0; i < 2; i++) await client(i, 'endPlayerTurn()');
      await until('G.combat.turnNum===2 && !G.combat.resolvingRound && !isBusy');
    } else await client(source === 'host' ? 0 : 1, 'playCard(0,0)');
    await until('G.combat.enemies.length===3 && !isBusy && !document.getElementById("btn-end-turn").disabled');
    check.deepEqual(await client(1, `cacheEnemyHitRects().map(({idx,el}) =>
      [idx,el.querySelector('.unit-name').textContent,el.getBoundingClientRect().width>0,!!el.querySelector('svg')])`),
      [[1,'失控木偶・甲',true,true],[2,'失控木偶・乙',true,true]]);
    if (source !== 'poison') {
      await client(1, 'playCard(0,2)');
      await until('G.combat.enemies[2].hp < G.combat.enemies[2].maxHp');
    }
  }
  console.log('[PASS] Puppets render and accept guest attacks after direct kills, and survive a poison split across rounds');
  await client(0, 'G.combat.enemies.forEach(e=>e.hp=0);winCombat();void 0');
  await until('currentScreenId!=="scr-combat"');
  // Force different local unknown-room odds. Both clients must honor the host's event.
  const next = await client(0, 'G.map.nodes[G.currentNodeId].next[0]');
  for (let i = 0; i < 2; i++) {
    await client(i, `openMainMap(); G.map.nodes['${next}'].type='event';
      G.unknownOdds=Object.fromEntries(Object.keys(UNKNOWN_ROOM_WEIGHTS).map(k=>[k,${i*100}]));
      mpHandleMapNodeClick('${next}');void 0`);
  }
  await until('G.usedEvents.length>0 && G.eventSeed');
  check.deepEqual(await client(0,'[G.usedEvents,G.eventSeed]'),await client(1,'[G.usedEvents,G.eventSeed]'));
  for (let i = 0; i < 2; i++) check.deepEqual(await client(i,'faults'),[]);
  await client(0,'mpLeaveRoom()');
  await pump();
  await pump();
  check.equal(await client(1,'MP.isHost && MP.hostId === MP.playerId && MP.connected'),true);
  check.deepEqual(await client(1,'faults'),[]);
  await client(1,'mpLeaveRoom()');
  await until('!G && !MP.connected && currentScreenId==="scr-home"');
  console.log('[PASS] 2P room, votes, combat, pets, support, status injection, host down, event and exit');

  // Four-player landscape geometry at increased text size.
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 340, deviceScaleFactor: 1, mobile: true });
  await client(0, `syncAppViewportHeight();openMultiplayerLobby();
    MP.connected=true;MP.isHost=true;MP.roomCode='R8NP';MP.playerId='p1';
    MP.room={status:'lobby',hostId:'p1',maxPlayers:4,settings:{ascension:0,act1Variant:'corridor'}};
    MP.players=['DES','AES','3DES','DES'].map((heroId,i)=>({
      heroId, name:'Player'+i, playerId:'p'+(i+1), isHost:i===0, online:true, ready:true,
      state:{hp:75,maxHp:80,alive:true,statusSummary:[{id:'poodle',val:6}]}
    }));
    document.documentElement.style.fontSize='19px';
    startMultiplayerRun({seed:42,settings:MP.room.settings,players:MP.players});
    openMainMap(false);G.relics.push('rel_black_poodle');MP.votes.p2=Object.keys(G.map.nodes)[0];mpRenderMapBar();void 0`);
  // Wait for the parchment entrance animation before measuring its bounding box.
  await new Promise(resolve => setTimeout(resolve, 400));
  check.equal(await client(0, `document.querySelector('#scr-map .map-legend').getBoundingClientRect().top >=
    document.getElementById('main-parchment').getBoundingClientRect().bottom - 2`), true);
  check.equal(await client(0, "!!document.querySelector('#main-map-canvas .mp-vote-chip svg')"), true);
  await client(0, 'startCombatFromSnapshot(createEncounterRoomData("enemy"))');
  check.equal(await client(0, `[...document.querySelectorAll('.party-ally')].filter(el=>{
    const r=el.getBoundingClientRect();
    return r.width>0 && r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight;
  }).length`), 3);
  check.equal(await client(0, "document.querySelectorAll('.party-pet:not([hidden]) svg').length"), 3);
  console.log('[PASS] 4P landscape layout, class vote icons and poodles');
};
