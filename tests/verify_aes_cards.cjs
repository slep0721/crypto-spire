const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(require('path').resolve(__dirname, '..', 'crypto_spire.html'), 'utf8');
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// 1. JS Syntax check
new vm.Script(js);
console.log('[PASS] JS syntax valid');

// 2. Load GAME_DATA + SVG art + upgradeCardObj
const gameDataIdx = js.indexOf('const GAME_DATA = {');
const engineIdx = js.indexOf('// ==================== 全域狀態與 SL 存檔鍵');
const upgStart = js.indexOf('function upgradeCardObj(c)');
const upgEnd = js.indexOf('function showScreen(id)');
const code = js.slice(gameDataIdx, engineIdx) + '\n' + js.slice(upgStart, upgEnd) + '\n;({ GAME_DATA, getCardArtSVG, getEventCGSVG, upgradeCardObj })';
const { GAME_DATA, getCardArtSVG, getEventCGSVG, upgradeCardObj } = vm.runInNewContext(code, {
  location: { protocol: 'http:' }, navigator: { userAgent: '' }, window: {}
});

// Check AES hero & relic
const aesHero = GAME_DATA.heroes.AES;
assert.strictEqual(aesHero.maxHp, 76);
assert.strictEqual(aesHero.mapFloors, 16);
assert.strictEqual(aesHero.starterDeck.length, 10);
console.log('[PASS] AES hero config:', aesHero.name, aesHero.maxHp, 'HP,', aesHero.mapFloors, 'floors,', aesHero.starterDeck.length, 'starter cards');

// Check all 50 solo + 3 mpOnly AES cards, arts, and upgrades
const aesCards = Object.values(GAME_DATA.cards).filter(c => c.hero === 'AES');
const byRar = { starter: 0, common: 0, uncommon: 0, rare: 0 };
const byRarMp = { common: 0, uncommon: 0, rare: 0 };
const seenArts = new Map();
let err = 0;

for (const c of aesCards) {
  if (c.mpOnly) byRarMp[c.rarity] = (byRarMp[c.rarity] || 0) + 1;
  else byRar[c.rarity] = (byRar[c.rarity] || 0) + 1;
  // Art check
  const svg = getCardArtSVG(c.art);
  if (!svg || !svg.includes(`bg_${c.art}`)) {
    console.error(`[FAIL] Card ${c.id} (${c.name}) did NOT render custom SVG (art=${c.art})`);
    err++;
  }
  const norm = svg.replace(/\s+/g, ' ').trim();
  if (seenArts.has(norm)) {
    console.error(`[FAIL] Card ${c.id} duplicates art of ${seenArts.get(norm)}`);
    err++;
  } else seenArts.set(norm, c.id);

  // XML balance check
  const stripped = svg.replace(/<!--[\s\S]*?-->/g, '');
  const stack = [];
  for (const m of stripped.matchAll(/<(\/)?([a-zA-Z0-9:_-]+)([^>]*?)(\/)?>/g)) {
    if (m[4]) continue;
    if (!m[1]) stack.push(m[2]);
    else {
      const top = stack.pop();
      if (top !== m[2]) { console.error(`[FAIL] XML mismatch in ${c.id}: </${m[2]}> vs </${top}>`); err++; break; }
    }
  }
  if (stack.length) { console.error(`[FAIL] Unclosed XML in ${c.id}: ${stack.join(',')}`); err++; }

  // Upgrade check
  const up = Object.assign({}, c, { upgraded: false });
  upgradeCardObj(up);
  const changed = up.cost !== c.cost || up.damage !== c.damage || up.block !== c.block ||
    up.draw !== c.draw || up.energyGain !== c.energyGain || up.vuln !== c.vuln ||
    up.weak !== c.weak || up.poison !== c.poison || up.innate !== c.innate || up.desc !== c.desc;
  if (!changed) {
    console.error(`[FAIL] Card ${c.id} (${c.name}) upgrade made NO change!`);
    err++;
  }
}

assert.strictEqual(aesCards.length, 53);
assert.deepStrictEqual(byRar, { starter: 4, common: 18, uncommon: 18, rare: 10 });
assert.deepStrictEqual(byRarMp, { common: 1, uncommon: 1, rare: 1 });
if (err > 0) process.exit(1);
console.log('[PASS] All 50 solo AES cards (4/18/18/10) + 3 mpOnly (1/1/1) have unique valid SVG card arts and meaningful upgrades!');

// Print upgrade preview table for quick human sanity review
console.log('\n--- AES Upgrade Sanity Table (sample check) ---');
for (const c of aesCards) {
  const up = Object.assign({}, c, { upgraded: false });
  upgradeCardObj(up);
  console.log(`${c.rarity.padEnd(8)} | ${c.id.padEnd(20)} | ${c.name.padEnd(6)} (${c.cost}) -> (${up.cost}) | ${c.desc}  ==>  ${up.desc}`);
}
