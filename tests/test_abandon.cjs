const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(require('path').resolve(__dirname, '..', 'crypto_spire.html'), 'utf8');
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
const js = scriptMatch[1];

// Extract the settings/abandon block cleanly to unit-test exact generated logic
const startIdx = js.indexOf('function openSettingsModal()');
const endIdx = js.indexOf('function resetToSelect()');
assert(startIdx > 0 && endIdx > startIdx, 'Could not locate settings/abandon functions');
const slice = js.slice(startIdx, endIdx);

// Minimal DOM mock for modals, buttons, text, and keydown listener
const elements = {};
function makeEl(id) {
  const classes = new Set();
  return {
    id,
    textContent: '',
    style: {},
    classList: {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle: (c, f) => f ? classes.add(c) : classes.delete(c)
    }
  };
}
for (const id of [
  'btn-set-resume', 'settings-hint', 'btn-set-backup', 'btn-set-save', 'btn-set-abandon',
  'settings-modal', 'backup-modal', 'abandon-confirm-modal', 'abandon-confirm-meta',
  'sts-topbar', 'sts-relic-bar', 'map-overlay'
]) {
  elements[id] = makeEl(id);
}

const listeners = {};
let saveCleared = 0;
let introStopped = false;
let currentScreen = 'scr-map';
let savedPayload = 'mock_save';

const ctx = {
  GAME_DATA: { heroes: { DES: { name: 'DES 衛士' } } },
  SAVE_KEY: 'crypto_spire_sl_save_v2',
  G: { heroId: 'DES', act: 1, act1Variant: 'corridor', floor: 6, hp: 58, maxHp: 80, gold: 123, tutorial: false, floorSnapshot: { ok: 1 } },
  actionToken: 0,
  isBusy: false,
  timerHandle: null,
  currentScreenId: 'scr-map',
  getActDisplayName: () => '密文迴廊',
  updateBgmUI: () => {},
  syncFastModeUI: () => {},
  cancelCardDrag: () => {},
  stopLeeChamberIntro: () => { introStopped = true; },
  clearSaveData: () => { saveCleared++; savedPayload = null; },
  renderTutorialGuide: () => {},
  closeCompendiumModal: () => {},
  closeCardModal: () => {},
  closePotionMenu: () => {},
  cancelPotionTarget: () => {},
  clearHeroPreview: () => {},
  refreshContinueButton: () => {},
  showScreen: id => { currentScreen = id; },
  localStorage: { setItem: (k, v) => { savedPayload = v; } },
  clearInterval: () => {},
  document: {
    getElementById: id => elements[id] || null,
    addEventListener: (evt, fn) => { (listeners[evt] = listeners[evt] || []).push(fn); }
  }
};

vm.runInNewContext(slice, ctx);

// Test 1: Open settings modal
ctx.openSettingsModal();
assert.strictEqual(elements['settings-modal'].classList.contains('open'), true, 'settings modal should open');
assert.strictEqual(elements['btn-set-abandon'].style.display, 'block', 'abandon button visible in run');
assert.strictEqual(elements['btn-set-backup'].style.display, 'none', 'backup button hidden during run');
assert.strictEqual(elements['btn-set-backup'].hidden, true, 'backup button hidden attr set during run');
ctx.openBackupModal();
assert.strictEqual(elements['backup-modal'].classList.contains('open'), false, 'backup modal blocked during run');

// Test 2: Clicking abandonRun() opens confirmation modal WITHOUT wiping save or exiting!
ctx.abandonRun();
assert.strictEqual(elements['abandon-confirm-modal'].classList.contains('open'), true, 'confirm modal should open');
assert.strictEqual(elements['settings-modal'].classList.contains('open'), true, 'settings modal remains open underneath');
assert.strictEqual(saveCleared, 0, 'save must NOT be cleared before confirmation');
assert.strictEqual(currentScreen, 'scr-map', 'must NOT exit before confirmation');
assert(elements['abandon-confirm-meta'].textContent.includes('DES 衛士'), 'meta includes hero name');
assert(elements['abandon-confirm-meta'].textContent.includes('第 6 層'), 'meta includes floor');
assert(elements['abandon-confirm-meta'].textContent.includes('58/80'), 'meta includes hp');
assert(elements['abandon-confirm-meta'].textContent.includes('123'), 'meta includes gold');
console.log('[PASS] Test 1-2: abandonRun opens confirmation modal with run summary and preserves save:', elements['abandon-confirm-meta'].textContent);

// Test 3: Clicking cancel closes confirm modal safely, keeping run & save intact
ctx.closeAbandonConfirmModal();
assert.strictEqual(elements['abandon-confirm-modal'].classList.contains('open'), false, 'confirm modal closed on cancel');
assert.strictEqual(saveCleared, 0, 'save still intact after cancel');
assert.notStrictEqual(ctx.G, null, 'run state G still intact after cancel');
console.log('[PASS] Test 3: Cancel closes confirm modal without ending run');

// Test 4: Pressing Escape while confirm modal is open closes it safely
ctx.abandonRun();
assert.strictEqual(elements['abandon-confirm-modal'].classList.contains('open'), true);
let prevented = false;
listeners.keydown.forEach(fn => fn({ key: 'Escape', preventDefault: () => { prevented = true; } }));
assert.strictEqual(prevented, true, 'Escape prevented default');
assert.strictEqual(elements['abandon-confirm-modal'].classList.contains('open'), false, 'Escape closed confirm modal');
assert.strictEqual(saveCleared, 0, 'Escape did not wipe save');
console.log('[PASS] Test 4: Escape key cancels confirmation safely');

// Test 5: Confirming abandon wipes save, closes both modals, and returns to home screen
ctx.abandonRun();
ctx.confirmAbandonRun();
assert.strictEqual(elements['abandon-confirm-modal'].classList.contains('open'), false, 'confirm modal closed');
assert.strictEqual(elements['settings-modal'].classList.contains('open'), false, 'settings modal closed');
assert.strictEqual(saveCleared, 1, 'save cleared exactly once');
assert.ok(introStopped, 'exiting cancels the Lee intro');
assert.strictEqual(ctx.G, null, 'run state cleared');
assert.strictEqual(currentScreen, 'scr-home', 'returned to home screen');
console.log('[PASS] Test 5: confirmAbandonRun ends run, clears save, and exits to home screen');

// Test 6: On home screen (!G), settings modal restores backup button
ctx.currentScreenId = 'scr-home';
ctx.openSettingsModal();
assert.strictEqual(elements['btn-set-backup'].style.display, 'block', 'backup button visible on home screen');
assert.strictEqual(elements['btn-set-backup'].hidden, false, 'backup button hidden attr cleared on home screen');
console.log('[PASS] Test 6: backup button shown only on home screen');
