const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'crypto_spire.html'), 'utf8');
function section(from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, from);
  return source.slice(start, end);
}
const G = {};
const { tracks, desired, bossKey } = vm.runInNewContext([
  section('const BGM_TRACKS =', 'const bgmAudioPool'),
  section('function isFinalLeeCombat(', 'function getActiveSceneTheme('),
  section('function getBossBgmTrackKey(', 'function syncBgmForScreen('),
  '({tracks: BGM_TRACKS, desired: getDesiredBgmKeyForScreen, bossKey: getBossBgmTrackKey})'
].join('\n'), { G });

for (const role of ['mirror', 'dial', 'author']) {
  const key = 'boss_ar_' + role;
  const track = tracks[key];
  assert.equal(track.src, 'assets/bgm/bgm_boss_ar_' + role + '.mp3');
  assert.ok(fs.statSync(path.join(root, track.src)).size > 0);
  assert.ok(track.gain > 0 && track.gain <= 1);
  assert.equal(track.restartOnSwitch, true);
  for (const coop of [false, true]) {
    G.isMultiplayer = coop;
    const enemies = (coop && role === 'mirror' ? ['RSA', 'AES'] : ['DES'])
      .map(hero => ({ id: 'en_ar_' + role, art: role === 'mirror' ? 'ar_mirror_' + hero : 'ar_' + role }));
    G.combat = { kind: 'boss', enemies, bossBgmStarted: false };
    assert.equal(bossKey(G.combat), key);
    assert.equal(desired('scr-combat'), null);
    G.combat.bossBgmStarted = true;
    assert.equal(desired('scr-combat'), key);
    assert.equal(desired('scr-map'), 'normal');
  }
}
G.combat = { kind: 'final_boss', enemies: [{ id: 'en_final_boss' }] };
assert.equal(desired('scr-combat'), 'boss_lee');
console.log('[PASS] Archive boss music, co-op mirrors, first enemy turn and Lee');
