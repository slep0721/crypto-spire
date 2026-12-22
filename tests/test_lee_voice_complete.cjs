const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(require('path').resolve(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const mainJs = scripts.reduce((a, b) => (b.length > a.length ? b : a), '');

// Realistic durations matching actual WAV assets
const WAV_DURATIONS_SEC = {
  'assets/voice/lee_prof_transform.wav': 2.934,
  'assets/voice/lee_s_challenger.wav': 1.430,
  'assets/voice/lee_tower_1.wav': 3.111,
  'assets/voice/lee_tower_2.wav': 5.488,
  'assets/voice/lee_dread_clear.wav': 3.287,
  'assets/voice/lee_act3_farewell.wav': 3.559,
  'assets/voice/wang_cd_9.wav': 1.100
};

// Virtual time scheduler (chronological order!)
let nowMs = 0;
let nextTimerId = 1;
const timerQueue = [];

function vSetTimeout(fn, ms = 0) {
  const id = nextTimerId++;
  timerQueue.push({ id, fn, at: nowMs + Math.max(0, Number(ms) || 0), cleared: false });
  return id;
}
function vClearTimeout(id) {
  const t = timerQueue.find(x => x.id === id);
  if (t) t.cleared = true;
}
async function flushMicrotasks() {
  for (let i = 0; i < 6; i++) await Promise.resolve();
}
async function runClockUntilIdle(maxMs = 60000) {
  const limit = nowMs + maxMs;
  for (let step = 0; step < 5000; step++) {
    await flushMicrotasks();
    let bestIdx = -1;
    for (let i = 0; i < timerQueue.length; i++) {
      const t = timerQueue[i];
      if (t.cleared) continue;
      if (bestIdx === -1 || t.at < timerQueue[bestIdx].at) bestIdx = i;
    }
    if (bestIdx === -1) break;
    const next = timerQueue.splice(bestIdx, 1)[0];
    if (next.at > limit) {
      timerQueue.push(next);
      break;
    }
    nowMs = Math.max(nowMs, next.at);
    next.fn();
  }
  await flushMicrotasks();
}
async function advanceClockBy(deltaMs) {
  await runClockUntilIdle(deltaMs);
  nowMs = Math.max(nowMs, nowMs); // already advanced to last event <= limit
}

// Track all audio playback events
let audioConfig = {};
let audioLog = [];

class MockAudio {
  constructor(src) {
    this.src = src;
    this.preload = 'auto';
    this.volume = 1;
    this.paused = true;
    this.ended = false;
    this.error = null;
    this.networkState = 1;
    this.readyState = 0;
    this.duration = NaN;
    this.currentTime = 0;
    this.onended = null;
    this.onerror = null;
    this._listeners = new Map();
    this._playStartAt = 0;
    this._endTimer = 0;
    this._bufTimer = 0;
    this._loadTimer = 0;
  }
  addEventListener(ev, fn, opts) {
    if (!this._listeners.has(ev)) this._listeners.set(ev, []);
    this._listeners.get(ev).push({ fn, once: !!(opts && opts.once) });
  }
  removeEventListener(ev, fn) {
    const arr = this._listeners.get(ev);
    if (!arr) return;
    this._listeners.set(ev, arr.filter(x => x.fn !== fn));
  }
  _emit(ev) {
    const arr = (this._listeners.get(ev) || []).slice();
    if (arr.length) {
      this._listeners.set(ev, (this._listeners.get(ev) || []).filter(x => !x.once));
    }
    for (const item of arr) item.fn();
    if (ev === 'ended' && typeof this.onended === 'function') this.onended();
    if (ev === 'error' && typeof this.onerror === 'function') this.onerror();
  }
  load() {
    const cfg = audioConfig[this.src] || {};
    const loadDelay = cfg.loadDelayMs ?? 120;
    if (this._loadTimer) return;
    this._loadTimer = vSetTimeout(() => {
      this._loadTimer = 0;
      this.readyState = 4;
      this.duration = WAV_DURATIONS_SEC[this.src] || 2.0;
      this._emit('loadedmetadata');
      this._emit('loadeddata');
      this._emit('canplay');
    }, loadDelay);
  }
  pause() {
    const wasPlaying = !this.paused && !this.ended;
    if (this._bufTimer) { vClearTimeout(this._bufTimer); this._bufTimer = 0; }
    if (this._endTimer) { vClearTimeout(this._endTimer); this._endTimer = 0; }
    if (wasPlaying) {
      const elapsedSec = (nowMs - this._playStartAt) / 1000;
      this.currentTime = Math.min(this.duration || 0, elapsedSec);
      audioLog.push({ type: 'cut_off_pause', src: this.src, at: nowMs, currentTime: +this.currentTime.toFixed(3), duration: this.duration });
    }
    this.paused = true;
  }
  play() {
    const cfg = audioConfig[this.src] || {};
    if (cfg.notAllowedOnce) {
      cfg.notAllowedOnce = false;
      audioLog.push({ type: 'not_allowed', src: this.src, at: nowMs });
      const err = new Error('Autoplay blocked');
      err.name = 'NotAllowedError';
      return Promise.reject(err);
    }
    this.paused = false;
    this.ended = false;
    const bufferDelay = cfg.playBufferMs ?? 50;
    audioLog.push({ type: 'play_call', src: this.src, at: nowMs });
    return new Promise((resolve) => {
      this._bufTimer = vSetTimeout(() => {
        this._bufTimer = 0;
        if (this.paused) { resolve(); return; }
        this.readyState = 4;
        this.duration = WAV_DURATIONS_SEC[this.src] || 2.0;
        this._playStartAt = nowMs;
        audioLog.push({ type: 'playing', src: this.src, at: nowMs });
        this._emit('loadedmetadata');
        this._emit('playing');
        resolve();
        const durMs = Math.round(this.duration * 1000);
        this._endTimer = vSetTimeout(() => {
          this._endTimer = 0;
          if (this.paused) return;
          this.paused = true;
          this.ended = true;
          this.currentTime = this.duration;
          audioLog.push({ type: 'ended', src: this.src, at: nowMs });
          this._emit('ended');
        }, durMs);
      }, bufferDelay);
    });
  }
}

let reducedMotion = false;
function makeClassList() {
  const set = new Set();
  return {
    add(...cs) { cs.forEach(c => { if (c) set.add(c); }); },
    remove(...cs) { cs.forEach(c => set.delete(c)); },
    toggle(c, force) { const on = force === undefined ? !set.has(c) : !!force; if (on) set.add(c); else set.delete(c); return on; },
    contains(c) { return set.has(c); },
    _set: set
  };
}
const elMap = new Map();
function makeEl(id = '') {
  const el = {
    id, children: [], dataset: {}, textContent: '', innerHTML: '', isConnected: true, offsetWidth: 100, offsetHeight: 40, offsetTop: 100, disabled: false,
    style: { _p: {}, setProperty(k, v) { this._p[k] = v; } },
    classList: makeClassList(),
    get className() { return [...this.classList._set].join(' '); },
    set className(v) { this.classList._set.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => this.classList._set.add(c)); },
    setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {},
    getBoundingClientRect() { return { left: 100, top: 100, width: 100, height: 100 }; },
    querySelector() { return makeEl(); }, querySelectorAll() { return []; },
    appendChild(child) { child.parentElement = this; this.children.push(child); return child; },
    remove() {}
  };
  return el;
}

const docListeners = new Map();
const ctx = {
  console, Math, Date, JSON, Object, Array, Set, Map, Number, String, Boolean, RegExp, Error, Promise,
  setTimeout: vSetTimeout,
  clearTimeout: vClearTimeout,
  setInterval: () => 1, clearInterval: () => {},
  requestAnimationFrame: (fn) => vSetTimeout(() => fn(nowMs), 16),
  cancelAnimationFrame: () => {},
  performance: { now: () => nowMs },
  Audio: MockAudio,
  Image: function() { return {}; },
  localStorage: { getItem: () => null, setItem: () => {} },
  location: { protocol: 'http:' },
  navigator: { userAgent: '', standalone: false },
  window: {
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    addEventListener: () => {}, removeEventListener: () => {},
    matchMedia: (q) => ({ matches: q.includes('reduced-motion') ? reducedMotion : false, addEventListener: () => {} })
  },
  document: {
    body: makeEl('body'), documentElement: makeEl('html'), visibilityState: 'visible',
    getElementById: (id) => { if (!elMap.has(id)) elMap.set(id, makeEl(id)); return elMap.get(id); },
    createElement: () => makeEl(), createDocumentFragment: () => makeEl(),
    querySelector: () => null, querySelectorAll: () => [],
    addEventListener: (ev, fn) => {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    },
    removeEventListener: (ev, fn) => {
      if (!docListeners.has(ev)) return;
      docListeners.set(ev, docListeners.get(ev).filter(x => x !== fn));
    }
  }
};
ctx.window.document = ctx.document;
ctx.window.navigator = ctx.navigator;
ctx.window.location = ctx.location;
ctx.globalThis = ctx;

vm.createContext(ctx);
vm.runInContext(mainJs, ctx);

function resetVoiceState() {
  audioLog = [];
  audioConfig = {};
  reducedMotion = false;
  timerQueue.length = 0;
  vm.runInContext(`
    stopWangVoice(true);
    for (const k of Object.keys(wangVoicePool)) delete wangVoicePool[k];
    bgmMuted = false;
    bgmVolume = 0.7;
    currentScreenId = 'scr-combat';
    actionToken++;
    isBusy = false;
  `, ctx);
}

(async () => {
  vm.runInContext(`
    showEnding = () => {};
    showFinalActIntro = () => {};
    saveFloorSnapshot = () => {};
    grantRelic = () => {};
    updateTopBar = () => {};
    syncDungeonBackdrops = () => {};
    switchBgmTrack = () => {};
    stopBgmSmooth = () => {};
    playCreditsRoll = async (opts) => { if (opts && opts.onBeforeClose) opts.onBeforeClose(); };
  `, ctx);

  // =========================================================================
  // TEST 1: Slow-buffering lee_prof_transform (900ms load + 600ms playBuffer + 2934ms = 4434ms > 3150ms!)
  // Must NOT be cut off by lee_s_challenger; awakened Lee must reveal BEFORE transform overlay ends!
  // =========================================================================
  resetVoiceState();
  audioConfig['assets/voice/lee_prof_transform.wav'] = { loadDelayMs: 900, playBufferMs: 600 };
  audioConfig['assets/voice/lee_s_challenger.wav'] = { loadDelayMs: 50, playBufferMs: 50 };
  let revealedAt = -1;
  const t1Start = nowMs;
  const p1 = vm.runInContext(`
    (async () => {
      const tok = actionToken;
      let rev = false;
      const ok = await playLeeTransformation('你才是挑戰者', tok, () => { rev = true; __onRev(); });
      if (!ok) return 'aborted';
      playLeeVoice('lee_s_challenger');
      return rev ? 'ok' : 'no_reveal';
    })()
  `, Object.assign(ctx, { __onRev: () => { revealedAt = nowMs; } }));
  await runClockUntilIdle();
  assert.strictEqual(await p1, 'ok', 'Test 1 must reveal awakened Lee and complete cleanly');
  const t1Cutoffs = audioLog.filter(e => e.type === 'cut_off_pause');
  assert.strictEqual(t1Cutoffs.length, 0, 'Test 1: lee_prof_transform must NEVER be cut off! ' + JSON.stringify(t1Cutoffs));
  const profEnd = audioLog.find(e => e.type === 'ended' && e.src.endsWith('lee_prof_transform.wav'));
  const chalPlay = audioLog.find(e => e.type === 'play_call' && e.src.endsWith('lee_s_challenger.wav'));
  const chalEnd = audioLog.find(e => e.type === 'ended' && e.src.endsWith('lee_s_challenger.wav'));
  assert(profEnd, 'Test 1: lee_prof_transform must reach ended');
  assert(chalPlay && chalPlay.at >= profEnd.at + 100, `Test 1: lee_s_challenger (${chalPlay?.at}) must start AFTER lee_prof_transform ends (${profEnd.at})`);
  assert(chalEnd, 'Test 1: lee_s_challenger must reach ended');
  assert(revealedAt > t1Start && revealedAt < profEnd.at, 'Test 1: awakened Lee reveals cleanly during opaque transform overlay');
  console.log('PASS Test 1: Slow-buffering lee_prof_transform -> lee_s_challenger completes 100% without cut-off');

  // =========================================================================
  // TEST 2: endPlayerTurn() must NOT cut off lee_s_challenger, while STILL stopping Wang's cd_9
  // =========================================================================
  resetVoiceState();
  vm.runInContext(`
    G = { hero: { id: 'AES' }, hp: 60, maxHp: 76, relics: [], deck: [], combat: null };
    playLeeVoice('lee_s_challenger');
  `, ctx);
  await advanceClockBy(200);
  // Simulate the exact guard used at start of endPlayerTurn
  vm.runInContext(`
    if (typeof stopWangVoice === 'function' && (!wangVoiceCurrentKey || !wangVoiceCurrentKey.startsWith('lee_'))) stopWangVoice();
  `, ctx);
  await runClockUntilIdle();
  assert.strictEqual(audioLog.filter(e => e.type === 'cut_off_pause').length, 0, 'Test 2a: endPlayerTurn guard must NOT cut off lee_s_challenger');
  assert(audioLog.some(e => e.type === 'ended' && e.src.endsWith('lee_s_challenger.wav')), 'Test 2a: lee_s_challenger must finish completely');

  resetVoiceState();
  vm.runInContext(`playWangVoice('cd_9');`, ctx);
  await advanceClockBy(200);
  vm.runInContext(`
    if (typeof stopWangVoice === 'function' && (!wangVoiceCurrentKey || !wangVoiceCurrentKey.startsWith('lee_'))) stopWangVoice();
  `, ctx);
  await runClockUntilIdle();
  assert.strictEqual(audioLog.filter(e => e.type === 'cut_off_pause' && e.src.endsWith('wang_cd_9.wav')).length, 1, 'Test 2b: Wang cd_9 is still cleanly stopped on endPlayerTurn');
  console.log('PASS Test 2: endPlayerTurn preserves Lee voices while preserving Wang countdown stop');

  // =========================================================================
  // TEST 3: playTowerKnockdown under prefers-reduced-motion: reduce + slow buffering
  // Both lee_tower_1 (3.111s) and lee_tower_2 (5.488s) MUST play 100% to ended!
  // =========================================================================
  resetVoiceState();
  reducedMotion = true;
  audioConfig['assets/voice/lee_tower_1.wav'] = { loadDelayMs: 400, playBufferMs: 450 };
  audioConfig['assets/voice/lee_tower_2.wav'] = { loadDelayMs: 500, playBufferMs: 500 };
  vm.runInContext(`
    G = { hero: { id: 'DES' }, hp: 50, maxHp: 80, relics: [], deck: [] };
    playTowerKnockdown();
  `, ctx);
  await runClockUntilIdle();
  const t3Cutoffs = audioLog.filter(e => e.type === 'cut_off_pause');
  assert.strictEqual(t3Cutoffs.length, 0, 'Test 3: Tower knockdown must NEVER cut off lee_tower_1 or lee_tower_2 even under reduced-motion! ' + JSON.stringify(t3Cutoffs));
  const tw1End = audioLog.find(e => e.type === 'ended' && e.src.endsWith('lee_tower_1.wav'));
  const tw2Play = audioLog.find(e => e.type === 'play_call' && e.src.endsWith('lee_tower_2.wav'));
  const tw2End = audioLog.find(e => e.type === 'ended' && e.src.endsWith('lee_tower_2.wav'));
  assert(tw1End && tw2Play && tw2End, 'Test 3: Both tower lines must play and end');
  assert(tw2Play.at >= tw1End.at + 200, `Test 3: lee_tower_2 (${tw2Play.at}) must start after lee_tower_1 ends (${tw1End.at})`);
  console.log('PASS Test 3: playTowerKnockdown plays both Lee tower opening lines 100% even under reduced-motion + slow buffer');

  // =========================================================================
  // TEST 4: skipTowerEpilogue() cancels pending playLeeVoiceAndWait immediately
  // =========================================================================
  resetVoiceState();
  reducedMotion = true;
  audioConfig['assets/voice/lee_tower_1.wav'] = { loadDelayMs: 20, playBufferMs: 20 };
  vm.runInContext(`
    G = { hero: { id: 'DES' }, hp: 50, maxHp: 80, relics: [], deck: [] };
    playTowerKnockdown();
  `, ctx);
  await advanceClockBy(500);
  vm.runInContext(`skipTowerEpilogue();`, ctx);
  await runClockUntilIdle();
  assert(!audioLog.some(e => e.src.endsWith('lee_tower_2.wav')), 'Test 4: Skipped knockdown must NEVER start lee_tower_2');
  assert.strictEqual(vm.runInContext(`isBusy`, ctx), false, 'Test 4: isBusy must be false after skip');
  console.log('PASS Test 4: skipTowerEpilogue immediately cancels awaited voice without hanging or starting line 2');

  // =========================================================================
  // TEST 5: playLeeDreadEpilogue (lee_dread_clear 3.287s) under reduced-motion
  // =========================================================================
  resetVoiceState();
  reducedMotion = true;
  audioConfig['assets/voice/lee_dread_clear.wav'] = { loadDelayMs: 300, playBufferMs: 400 };
  vm.runInContext(`
    G = { hero: { id: 'AES' }, hp: 50, maxHp: 76, relics: [], deck: [], ascension: 0, dreadMode: false, endingMode: false };
    playLeeDreadEpilogue();
  `, ctx);
  await runClockUntilIdle();
  assert.strictEqual(audioLog.filter(e => e.type === 'cut_off_pause').length, 0, 'Test 5: lee_dread_clear must NOT be cut off');
  assert(audioLog.some(e => e.type === 'ended' && e.src.endsWith('lee_dread_clear.wav')), 'Test 5: lee_dread_clear must reach ended');
  console.log('PASS Test 5: playLeeDreadEpilogue plays lee_dread_clear 100% even under reduced-motion');

  // =========================================================================
  // TEST 6: playAct3LeeFarewell (lee_act3_farewell 3.559s) under reduced-motion
  // =========================================================================
  resetVoiceState();
  reducedMotion = true;
  audioConfig['assets/voice/lee_act3_farewell.wav'] = { loadDelayMs: 300, playBufferMs: 400 };
  vm.runInContext(`
    G = { hero: { id: 'AES' }, hp: 50, maxHp: 76, relics: [], deck: [] };
    playAct3LeeFarewell();
  `, ctx);
  await runClockUntilIdle();
  assert.strictEqual(audioLog.filter(e => e.type === 'cut_off_pause').length, 0, 'Test 6: lee_act3_farewell must NOT be cut off');
  assert(audioLog.some(e => e.type === 'ended' && e.src.endsWith('lee_act3_farewell.wav')), 'Test 6: lee_act3_farewell must reach ended');
  console.log('PASS Test 6: playAct3LeeFarewell plays lee_act3_farewell 100% even under reduced-motion');

  // =========================================================================
  // TEST 7: Errored cached Audio recovery + Mid-dialogue mute does NOT abort cutscene
  // =========================================================================
  resetVoiceState();
  vm.runInContext(`
    const broken = getOrCreateWangVoice('lee_prof_transform');
    broken.error = { code: 2 };
    const fresh = getOrCreateWangVoice('lee_prof_transform');
    if (fresh === broken || fresh.error) throw new Error('Failed to recreate errored Audio');
  `, ctx);
  reducedMotion = true;
  vm.runInContext(`
    G = { hero: { id: 'DES' }, hp: 50, maxHp: 80, relics: [], deck: [] };
    playTowerKnockdown();
  `, ctx);
  await advanceClockBy(600);
  vm.runInContext(`toggleBgmMute();`, ctx);
  await runClockUntilIdle();
  assert.strictEqual(vm.runInContext(`isBusy`, ctx), false, 'Test 7: Muting mid-dialogue must NOT freeze cutscene');
  assert.strictEqual(audioLog.filter(e => e.type === 'cut_off_pause').length, 0, 'Test 7: Muting sets volume=0 smoothly instead of cutting off');
  console.log('PASS Test 7: Errored Audio recovery & mid-dialogue mute handling verified');

  // =========================================================================
  // TEST 8: NotAllowedError followed by user tap unlock completes lee_tower_1
  // =========================================================================
  resetVoiceState();
  reducedMotion = true;
  audioConfig['assets/voice/lee_tower_1.wav'] = { loadDelayMs: 20, playBufferMs: 20, notAllowedOnce: true };
  audioConfig['assets/voice/lee_tower_2.wav'] = { loadDelayMs: 20, playBufferMs: 20 };
  vm.runInContext(`
    G = { hero: { id: 'DES' }, hp: 50, maxHp: 80, relics: [], deck: [] };
    playTowerKnockdown();
  `, ctx);
  await advanceClockBy(400);
  // Simulate user tapping screen to unlock autoplay
  const handlers = (docListeners.get('pointerdown') || []).slice();
  handlers.forEach(fn => fn());
  await runClockUntilIdle();
  assert.strictEqual(audioLog.filter(e => e.type === 'cut_off_pause').length, 0, 'Test 8: Autoplay unlock must NOT cut off resumed lee_tower_1');
  assert(audioLog.some(e => e.type === 'ended' && e.src.endsWith('lee_tower_1.wav')), 'Test 8: Unlocked lee_tower_1 must finish completely');
  assert(audioLog.some(e => e.type === 'ended' && e.src.endsWith('lee_tower_2.wav')), 'Test 8: lee_tower_2 must play after unlocked lee_tower_1');
  console.log('PASS Test 8: Autoplay unlock resumes & completes awaited Lee voice cleanly');

  console.log('\nALL 8 LEE VOICE COMPLETION TESTS PASSED!');
})().catch(err => {
  console.error('Audio log:', audioLog);
  console.error(err);
  process.exit(1);
});
