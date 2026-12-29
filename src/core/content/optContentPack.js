/**
 * Custom Enchantment Events, Relics, and Wither Curse Content Pack
 * for Crypto Spire Optimized Edition (密碼學尖塔全面優化版).
 *
 * Adds:
 * - 4 Events: 尖塔教科書 (F2+), 抉擇，抉擇 (F1+), 昨日的自己 (F8+), 隱密的森林 (F2+)
 * - 5 Relics: 打火機 (rare), 大砲 (uncommon), 王室印章 (shop), 迴力鏢 (shop), 阻尼器 (event)
 * - 1 Status: 凋萎 (cur_wither, eternal, end-of-turn 3 blockable damage)
 */
import { HOOK_PRIORITY } from '../contracts.js';
import { getTextbookEnchantmentId } from '../enchantments/enchantmentCatalog.js';

export const OPT_NEW_RELICS = Object.freeze({
  rel_lighter: Object.freeze({
    id: 'rel_lighter',
    name: '打火機',
    rarity: 'rare',
    price: 230,
    icon: '🔥',
    desc: '有附魔的攻擊卡現在會造成雙倍傷害。',
  }),
  rel_cannon: Object.freeze({
    id: 'rel_cannon',
    name: '大砲',
    rarity: 'uncommon',
    price: 165,
    icon: '💣',
    desc: '升級後的攻擊牌額外造成 3 點傷害。',
  }),
  rel_royal_seal: Object.freeze({
    id: 'rel_royal_seal',
    name: '王室印章',
    rarity: 'shop',
    price: 165,
    icon: '👑',
    desc: '拾起時，選擇 1 張牌組裡的牌附魔【王室認證】（獲得固有、保留詞條）。',
  }),
  rel_boomerang: Object.freeze({
    id: 'rel_boomerang',
    name: '迴力鏢',
    rarity: 'shop',
    price: 175,
    icon: '🪃',
    desc: '拾起時，選擇 1 張牌組裡的攻擊牌附魔【迴力鏢】（每當你在戰鬥中打出這張牌時，傷害 +5，僅限本場戰鬥）。',
  }),
  rel_damper: Object.freeze({
    id: 'rel_damper',
    name: '阻尼器',
    rarity: 'event',
    price: 0,
    icon: '🛡️',
    desc: '戰鬥開始時獲得 20 點格擋，且前 2 回合獲得臨時「壁壘」效果（格擋不會在回合開始時消失）。',
  }),
});

export const OPT_WITHER_CURSE = Object.freeze({
  id: 'cur_wither',
  name: '凋萎',
  hero: 'STATUS',
  type: 'status',
  rarity: 'status',
  art: 'cur_wither',
  cost: 0,
  damage: 0,
  hits: 0,
  block: 0,
  draw: 0,
  energyGain: 0,
  vuln: 0,
  weak: 0,
  aoe: false,
  exhaust: false,
  ethereal: false,
  eternal: true,
  unplayable: true,
  special: 'curse_wither',
  desc: '無法打出。若這張牌回合結束時仍在手牌中，受到 3 點傷害（可被格擋）。永恆。',
});

export const OPT_NEW_EVENTS = Object.freeze([
  Object.freeze({
    id: 'ev_spire_textbook',
    minFloor: 2,
    title: '尖塔教科書',
    story: '在高塔迴廊的石檯上靜靜放著一本燙金封面的《尖塔實戰教科書》。書頁間留有前人以密文批註的心法，似乎能為你的招式銘刻永久附魔……',
    opts: Object.freeze([
      Object.freeze({
        t: '研讀並附魔',
        s: '選擇 1 張牌組中的牌附魔（攻擊牌 +2 攻擊／技能牌 +2 防禦／能力牌打出時抽 2 張牌）',
        a: 'opt_textbook_enchant',
      }),
      Object.freeze({ t: '合上書本離開', s: '不改動牌組', a: 'leave' }),
    ]),
  }),
  Object.freeze({
    id: 'ev_choices_choices',
    minFloor: 1,
    title: '抉擇，抉擇',
    story: '岔路中央的雙面天秤緩緩擺動。左側懸著澄澈的靈液量杯，右側燃著狂烈赤紅火印，彷彿要你權衡眼前與長遠的代價……',
    opts: Object.freeze([
      Object.freeze({
        t: '獻出藥水',
        s: '失去隨機 1 罐藥水，獲得 8 點最大生命值',
        a: 'opt_choices_potion',
      }),
      Object.freeze({
        t: '燃血激發活力',
        s: '失去 10 點生命值，為 1 張攻擊牌附魔【活力】（首次打出時攻擊力 +8）',
        a: 'opt_choices_vigor',
      }),
      Object.freeze({ t: '轉身離開', s: '什麼也不做', a: 'leave' }),
    ]),
  }),
  Object.freeze({
    id: 'ev_yesterday_self',
    minFloor: 8,
    title: '昨日的自己',
    story: '高塔深處一面佈滿裂痕的巨鏡裡，映出昨日遍體鱗傷卻依然屹立的自己。沉重的阻尼護甲與迅捷的殘影在鏡中交錯，等待你做出取捨……',
    opts: Object.freeze([
      Object.freeze({
        t: '承接阻尼重甲',
        s: '獲得事件遺物【阻尼器】（開局 20 格擋與前 2 回合壁壘），加入狀態牌【凋萎】',
        a: 'opt_yesterday_damper',
      }),
      Object.freeze({
        t: '追尋迅捷殘影',
        s: '失去 8 點最大生命值，隨機為牌組內 3 張牌附魔【迅捷】（首次打出抽 1 張牌）',
        a: 'opt_yesterday_swift',
      }),
      Object.freeze({ t: '打破幻象離開', s: '離開鏡前', a: 'leave' }),
    ]),
  }),
  Object.freeze({
    id: 'ev_hidden_forest',
    minFloor: 2,
    title: '隱密的森林',
    story: '穿過殘破石牆後的窄縫，一片被幽藍苔蘚與古木覆蓋的隱密林地赫然展開。林間的磨劍石與發光樹種正散發寧靜能量……',
    opts: Object.freeze([
      Object.freeze({
        t: '林間鍛造',
        s: '選擇 1 張牌組中的牌升級',
        a: 'opt_forest_upgrade',
      }),
      Object.freeze({
        t: '密林播種',
        s: '選擇 1 張牌組中的牌附魔【播種】（首次打出時獲得 1 點能量）',
        a: 'opt_forest_sow',
      }),
      Object.freeze({ t: '靜靜離開', s: '繼續前進', a: 'leave' }),
    ]),
  }),
]);

export const OPT_EVENT_IDS = Object.freeze(OPT_NEW_EVENTS.map((e) => e.id));

const OPT_CURSE_ART_SVG = `<svg viewBox="0 0 130 76" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="cw_bg" cx="50%" cy="46%" r="65%">
      <stop offset="0%" stop-color="#3b152a"/><stop offset="60%" stop-color="#1b0a17"/><stop offset="100%" stop-color="#09040a"/>
    </radialGradient>
  </defs>
  <rect width="130" height="76" fill="url(#cw_bg)"/>
  <g stroke="#140812" stroke-width="2" stroke-linejoin="round">
    <path d="M65 68 C64 52 60 40 65 24 C69 16 74 12 79 10" fill="none" stroke="#6b3b54" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M63 44 C46 42 36 32 34 22 C46 24 56 31 63 40 Z" fill="#4c1d3d"/>
    <path d="M66 36 C84 32 94 22 96 14 C84 16 74 22 66 32 Z" fill="#5b2149"/>
    <path d="M65 24 C56 14 58 6 66 6 C74 6 76 16 65 24 Z" fill="#881337"/>
    <path d="M65 24 C74 20 82 26 78 34 C72 34 66 30 65 24 Z" fill="#9f1239"/>
  </g>
  <g fill="#f472b6" opacity="0.65">
    <circle cx="44" cy="54" r="2.2"/><circle cx="88" cy="48" r="1.8"/><circle cx="76" cy="60" r="1.6"/>
  </g>
</svg>`;

const EVENT_CG_SVGS = Object.freeze({
  ev_spire_textbook: `<svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
    <defs><radialGradient id="cg_tb" cx="50%" cy="48%" r="65%"><stop offset="0%" stop-color="#3b2618"/><stop offset="100%" stop-color="#110b0d"/></radialGradient></defs>
    <rect width="360" height="200" fill="url(#cg_tb)"/>
    <rect x="78" y="138" width="204" height="36" rx="4" fill="#2d2326" stroke="#110b0d" stroke-width="3"/>
    <path d="M98 138 L178 122 L178 52 L98 66 Z" fill="#e7d9b9" stroke="#221610" stroke-width="3"/>
    <path d="M262 138 L182 122 L182 52 L262 66 Z" fill="#d8c59e" stroke="#221610" stroke-width="3"/>
    <path d="M112 82 H164 M112 96 H160 M112 110 H154 M196 82 H248 M196 96 H244 M196 110 H238" stroke="#6c4d2d" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="180" cy="40" r="16" fill="none" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="4 3"/>
    <polygon points="180,27 186,40 180,53 174,40" fill="#fbbf24" stroke="#1b120b" stroke-width="1.8"/>
  </svg>`,
  ev_choices_choices: `<svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
    <defs><radialGradient id="cg_cc" cx="50%" cy="45%" r="68%"><stop offset="0%" stop-color="#2c192d"/><stop offset="100%" stop-color="#0d0912"/></radialGradient></defs>
    <rect width="360" height="200" fill="url(#cg_cc)"/>
    <rect x="174" y="42" width="12" height="128" rx="3" fill="#94784b" stroke="#150f0d" stroke-width="2.5"/>
    <rect x="134" y="164" width="92" height="14" rx="4" fill="#6f5836" stroke="#150f0d" stroke-width="2.5"/>
    <line x1="92" y1="68" x2="268" y2="54" stroke="#d4af64" stroke-width="5" stroke-linecap="round"/>
    <path d="M92 68 L74 118 H114 Z" fill="none" stroke="#a68a58" stroke-width="2"/>
    <path d="M68 118 Q94 134 120 118 Z" fill="#475569" stroke="#150f0d" stroke-width="2"/>
    <circle cx="94" cy="108" r="11" fill="#38bdf8" stroke="#0c1929" stroke-width="2"/>
    <path d="M268 54 L248 106 H288 Z" fill="none" stroke="#a68a58" stroke-width="2"/>
    <path d="M242 106 Q268 122 294 106 Z" fill="#475569" stroke="#150f0d" stroke-width="2"/>
    <path d="M268 78 C258 92 262 104 268 106 C276 104 278 90 268 78 Z" fill="#fb7185" stroke="#220910" stroke-width="2"/>
  </svg>`,
  ev_yesterday_self: `<svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
    <defs><radialGradient id="cg_ys" cx="50%" cy="50%" r="65%"><stop offset="0%" stop-color="#1e2236"/><stop offset="100%" stop-color="#0a0910"/></radialGradient></defs>
    <rect width="360" height="200" fill="url(#cg_ys)"/>
    <ellipse cx="180" cy="102" rx="64" ry="78" fill="#1e293b" stroke="#b69358" stroke-width="6"/>
    <ellipse cx="180" cy="102" rx="54" ry="68" fill="#0f172a" stroke="#110d0b" stroke-width="2"/>
    <path d="M150 156 C152 122 162 104 180 104 C198 104 208 122 210 156 Z" fill="#334155" stroke="#0b0f19" stroke-width="2.5"/>
    <circle cx="180" cy="82" r="18" fill="#475569" stroke="#0b0f19" stroke-width="2.5"/>
    <path d="M142 52 L176 98 L162 132 L212 152" fill="none" stroke="#7dd3fc" stroke-width="2.2" opacity="0.8"/>
    <path d="M206 58 L176 98" fill="none" stroke="#f472b6" stroke-width="1.8" opacity="0.7"/>
  </svg>`,
  ev_hidden_forest: `<svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
    <defs><radialGradient id="cg_hf" cx="50%" cy="46%" r="68%"><stop offset="0%" stop-color="#153229"/><stop offset="100%" stop-color="#07110f"/></radialGradient></defs>
    <rect width="360" height="200" fill="url(#cg_hf)"/>
    <rect x="46" y="18" width="22" height="164" fill="#1b2b24" stroke="#08110e" stroke-width="2.5"/>
    <rect x="290" y="14" width="24" height="170" fill="#1b2b24" stroke="#08110e" stroke-width="2.5"/>
    <ellipse cx="180" cy="166" rx="126" ry="24" fill="#12271f" stroke="#08110e" stroke-width="2"/>
    <path d="M110 156 L138 128 L160 156 Z" fill="#475569" stroke="#0c141c" stroke-width="2.5"/>
    <path d="M208 158 C208 124 224 104 242 96 C238 120 226 142 208 158 Z" fill="#22c55e" stroke="#092113" stroke-width="2.2"/>
    <path d="M208 158 C206 130 192 114 176 110 C182 130 194 146 208 158 Z" fill="#4ade80" stroke="#092113" stroke-width="2.2"/>
    <circle cx="212" cy="82" r="5" fill="#bbf7d0"/><circle cx="152" cy="76" r="3.5" fill="#86efac"/><circle cx="246" cy="64" r="3" fill="#4ade80"/>
  </svg>`,
});

function currentRun(host) {
  return typeof G !== 'undefined' ? G : host.G;
}

function createDeterministicRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getValidPotionIndices(run) {
  if (!run || !Array.isArray(run.potions)) return [];
  const cap = typeof window !== 'undefined' && typeof window.getMaxPotionSlots === 'function'
    ? window.getMaxPotionSlots()
    : run.potions.length;
  const out = [];
  for (let i = 0; i < Math.min(cap, run.potions.length); i++) {
    if (run.potions[i]) out.push(i);
  }
  return out;
}

/**
 * Computes player-side flat additive attack bonuses inside legacy `calcDmg`
 * so `rel_lighter` can apply exact 2× scaling right at the Pen Nib stage.
 */
export function computeLegacyPlayerFlatDamage(run, combat) {
  if (!run || !combat) return 0;
  let flat = combat.bonusStr || 0;
  const relics = run.relics || [];
  if (relics.includes('rel_kerck')) flat += 2;
  if (relics.includes('rel_bloodkey')) flat += 3;
  if (relics.includes('rel_nonce') && !combat.firstAtkDone) flat += 5;
  if (run.hero?.id === 'DES' && combat.desStance === 'L') flat += 2;
  flat += combat.nextAtkBonus || 0;
  return flat;
}

const installedHosts = new WeakSet();

/**
 * Installs all 4 custom events, 5 custom relics, Wither curse, and combat/pickup hooks
 * cleanly onto the legacy runtime without mutating root `crypto_spire.html`.
 *
 * @param {object} options
 * @param {import('../hooks/HookBus.js').HookBus} options.hookBus
 * @param {import('../enchantments/EnchantmentSystem.js').EnchantmentSystem} options.enchantSystem
 * @param {() => any} [options.getActiveAttackCard]
 */
export function installOptContentPack({ hookBus, enchantSystem, getActiveAttackCard } = {}) {
  const host = globalThis.window ?? globalThis;
  if (installedHosts.has(host)) return;
  installedHosts.add(host);

  const getRun = () => currentRun(host);
  const gameData = typeof GAME_DATA !== 'undefined' ? GAME_DATA : host.GAME_DATA;

  // 1. Register 5 Relics, 1 Curse Card, and 4 Events into GAME_DATA & lookup tables
  if (gameData) {
    if (gameData.relics) {
      for (const [id, relic] of Object.entries(OPT_NEW_RELICS)) {
        if (!gameData.relics[id]) gameData.relics[id] = { ...relic };
      }
    }
    if (gameData.cards && !gameData.cards.cur_wither) {
      gameData.cards.cur_wither = { ...OPT_WITHER_CURSE };
    }
    if (Array.isArray(gameData.events)) {
      for (const ev of OPT_NEW_EVENTS) {
        if (!gameData.events.some((existing) => existing.id === ev.id)) {
          gameData.events.push({
            ...ev,
            opts: ev.opts.map((o) => ({ ...o })),
          });
        }
      }
    }
  }

  // Register floor gates, hover previews, and HP costs on legacy tables
  if (typeof EVENT_MIN_FLOOR !== 'undefined') {
    for (const ev of OPT_NEW_EVENTS) EVENT_MIN_FLOOR[ev.id] = ev.minFloor;
  }
  if (typeof EVENT_ACTION_RELIC_PREVIEW !== 'undefined') {
    EVENT_ACTION_RELIC_PREVIEW.opt_yesterday_damper = 'rel_damper';
  }
  if (typeof EVENT_CURSE_BY_ACTION !== 'undefined') {
    EVENT_CURSE_BY_ACTION.opt_yesterday_damper = 'cur_wither';
  }
  if (typeof EVENT_HP_COSTS !== 'undefined') {
    EVENT_HP_COSTS.opt_choices_vigor = 10;
  }

  // 2. Bespoke Card Art for `cur_wither` & Event CG SVGs for the 4 new events
  if (typeof host.getCardArtSVG === 'function') {
    const origCardArt = host.getCardArtSVG;
    host.getCardArtSVG = function (art, ...rest) {
      if (art === 'cur_wither') return OPT_CURSE_ART_SVG;
      return origCardArt.call(this, art, ...rest);
    };
  }
  if (typeof host.getEventCGSVG === 'function') {
    const origEventCg = host.getEventCGSVG;
    host.getEventCGSVG = function (evId, ...rest) {
      if (Object.prototype.hasOwnProperty.call(EVENT_CG_SVGS, evId)) {
        return EVENT_CG_SVGS[evId];
      }
      return origEventCg.call(this, evId, ...rest);
    };
  }

  // 3. Ensure all 4 custom events are reachable across ALL Act 1 variants (corridor / human_city / archive)
  if (typeof host.planMapVisit === 'function') {
    const origPlanMapVisit = host.planMapVisit;
    host.planMapVisit = function (nd, rng, ...rest) {
      const visit = origPlanMapVisit.call(this, nd, rng, ...rest);
      const run = getRun();
      if (!visit || visit.kind !== 'event' || !run || run.act !== 1) return visit;
      // Corridor already includes non-prefixed events directly in actEvents.
      // For human_city and archive, blend eligible unused custom events fairly into the pool.
      if (run.act1Variant === 'human_city' || run.act1Variant === 'archive') {
        const floor = nd?.floor ?? run.floor ?? 1;
        const unusedCustom = OPT_NEW_EVENTS.filter(
          (ev) => floor >= ev.minFloor && !(run.usedEvents || []).includes(ev.id)
        );
        if (unusedCustom.length > 0) {
          const r = typeof rng === 'function' ? rng : Math.random;
          const totalPoolApprox = 14 + unusedCustom.length;
          if (r() < unusedCustom.length / totalPoolApprox) {
            const chosen = unusedCustom[Math.min(unusedCustom.length - 1, Math.floor(r() * unusedCustom.length))];
            visit.eventId = chosen.id;
            visit.eventSeed = (Math.floor(r() * 0xFFFFFFFF) >>> 0) || 1;
          }
        }
      }
      return visit;
    };
  }

  // 4. Event availability guards (`eventUnavailable`)
  if (typeof host.eventUnavailable === 'function') {
    const origUnavailable = host.eventUnavailable;
    host.eventUnavailable = function (act, ...rest) {
      const run = getRun();
      if (!run) return origUnavailable.call(this, act, ...rest);
      switch (act) {
        case 'opt_textbook_enchant': {
          const ok = (run.deck || []).some((c) => Boolean(getTextbookEnchantmentId(c)));
          return ok ? '' : '牌組中沒有可附魔的卡牌';
        }
        case 'opt_choices_potion':
          return getValidPotionIndices(run).length > 0 ? '' : '目前沒有藥水';
        case 'opt_choices_vigor': {
          if (run.hp <= 10) return '生命值不足';
          const ok = enchantSystem
            ? enchantSystem.getEligibleCards(run.deck, 'ench_vigor').length > 0
            : false;
          return ok ? '' : '牌組中沒有可附魔的攻擊牌';
        }
        case 'opt_yesterday_damper':
          return run.relics?.includes('rel_damper') ? '已擁有阻尼器' : '';
        case 'opt_yesterday_swift': {
          if (run.maxHp <= 8) return '最大生命值不足';
          const ok = enchantSystem
            ? enchantSystem.getEligibleCards(run.deck, 'ench_swift').length > 0
            : false;
          return ok ? '' : '牌組中沒有可附魔的卡牌';
        }
        case 'opt_forest_upgrade':
          return (run.deck || []).some((c) => !c.upgraded && c.type !== 'status' && c.type !== 'curse')
            ? '' : '沒有可升級的牌';
        case 'opt_forest_sow': {
          const ok = enchantSystem
            ? enchantSystem.getEligibleCards(run.deck, 'ench_sow').length > 0
            : false;
          return ok ? '' : '牌組中沒有可附魔的卡牌';
        }
        default:
          return origUnavailable.call(this, act, ...rest);
      }
    };
  }

  // 5. Event Action Handlers (`runEventAction`)
  if (typeof host.runEventAction === 'function') {
    const origRunEventAction = host.runEventAction;
    host.runEventAction = function (act, ...rest) {
      const run = getRun();
      if (!run) return origRunEventAction.call(this, act, ...rest);

      if (act === 'opt_textbook_enchant') {
        const eligible = (run.deck || []).filter((c) => Boolean(getTextbookEnchantmentId(c)));
        if (!eligible.length) {
          host.showEventResult?.('牌組中沒有可附魔的卡牌，你合上了教科書。');
          return;
        }
        host.openCustomCardModal?.(
          '尖塔教科書：選擇 1 張牌附魔（攻+2傷／技+2盾／能抽2牌）',
          eligible,
          (picked) => {
            const enchId = getTextbookEnchantmentId(picked);
            if (enchId && enchantSystem) {
              enchantSystem.enchantCard(picked, enchId, 1);
            }
            host.closeCardModal?.();
            host.updateTopBar?.();
            const label = picked.type === 'attack'
              ? '傷害 +2'
              : picked.type === 'skill'
                ? '格擋 +2'
                : '打出時抽 2 張牌';
            host.showEventResult?.(`你在書頁間悟得要訣，為【${picked.name}】刻寫了【尖塔教範】（${label}）！`, [picked]);
          },
          false
        );
        return;
      }

      if (act === 'opt_choices_potion') {
        const slots = getValidPotionIndices(run);
        if (!slots.length) {
          host.showEventResult?.('你身上沒有藥水可供獻出。');
          return;
        }
        const rng = createDeterministicRng((run.eventSeed || 1) ^ 0x51a7);
        const slotIdx = slots[Math.floor(rng() * slots.length)];
        const lostId = run.potions[slotIdx];
        const lostName = gameData?.potions?.[lostId]?.name || '藥水';
        run.potions[slotIdx] = null;
        run.maxHp += 8;
        run.hp = Math.min(run.maxHp, run.hp + 8);
        host.updateTopBar?.();
        host.showEventResult?.(`你交出了【${lostName}】，天秤傾斜並賜予你 +8 最大生命值！`);
        return;
      }

      if (act === 'opt_choices_vigor') {
        const eligible = enchantSystem ? enchantSystem.getEligibleCards(run.deck, 'ench_vigor') : [];
        if (!eligible.length || run.hp <= 10) {
          host.showEventResult?.('你無法承擔赤印的代價，只好作罷。');
          return;
        }
        host.openCustomCardModal?.(
          '抉擇，抉擇：選擇 1 張攻擊牌附魔【活力】（首次打出 +8 攻擊力）',
          eligible,
          (picked) => {
            run.hp = Math.max(1, run.hp - 10);
            enchantSystem.enchantCard(picked, 'ench_vigor', 1);
            host.closeCardModal?.();
            host.updateTopBar?.();
            host.showEventResult?.(`你失去了 10 點生命值，為【${picked.name}】附魔了【活力】（每場戰鬥首次打出攻擊力 +8）！`, [picked]);
          },
          false
        );
        return;
      }

      if (act === 'opt_yesterday_damper') {
        host.grantRelic?.('rel_damper');
        const curse = host.cloneCard ? host.cloneCard('cur_wither') : { ...OPT_WITHER_CURSE, uid: Math.random().toString(36).slice(2) };
        if (typeof host.addCardToDeck === 'function') host.addCardToDeck(curse);
        else run.deck.push(curse);
        host.markCardsSeen?.(['cur_wither']);
        host.updateTopBar?.();
        host.showEventResult?.('你從鏡影手中接過事件遺物【阻尼器】，但沉重的【凋萎】狀態牌也隨之烙印在牌組之中！', [curse]);
        return;
      }

      if (act === 'opt_yesterday_swift') {
        const allEligible = enchantSystem ? enchantSystem.getEligibleCards(run.deck, 'ench_swift') : [];
        if (!allEligible.length || run.maxHp <= 8) {
          host.showEventResult?.('鏡面化作塵埃，未能刻下附魔。');
          return;
        }
        run.maxHp = Math.max(1, run.maxHp - 8);
        run.hp = Math.min(run.hp, run.maxHp);
        const rng = createDeterministicRng((run.eventSeed || 1) ^ 0x9b3c);
        const shuffleLocal = (arr) => {
          const copy = arr.slice();
          for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
          }
          return copy;
        };
        const unenchanted = shuffleLocal(allEligible.filter((c) => !c.enchantment));
        const already = shuffleLocal(allEligible.filter((c) => Boolean(c.enchantment)));
        const picked = [...unenchanted, ...already].slice(0, 3);
        for (const c of picked) enchantSystem.enchantCard(c, 'ench_swift', 1);
        host.updateTopBar?.();
        host.showEventResult?.(`你失去了 8 點最大生命值，為 ${picked.length} 張卡牌附魔了【迅捷】（每場戰鬥首次打出抽 1 張牌）！`, picked);
        return;
      }

      if (act === 'opt_forest_upgrade') {
        const upgradable = (run.deck || []).filter((c) => !c.upgraded && c.type !== 'status' && c.type !== 'curse');
        if (!upgradable.length) {
          host.showEventResult?.('牌組中沒有可升級的卡牌。');
          return;
        }
        host.openCustomCardModal?.(
          '隱密的森林：選擇 1 張卡牌進行升級',
          upgradable,
          (picked) => {
            host.upgradeCardObj?.(picked);
            host.closeCardModal?.();
            host.updateTopBar?.();
            host.showEventResult?.(`林間磨石綻放清光，【${picked.name}】已完成升級！`, [picked]);
          },
          false
        );
        return;
      }

      if (act === 'opt_forest_sow') {
        const eligible = enchantSystem ? enchantSystem.getEligibleCards(run.deck, 'ench_sow') : [];
        if (!eligible.length) {
          host.showEventResult?.('牌組中沒有可附魔的卡牌。');
          return;
        }
        host.openCustomCardModal?.(
          '隱密的森林：選擇 1 張牌附魔【播種】（首次打出獲得 1 點能量）',
          eligible,
          (picked) => {
            enchantSystem.enchantCard(picked, 'ench_sow', 1);
            host.closeCardModal?.();
            host.updateTopBar?.();
            host.showEventResult?.(`你在【${picked.name}】上種下光種，獲得【播種】（每場戰鬥首次打出獲得 1 點能量）！`, [picked]);
          },
          false
        );
        return;
      }

      return origRunEventAction.call(this, act, ...rest);
    };
  }

  // 6. Shop Relic Pickup Modals (`rel_royal_seal` & `rel_boomerang`)
  if (typeof host.grantRelic === 'function') {
    const origGrantRelic = host.grantRelic;
    host.grantRelic = function (rid, opts = {}, ...rest) {
      const ok = origGrantRelic.call(this, rid, opts, ...rest);
      if (!ok || opts?.skipPickupEffects || !enchantSystem) return ok;
      const run = getRun();
      if (!run || !Array.isArray(run.deck)) return ok;

      if (rid === 'rel_royal_seal') {
        const eligible = enchantSystem.getEligibleCards(run.deck, 'ench_royal_seal');
        if (eligible.length > 0 && typeof host.openCustomCardModal === 'function') {
          host.openCustomCardModal(
            '王室印章：選擇 1 張牌附魔【王室認證】（獲得固有與保留）',
            eligible,
            (picked) => {
              enchantSystem.enchantCard(picked, 'ench_royal_seal', 1);
              host.closeCardModal?.();
              host.updateTopBar?.();
              if (typeof host.saveMerchant === 'function' && (typeof currentScreenId !== 'undefined' && currentScreenId === 'scr-shop')) {
                host.saveMerchant();
              }
              host.showFsToast?.(`已為【${picked.name}】刻寫【王室認證】（固有・保留）！`);
            },
            true
          );
        }
      } else if (rid === 'rel_boomerang') {
        const eligible = enchantSystem.getEligibleCards(run.deck, 'ench_boomerang');
        if (eligible.length > 0 && typeof host.openCustomCardModal === 'function') {
          host.openCustomCardModal(
            '迴力鏢：選擇 1 張攻擊牌附魔【迴力鏢】（本場戰鬥每次打出傷害 +5）',
            eligible,
            (picked) => {
              enchantSystem.enchantCard(picked, 'ench_boomerang', 1);
              host.closeCardModal?.();
              host.updateTopBar?.();
              if (typeof host.saveMerchant === 'function' && (typeof currentScreenId !== 'undefined' && currentScreenId === 'scr-shop')) {
                host.saveMerchant();
              }
              host.showFsToast?.(`已為【${picked.name}】刻寫【迴力鏢】（本場每次打出傷害 +5）！`);
            },
            true
          );
        }
      }
      return ok;
    };
  }

  // 7. `rel_lighter` (打火機): Enchanted Attack cards deal 2× damage (exact pre-vuln/weak doubling!)
  if (typeof host.calcDmg === 'function') {
    const origCalcDmg = host.calcDmg;
    host.calcDmg = function (raw, target, explicitCard = null) {
      const run = getRun();
      const combat = run?.combat;
      const card = explicitCard ?? (typeof getActiveAttackCard === 'function' ? getActiveAttackCard() : null);
      if (
        run &&
        combat &&
        card &&
        card.type === 'attack' &&
        card.enchantment &&
        run.relics?.includes('rel_lighter')
      ) {
        const flat = computeLegacyPlayerFlatDamage(run, combat);
        return origCalcDmg.call(this, raw * 2 + flat, target);
      }
      return origCalcDmg.call(this, raw, target);
    };
  }

  // 8. `cur_wither` (凋萎): End-of-turn 3 blockable damage (Eternal status card)
  if (typeof host.getCurseTriggerPill === 'function') {
    const origPill = host.getCurseTriggerPill;
    host.getCurseTriggerPill = function (card, ...rest) {
      if (card?.special === 'curse_wither') return `${card.name} · 凋萎侵蝕`;
      return origPill.call(this, card, ...rest);
    };
  }
  if (typeof host.resolveEndTurnCurses === 'function') {
    const origResolveEndTurnCurses = host.resolveEndTurnCurses;
    host.resolveEndTurnCurses = async function (C, token, opts = {}) {
      await origResolveEndTurnCurses.call(this, C, token, opts);
      const run = getRun();
      if (!C || !Array.isArray(C.hand) || !run || run.combat !== C) return;
      const curTok = typeof actionToken !== 'undefined' ? actionToken : host.actionToken;
      const activeToken = token ?? curTok;
      const retainAll = Boolean(opts?.retainAll);
      const withers = C.hand.filter((c) => c && c.special === 'curse_wither');
      for (const card of withers) {
        const nowTok = typeof actionToken !== 'undefined' ? actionToken : host.actionToken;
        if (activeToken !== nowTok || !getRun()?.combat) return;
        const stayInHand = !card.ethereal && (retainAll || Boolean(card.retain));
        const shouldDiscardAfter = !stayInHand && !card.ethereal;
        if (shouldDiscardAfter) {
          const idx = C.hand.indexOf(card);
          if (idx >= 0) C.hand.splice(idx, 1);
          host.renderCombat?.();
        }
        const applyWitherDamage = () => {
          const heroEl = typeof document !== 'undefined' ? document.getElementById('hero-unit') : null;
          const damage = C.intangible > 0 ? 1 : 3;
          const blocked = Math.min(C.block || 0, damage);
          C.block = Math.max(0, (C.block || 0) - blocked);
          let hpLoss = damage - blocked;
          if (!hpLoss) {
            if (heroEl) {
              host.pulseAura?.(heroEl, 'aura-pulse-blue');
              host.popUnitText?.(heroEl, '格擋！', '#38bdf8');
            }
          } else {
            const reduced = typeof host.calcTungstenLoss === 'function' ? host.calcTungstenLoss(hpLoss) : hpLoss;
            hpLoss = typeof host.absorbCombatHpDamage === 'function' ? host.absorbCombatHpDamage(C, reduced) : reduced;
            if (hpLoss > 0) {
              if (heroEl) {
                host.spawnSlashVFX?.(heroEl, '#be185d');
                heroEl.classList.remove('shake');
                void heroEl.offsetWidth;
                heroEl.classList.add('shake');
              }
              run.hp = Math.max(0, run.hp - hpLoss);
              host.popUnitText?.(heroEl, `${card.name} −${hpLoss} HP`, '#f87171');
              if (run.hp <= 0) host.trySaveFromDeath?.(heroEl);
            } else if (reduced === 0) {
              host.popUnitText?.(heroEl, '鎢桿免傷!', '#38bdf8');
            }
          }
        };
        if (typeof host.animateCurseCardTrigger === 'function') {
          const ok = await host.animateCurseCardTrigger(card, activeToken, {
            pill: `${card.name} · 凋萎侵蝕`,
            flyToDiscard: shouldDiscardAfter,
            holdAfterMs: 220,
            onApply: applyWitherDamage,
          });
          if (!ok) return;
        } else {
          applyWitherDamage();
          if (shouldDiscardAfter) C.discardPile.push(card);
        }
        host.renderCombat?.();
        if (run.hp <= 0) return;
      }
    };
  }

  // 9. Register Relic Hooks on HookBus (`rel_cannon` & `rel_damper`)
  if (hookBus) {
    // 大砲 (uncommon): upgraded Attack cards deal +3 damage
    hookBus.register({
      id: 'opt.relic.cannon.rawDamage',
      hook: 'modifyRawDamage',
      source: 'relic',
      scope: 'run',
      priority: HOOK_PRIORITY.relic,
      handler: (raw, ctx) => {
        if (ctx?.card?.type === 'attack' && ctx.card.upgraded && ctx.run?.relics?.includes('rel_cannon')) {
          return raw + 3;
        }
        return raw;
      },
    });

    // 阻尼器 (event): Combat start +20 Block & temporary Barricade for first 2 turns
    hookBus.register({
      id: 'opt.relic.damper.combatStart',
      hook: 'onCombatStart',
      source: 'relic',
      scope: 'run',
      priority: HOOK_PRIORITY.relic,
      handler: (ctx) => {
        const { run, combat } = ctx || {};
        if (!run || !combat || !run.relics?.includes('rel_damper')) return;
        if (combat.barricade) combat._permanentBarricade = true;
        combat.damperBarricadeTurns = 2;
        combat.barricade = true;
        if (typeof host.gainPlayerBlock === 'function') host.gainPlayerBlock(combat, 20);
        else combat.block = (combat.block || 0) + 20;
        const heroEl = typeof document !== 'undefined' ? document.getElementById('hero-unit') : null;
        if (heroEl) host.popUnitText?.(heroEl, '阻尼器 +20 格擋（臨時壁壘 2 回合）', '#38bdf8');
        host.renderCombat?.();
      },
    });

    // Preserve permanent Barricade if player plays 3DES Barricade while Damper is active
    hookBus.register({
      id: 'opt.relic.damper.trackPermanentBarricade',
      hook: 'onAfterCardPlayed',
      source: 'relic',
      scope: 'run',
      priority: HOOK_PRIORITY.relic,
      handler: (ctx) => {
        if (ctx?.card?.special === 'beta_barricade' && ctx.combat) {
          ctx.combat._permanentBarricade = true;
        }
      },
    });

    // Turn 2 start: 1st turn block kept, remaining turns 2 -> 1
    // Turn 3 start: 2nd turn block kept, remaining turns 1 -> 0, expire temporary Barricade
    hookBus.register({
      id: 'opt.relic.damper.turnStart',
      hook: 'onTurnStart',
      source: 'relic',
      scope: 'run',
      priority: HOOK_PRIORITY.relic,
      handler: (ctx) => {
        const combat = ctx?.combat;
        if (!combat || !(combat.damperBarricadeTurns > 0) || (combat.turnNum || 1) < 2) return;
        combat.damperBarricadeTurns -= 1;
        if (combat.damperBarricadeTurns <= 0 && !combat._permanentBarricade) {
          combat.barricade = false;
          const heroEl = typeof document !== 'undefined' ? document.getElementById('hero-unit') : null;
          if (heroEl) host.popUnitText?.(heroEl, '阻尼器臨時壁壘結束', '#94a3b8');
          host.renderCombat?.();
        }
      },
    });
  }
}
