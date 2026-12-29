import { HOOK_PRIORITY } from '../contracts.js';
import { ENCHANTMENT_CATALOG, getEnchantmentDefinition } from './enchantmentCatalog.js';

const RARITIES = [['common', 55], ['uncommon', 32], ['rare', 13]];
const PILES = ['hand', 'drawPile', 'discardPile', 'exhaustPile'];
const GRANTS = { retain: 'grantRetain', innate: 'grantInnate', ethereal: 'grantEthereal' };

function clampLevel(def, level) {
  return Math.min(def.maxLevel, Math.max(1, Math.trunc(level) || 1));
}

function runtimeField(card, key, value) {
  Object.defineProperty(card, key, { value, enumerable: false, configurable: true, writable: true });
  return value;
}

function newState(card) {
  return runtimeField(card, '_enchCombatState', { triggersThisCombat: 0, triggersThisTurn: 0 });
}

function* combatCards(combat) {
  for (const pile of PILES) yield* combat?.[pile] ?? [];
}

function isMultiplayer(ctx) {
  return ctx.run?.isMultiplayer || ctx.G?.isMultiplayer || ctx.combat?.isMultiplayer || ctx.C?.isMultiplayer;
}

export class EnchantmentSystem {
  constructor({ getRng, hookBus } = {}) {
    this.getRng = getRng;
    if (hookBus) this.registerHooks(hookBus);
  }

  isAvailableForRun(run) {
    return Boolean(run);
  }

  getDefinition(id) {
    return getEnchantmentDefinition(id);
  }

  getCardEnchantmentView(card) {
    const record = this.serializeCardEnchantment(card);
    if (!record) return null;
    const { id, level } = record;
    const { name, color, icon, shortTag, describe, cardText, rarity, oncePerCombat } = this.getDefinition(id);
    const fullDesc = describe(level, card);
    const shortDesc = typeof cardText === 'function' ? cardText(level, card) : fullDesc.split('。')[0];
    const spent = Boolean(oncePerCombat && (card?._enchCombatState?.triggersThisCombat ?? 0) > 0);
    return { id, name, color, icon, level, shortTag, shortDesc, fullDesc, rarity, spent };
  }

  canEnchantCard(card, enchId) {
    const def = this.getDefinition(enchId);
    if (!def) return { ok: false, reason: '找不到此附魔。' };
    if (!card || card.type === 'status' || card.type === 'curse' || card.type === 'unplayable' ||
        card.unplayable || card.special === 'unplayable' || card.playable === false) {
      return { ok: false, reason: '狀態牌、詛咒牌與無法打出的牌不能附魔。' };
    }
    const current = this.serializeCardEnchantment(card);
    if (current?.id === enchId && current.level >= def.maxLevel) {
      return { ok: false, reason: '此附魔已達最高等級。' };
    }
    // An existing enchantment's own keywords must not disqualify an upgrade.
    const base = card._baseFlags ? { ...card, ...card._baseFlags } : card;
    if (!def.eligible(base)) return { ok: false, reason: '這張牌不符合附魔條件。' };
    if (current && current.id !== enchId) {
      return { ok: true, reason: '將取代「' + this.getDefinition(current.id).name + '」。' };
    }
    return { ok: true };
  }

  enchantCard(card, enchId, level = 1) {
    const result = this.canEnchantCard(card, enchId);
    const current = this.serializeCardEnchantment(card);
    if (!result.ok) return { ...result, card, enchantment: current };
    const upgraded = current?.id === enchId;
    const requested = clampLevel(this.getDefinition(enchId), level);
    const enchantment = { id: enchId, level: upgraded ? Math.max(current.level + 1, requested) : requested };
    card.enchantment = enchantment;
    if (!upgraded) delete card._enchCombatState;
    this.applyStaticFlags(card);
    return { ...result, card, enchantment, upgraded };
  }

  applyStaticFlags(card) {
    if (!card) return;
    const def = this.getDefinition(card.enchantment?.id);
    // Only restore flags we actually granted. Other keywords may have changed at the forge.
    const base = card._baseFlags ?? {};
    for (const [flag, grant] of Object.entries(GRANTS)) {
      if (def?.[grant]) {
        if (!Object.hasOwn(base, flag)) base[flag] = card[flag];
        card[flag] = true;
      } else if (Object.hasOwn(base, flag)) {
        if (base[flag] === undefined) delete card[flag];
        else card[flag] = base[flag];
        delete base[flag];
      }
    }
    if (Object.keys(base).length) runtimeField(card, '_baseFlags', base);
    else delete card._baseFlags;
  }

  getEligibleCards(deck, enchId) {
    return (deck ?? []).filter(card => this.canEnchantCard(card, enchId).ok);
  }

  rollEnchantmentChoices(deck, count = 3, rngFn = null) {
    const pools = new Map(RARITIES.map(([rarity]) => [rarity, []]));
    for (const def of ENCHANTMENT_CATALOG) {
      const eligibleCount = this.getEligibleCards(deck, def.id).length;
      if (eligibleCount) pools.get(def.rarity).push({ ...def, eligibleCount });
    }
    const stream = rngFn ? null : this.getRng?.();
    const random = rngFn ?? (stream ? () => stream.next() : Math.random);
    const choices = [];
    // Pick a rarity first so the number of eligible definitions doesn't skew its weight.
    while (choices.length < Math.floor(count)) {
      const active = RARITIES.filter(([rarity]) => pools.get(rarity).length);
      if (!active.length) break;
      let roll = random() * active.reduce((sum, [, weight]) => sum + weight, 0);
      const [rarity] = active.find(([, weight]) => (roll -= weight) < 0) ?? active.at(-1);
      const pool = pools.get(rarity);
      const index = Math.min(pool.length - 1, Math.floor(random() * pool.length));
      choices.push(pool.splice(index, 1)[0]);
    }
    return choices;
  }

  serializeCardEnchantment(card) {
    const record = card?.enchantment;
    const def = this.getDefinition(record?.id);
    return def ? { id: def.id, level: clampLevel(def, record.level) } : null;
  }

  restoreCardEnchantment(card, savedCard) {
    const record = this.serializeCardEnchantment(savedCard);
    if (!card || !record) return;
    card.enchantment = record;
    delete card._enchCombatState;
    this.applyStaticFlags(card);
  }

  preserveEnchantmentOnClone(sourceCard, clonedCard) {
    if (!clonedCard || sourceCard === clonedCard) return;
    if (!this.getDefinition(sourceCard?.enchantment?.id)) return;
    // A spread clone carries effective flags, but drops their non-enumerable originals.
    if (sourceCard._baseFlags) runtimeField(clonedCard, '_baseFlags', { ...sourceCard._baseFlags });
    this.restoreCardEnchantment(clonedCard, sourceCard);
  }

  resetCombatState(combat) {
    for (const card of combatCards(combat)) {
      if (card?.enchantment) newState(card);
    }
  }

  resetTurnState(combat) {
    for (const card of combatCards(combat)) {
      if (card?._enchCombatState) card._enchCombatState.triggersThisTurn = 0;
    }
  }

  registerHooks(hookBus) {
    if (!hookBus) return;
    // HookBus replaces entries by id, including after clearScope('run').
    const register = (hook, handler) => hookBus.register({
      id: 'enchantment.' + hook, hook, source: 'enchantment', scope: 'run',
      priority: HOOK_PRIORITY.enchantment, handler,
    });
    const modifier = key => (value, ctx) => {
      const record = ctx?.card?.enchantment;
      const def = this.getDefinition(record?.id);
      if (!def?.[key]) return value;
      return def[key](value, ctx, clampLevel(def, record.level));
    };
    register('modifyRawDamage', modifier('modifyRawDamage'));
    register('modifyBlock', modifier('modifyBlock'));
    register('modifyCardCost', modifier('modifyCost'));
    register('onCombatStart', ctx => this.resetCombatState(ctx.combat ?? ctx.C));
    register('onTurnStart', ctx => this.resetTurnState(ctx.combat ?? ctx.C));
    register('onAfterCardPlayed', ctx => {
      if (ctx.isEcho) return;
      const { card } = ctx;
      const def = this.getDefinition(card?.enchantment?.id);
      if (!def) return;
      const state = card._enchCombatState ?? newState(card);
      const pending = def.onAfterCardPlayed?.(ctx, clampLevel(def, card.enchantment.level));
      state.triggersThisCombat++;
      state.triggersThisTurn++;
      return pending;
    });
  }
}

export function createEnchantmentSystem(deps = {}) {
  return new EnchantmentSystem(deps);
}
