/**
 * Curated Event & Relic-Driven StS2 Enchantment Catalog for Crypto Spire Optimized Edition.
 *
 * All enchantments are granted exclusively through specific events & shop relics
 * (never a generic free campfire forge), and stored on `card.enchantment = { id, level }`
 * without ever mutating `card.id`.
 */

function isPlayableCard(card) {
  return Boolean(
    card &&
    card.type !== 'status' &&
    card.type !== 'curse' &&
    card.type !== 'unplayable' &&
    !card.unplayable &&
    card.special !== 'unplayable' &&
    card.playable !== false
  );
}

function getTriggers(card) {
  return card?._enchCombatState?.triggersThisCombat ?? 0;
}

function gainBlock(ctx, amount) {
  const combat = ctx?.combat ?? ctx?.C;
  if (!combat || !(amount > 0)) return;
  if (typeof ctx?.actions?.gainBlock === 'function') {
    ctx.actions.gainBlock(amount);
    return;
  }
  if (typeof ctx?.gainPlayerBlock === 'function') {
    ctx.gainPlayerBlock(combat, amount);
    return;
  }
  combat.block = (combat.block || 0) + amount;
}

function drawCards(ctx, count) {
  if (!(count > 0)) return;
  if (typeof ctx?.actions?.drawCards === 'function') {
    return ctx.actions.drawCards(count);
  }
  if (typeof ctx?.drawCards === 'function') {
    return ctx.drawCards(count);
  }
}

function gainEnergy(ctx, amount) {
  const combat = ctx?.combat ?? ctx?.C;
  if (!combat || !(amount > 0)) return;
  if (typeof ctx?.actions?.gainEnergy === 'function') {
    ctx.actions.gainEnergy(amount);
    return;
  }
  combat.energy = (combat.energy || 0) + amount;
  if (typeof ctx?.notify === 'function') ctx.notify(`播種 +${amount} 能量`, '#4ade80');
}

/** @type {readonly import('../contracts.js').EnchantmentDefinition[]} */
export const ENCHANTMENT_CATALOG = Object.freeze([
  // 1a. 尖塔教科書（攻擊牌）
  Object.freeze({
    id: 'ench_textbook_atk',
    name: '尖塔教範',
    rarity: 'common',
    color: '#f59e0b',
    icon: 'relic.blade',
    shortTag: '攻擊 +2',
    maxLevel: 1,
    cardText: () => '傷害 +2',
    describe: () => '傷害 +2。',
    eligible: (card) => isPlayableCard(card) && card.type === 'attack',
    modifyRawDamage: (raw, ctx) => (ctx?.card?.type === 'attack' ? raw + 2 : raw),
  }),

  // 1b. 尖塔教科書（技能牌）
  Object.freeze({
    id: 'ench_textbook_skill',
    name: '尖塔教範',
    rarity: 'common',
    color: '#38bdf8',
    icon: 'intent.defend',
    shortTag: '防禦 +2',
    maxLevel: 1,
    cardText: () => '格擋 +2',
    describe: () => '格擋 +2（若原本無格擋，打出時額外獲得 2 點格擋）。',
    eligible: (card) => isPlayableCard(card) && card.type === 'skill',
    modifyBlock: (block, ctx) => (ctx?.card?.type === 'skill' && (ctx.card.block || 0) > 0 ? block + 2 : block),
    onAfterCardPlayed: (ctx) => {
      if (ctx?.card?.type === 'skill' && !(ctx.card.block > 0)) {
        gainBlock(ctx, 2);
      }
    },
  }),

  // 1c. 尖塔教科書（能力牌）
  Object.freeze({
    id: 'ench_textbook_power',
    name: '尖塔教範',
    rarity: 'uncommon',
    color: '#a855f7',
    icon: 'relic.book',
    shortTag: '打出抽 2',
    maxLevel: 1,
    cardText: () => '打出抽 2 牌',
    describe: () => '打出時抽 2 張牌。',
    eligible: (card) => isPlayableCard(card) && card.type === 'power',
    onAfterCardPlayed: (ctx) => drawCards(ctx, 2),
  }),

  // 2. 王室印章 → 【王室認證】
  Object.freeze({
    id: 'ench_royal_seal',
    name: '王室認證',
    rarity: 'rare',
    color: '#facc15',
    icon: 'relic.crown',
    shortTag: '固有・保留',
    maxLevel: 1,
    grantInnate: true,
    grantRetain: true,
    cardText: () => '',
    describe: () => '獲得固有與保留詞條。',
    eligible: (card) => isPlayableCard(card),
  }),

  // 3. 抉擇，抉擇 → 【活力】
  Object.freeze({
    id: 'ench_vigor',
    name: '活力',
    rarity: 'uncommon',
    color: '#fb7185',
    icon: 'fx.ember_sigil',
    shortTag: '首發 +8 攻',
    oncePerCombat: true,
    maxLevel: 1,
    cardText: (_level, card) => (card?._enchCombatState && getTriggers(card) > 0 ? '（已觸發）' : '首發 +8 傷害'),
    describe: (_level, card) => {
      if (card?._enchCombatState && getTriggers(card) > 0) {
        return '首次打出攻擊力 +8（本場已觸發）。';
      }
      return '每場戰鬥首次打出時，攻擊力 +8。';
    },
    eligible: (card) => isPlayableCard(card) && card.type === 'attack',
    modifyRawDamage: (raw, ctx) => (getTriggers(ctx?.card) === 0 ? raw + 8 : raw),
  }),

  // 4. 商店遺物「迴力鏢」 → 【迴力鏢】
  Object.freeze({
    id: 'ench_boomerang',
    name: '迴力鏢',
    rarity: 'rare',
    color: '#34d399',
    icon: 'relic.boomerang',
    shortTag: '打出成長 +5',
    maxLevel: 1,
    cardText: (_level, card) => {
      const stacks = getTriggers(card);
      return stacks > 0 ? `打出 +5（+${stacks * 5}）` : '打出 +5 傷害';
    },
    describe: (_level, card) => {
      const stacks = getTriggers(card);
      if (stacks > 0) {
        return `本場戰鬥每次打出傷害 +5（目前 +${stacks * 5}）。`;
      }
      return '每當你在戰鬥中打出這張牌時，本場戰鬥傷害 +5。';
    },
    eligible: (card) => isPlayableCard(card) && card.type === 'attack',
    modifyRawDamage: (raw, ctx) => raw + getTriggers(ctx?.card) * 5,
  }),

  // 5. 昨日的自己 → 【迅捷】
  Object.freeze({
    id: 'ench_swift',
    name: '迅捷',
    rarity: 'uncommon',
    color: '#22d3ee',
    icon: 'relic.feather_wing',
    shortTag: '首發抽 1',
    oncePerCombat: true,
    maxLevel: 1,
    cardText: (_level, card) => (card?._enchCombatState && getTriggers(card) > 0 ? '（已觸發）' : '首發抽 1 牌'),
    describe: (_level, card) => {
      if (card?._enchCombatState && getTriggers(card) > 0) {
        return '首次打出時抽 1 張牌（本場已觸發）。';
      }
      return '每場戰鬥首次打出時，抽 1 張牌。';
    },
    eligible: (card) => isPlayableCard(card),
    onAfterCardPlayed: (ctx) => {
      if (getTriggers(ctx?.card) === 0) {
        return drawCards(ctx, 1);
      }
    },
  }),

  // 6. 隱密的森林 → 【播種】
  Object.freeze({
    id: 'ench_sow',
    name: '播種',
    rarity: 'uncommon',
    color: '#4ade80',
    icon: 'ui.energy',
    shortTag: '首發 +1 能',
    oncePerCombat: true,
    maxLevel: 1,
    cardText: (_level, card) => (card?._enchCombatState && getTriggers(card) > 0 ? '（已觸發）' : '首發 +1 能量'),
    describe: (_level, card) => {
      if (card?._enchCombatState && getTriggers(card) > 0) {
        return '首次打出時獲得 1 點能量（本場已觸發）。';
      }
      return '每場戰鬥首次打出時，獲得 1 點能量。';
    },
    eligible: (card) => isPlayableCard(card),
    onAfterCardPlayed: (ctx) => {
      if (getTriggers(ctx?.card) === 0) {
        gainEnergy(ctx, 1);
      }
    },
  }),
]);

export const ENCHANTMENT_BY_ID = Object.freeze(
  Object.fromEntries(ENCHANTMENT_CATALOG.map((def) => [def.id, def]))
);

/**
 * Returns the textbook enchantment ID matching a card's type.
 * @param {any} card
 * @returns {'ench_textbook_atk' | 'ench_textbook_skill' | 'ench_textbook_power' | null}
 */
export function getTextbookEnchantmentId(card) {
  if (!isPlayableCard(card)) return null;
  if (card.type === 'attack') return 'ench_textbook_atk';
  if (card.type === 'skill') return 'ench_textbook_skill';
  if (card.type === 'power') return 'ench_textbook_power';
  return null;
}

/**
 * @param {string | null | undefined} id
 * @returns {import('../contracts.js').EnchantmentDefinition | null}
 */
export function getEnchantmentDefinition(id) {
  return (id && ENCHANTMENT_BY_ID[id]) || null;
}
