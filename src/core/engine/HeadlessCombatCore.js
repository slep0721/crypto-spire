import { createActionQueue } from './ActionQueue.js';
import { createHookBus } from '../hooks/HookBus.js';
import { MultiStreamRng } from '../rng/MultiStreamRng.js';
import { createEnchantmentSystem } from '../enchantments/EnchantmentSystem.js';

const HAND_LIMIT = 10;
const BASE_DRAW = 5;
const alive = enemy => enemy && !enemy.dead && !enemy.escaped && enemy.hp > 0;

function attackDamage(raw, attacker, defender) {
  const weak = attacker.weak > 0 ? 0.75 : 1;
  const vuln = defender.vuln > 0 ? 1.5 : 1;
  const damage = Math.max(0, Math.floor(raw * weak * vuln));
  return defender.intangible > 0 ? Math.min(1, damage) : damage;
}

function absorb(defender, damage) {
  const blocked = Math.min(defender.block, damage);
  defender.block -= blocked;
  return damage - blocked;
}

function decay(unit, ...statuses) {
  for (const key of statuses) if (unit[key] > 0) unit[key]--;
}

function applyDebuff(target, kind, amount) {
  if (!alive(target) || !(amount > 0)) return;
  if (target.artifact > 0) target.artifact--;
  else target[kind] = (target[kind] ?? 0) + amount;
}

function applyCipher(target, amount) {
  if (alive(target) && amount > 0) target.cipher = (target.cipher ?? 0) + amount;
}

/** A synchronous combat sandbox. Inputs are templates and snapshots never share live cards. */
export function createHeadlessCombat({
  seed = 160, heroId = 'DES', hp = 80, maxHp = 80, energy = 3,
  deck = [], enemies = [], enchantSystem = createEnchantmentSystem(),
} = {}) {
  const hookBus = createHookBus();
  const actionQueue = createActionQueue({ headless: true });
  enchantSystem.registerHooks(hookBus);
  let rng = new MultiStreamRng(seed);
  let run, combat;

  const context = () => ({ run, combat, actionQueue, rng: rng.stream('aiRng') });
  const emit = (hook, data = {}) => hookBus.emitSync(hook, { ...context(), ...data });
  const finished = () => run.hp <= 0 || (combat.enemies.length > 0 && !combat.enemies.some(alive));
  const enqueue = (type, execute) => actionQueue.addToBottom({ type, execute });

  function draw(count, limit = HAND_LIMIT) {
    const n = hookBus.runValue('modifyDrawCount', count, context());
    for (let i = 0; i < n && combat.hand.length < limit; i++) {
      if (!combat.drawPile.length) {
        if (!combat.discardPile.length) break;
        combat.drawPile = rng.stream('shuffleRng').shuffle(combat.discardPile);
        combat.discardPile.length = 0;
      }
      combat.hand.push(combat.drawPile.pop());
    }
  }

  function startCombat() {
    if (combat) {
      actionQueue.invalidate();
      hookBus.clearScope('turn');
      hookBus.clearScope('combat');
      rng = new MultiStreamRng(seed);
    }
    const cards = deck.map(source => {
      const card = structuredClone(source);
      delete card._enchCombatState;
      enchantSystem.preserveEnchantmentOnClone(source, card);
      return card;
    });
    const shuffled = rng.stream('shuffleRng').shuffle(cards);
    const innate = shuffled.filter(card => card.innate);
    combat = {
      turnNum: 1, block: 0, energy, maxEnergy: energy, playedThisTurn: 0,
      weak: 0, vuln: 0, frail: 0, intangible: 0, bonusStr: 0, dexterity: 0,
      hand: [], drawPile: shuffled.filter(card => !card.innate).concat(innate),
      discardPile: [], exhaustPile: [], combatRng: rng.fn('aiRng'),
      enemies: structuredClone(enemies).map(enemy => ({
        block: 0, weak: 0, vuln: enemy.vulnerable ?? 0, intangible: 0, poison: 0,
        hp: enemy.maxHp, maxHp: enemy.hp, ...enemy,
      })),
    };
    run = { hero: { id: heroId, energy }, hp, maxHp, combat, optRng: rng };
    enqueue('startCombat', () => emit('onCombatStart'));
    enqueue('startTurn', () => {
      draw(Math.max(BASE_DRAW, innate.length), Math.max(HAND_LIMIT, innate.length));
      emit('onTurnStart');
    });
    actionQueue.flushSync();
    return getState();
  }

  function gainBlock(amount) {
    if (!(amount > 0)) return;
    combat.block += amount;
    emit('onBlockGained', { amount });
  }

  function exhaust(card) {
    combat.exhaustPile.push(card);
    emit('onCardExhausted', { card });
  }

  function hurtEnemy(target, damage, card) {
    const amount = Math.min(target.hp, damage);
    if (!(amount > 0)) return;
    target.hp -= amount;
    emit('onDamageDealt', { target, card, amount, damage: amount });
    if (!alive(target)) emit('onUnitDeath', { target, card });
  }

  function attack(card, target) {
    const ctx = { ...context(), card, target };
    let base = card.damage ?? 0;
    if (card.special === 'dmg_eq_blk') base = combat.block;
    if (card.special === 'tdes_ede_slam') base = Math.floor(combat.block * 0.75);
    const raw = hookBus.runValue('modifyRawDamage', base, ctx);
    const damage = attackDamage(raw + combat.bonusStr, combat, target);
    const modified = hookBus.runValue('modifyFinalDamage', damage, ctx);
    const final = Math.max(0, Math.floor(modified));
    hurtEnemy(target, absorb(target, target.intangible > 0 ? Math.min(1, final) : final), card);
  }

  function resolveCard(card, targetIdx, xSpent, isEcho) {
    const target = combat.enemies[targetIdx];
    const targets = card.aoe ? combat.enemies.filter(alive) : alive(target) ? [target] : [];
    const ctx = {
      ...context(), card, target, targetIdx, isEcho, xSpent,
      actions: {
        gainBlock, applyDebuff, applyCipher,
        drawCards: count => { if (!finished() && count > 0) draw(count); },
        heal: amount => { run.hp = Math.min(run.maxHp, run.hp + amount); },
        gainEnergy: amount => { combat.energy += amount; },
        echoCard() {
          if (isEcho || finished()) return;
          // Replays cost no energy and never enter a pile. The original card
          // retains its per-combat trigger count through every reshuffle.
          const { _enchCombatState, enchantment, ...copy } = card;
          actionQueue.addToTop({ type: 'echoCard', execute: () => {
            const idx = alive(target) ? targetIdx : combat.enemies.findIndex(alive);
            resolveCard(copy, idx, xSpent, true);
          } });
        },
      },
    };
    emit('onCardPlayed', ctx);
    const debuff = () => {
      for (const enemy of targets) {
        for (const kind of ['vuln', 'weak', 'poison']) applyDebuff(enemy, kind, card[kind]);
        applyCipher(enemy, card.cipher);
      }
    };
    const debuffFirst = card.special === 'tdes_ede_slam';
    if (debuffFirst) debuff();
    const hits = card.special === 'des_whirl_x' ? xSpent + Number(Boolean(card.upgraded)) : card.hits ?? 1;
    if (card.type === 'attack' || card.damage > 0) {
      for (let hit = 0; hit < hits; hit++) {
        for (const enemy of targets) if (alive(enemy)) attack(card, enemy);
      }
    }
    if (!debuffFirst) debuff();
    const base = card.block > 0 ? card.block + combat.dexterity : 0;
    const block = Math.max(0, Math.floor(base * (combat.frail > 0 ? 0.75 : 1)));
    gainBlock(hookBus.runValue('modifyBlock', block, ctx));
    combat.energy += card.energyGain ?? 0;
    if (!isEcho) {
      if (card.exhaust || card.type === 'status') exhaust(card);
      else if (card.type !== 'power') combat.discardPile.push(card);
    }
    if (card.draw > 0 && !finished()) draw(card.draw);
    actionQueue.addToTop({ type: 'onAfterCardPlayed', execute: () => emit('onAfterCardPlayed', ctx) });
  }

  function playCard(handIndex, targetIndex = 0) {
    if (!combat || finished() || actionQueue.getStats().running) return false;
    const card = combat.hand[handIndex];
    if (!card || card.type === 'curse' || card.unplayable || card.special === 'unplayable' ||
        card.playable === false) return false;
    const attacking = card.type === 'attack' || card.damage > 0;
    const needsTarget = attacking || card.vuln > 0 || card.weak > 0 || card.poison > 0 || card.cipher > 0;
    let idx = alive(combat.enemies[targetIndex]) ? targetIndex : -1;
    if (idx < 0 && needsTarget) idx = combat.enemies.findIndex(alive);
    if (idx < 0 && attacking) return false;
    const ctx = { ...context(), card, target: combat.enemies[idx] };
    const modified = hookBus.runValue('modifyCardCost', card.cost ?? 0, ctx);
    const isX = card.cost < 0 || card.cost === 'X' || card.xCost;
    const cost = isX ? combat.energy : Math.max(0, modified);
    if (!Number.isFinite(cost) || cost > combat.energy) return false;
    enqueue('playCard', () => {
      combat.hand.splice(handIndex, 1);
      combat.energy -= cost;
      combat.playedThisTurn++;
      resolveCard(card, idx, isX ? cost : 0, false);
    });
    actionQueue.flushSync();
    return true;
  }

  function executeIntent(enemy) {
    if (!alive(enemy) || run.hp <= 0) return;
    enemy.block = 0;
    if (enemy.poison > 0) hurtEnemy(enemy, enemy.poison--);
    if (!alive(enemy)) return;
    const intents = enemy.intents ?? enemy.intent;
    const intent = Array.isArray(intents) ? intents[(combat.turnNum - 1) % intents.length] : intents;
    const type = intent?.cat ?? intent?.type;
    const raw = typeof intent === 'number' ? intent :
      intent?.baseDamage ?? intent?.damage ?? intent?.attack ??
      (type === 'attack' ? intent.amount ?? enemy.atk : !intent ? enemy.atk : 0);
    if (raw > 0) {
      const damage = attackDamage(raw + (enemy.str ?? 0), enemy, combat);
      for (let i = 0; i < (intent?.hits ?? 1) && run.hp > 0; i++) {
        run.hp = Math.max(0, run.hp - absorb(combat, damage));
      }
    }
    enemy.block += intent?.blk ?? intent?.block ?? (type === 'defend' ? intent.amount ?? 0 : 0);
    if (intent?.buffStr) enemy.str = (enemy.str ?? 0) + intent.buffStr;
    for (const key of ['weak', 'vuln', 'frail', 'poison']) {
      if (intent?.[key] > 0) combat[key] = (combat[key] ?? 0) + intent[key];
    }
    decay(enemy, 'vuln', 'weak', 'intangible');
    if (!run.hp) emit('onUnitDeath', { target: run });
  }

  function endTurn() {
    if (!combat || finished() || actionQueue.getStats().running) return false;
    const previousVuln = combat.vuln;
    enqueue('endTurn', () => {
      emit('onTurnEnd');
      hookBus.clearScope('turn');
      const hand = combat.hand;
      combat.hand = [];
      for (const card of hand) {
        if (card.ethereal) exhaust(card);
        else if (card.retain) combat.hand.push(card);
        else combat.discardPile.push(card);
      }
      decay(combat, 'weak', 'frail');
    });
    for (const enemy of combat.enemies) {
      if (alive(enemy)) enqueue('enemyIntent', () => executeIntent(enemy));
    }
    enqueue('startTurn', () => {
      if (finished()) return;
      if (previousVuln > 0) decay(combat, 'vuln');
      decay(combat, 'intangible');
      combat.turnNum++;
      combat.playedThisTurn = 0;
      combat.energy = combat.maxEnergy;
      combat.block = 0;
      if (combat.poison > 0) {
        run.hp = Math.max(0, run.hp - combat.poison--);
        if (!run.hp) return emit('onUnitDeath', { target: run });
      }
      draw(BASE_DRAW);
      emit('onTurnStart');
    });
    actionQueue.flushSync();
    return true;
  }

  function getState() {
    return structuredClone({
      turn: combat?.turnNum ?? 0, hp: run?.hp ?? hp, maxHp,
      block: combat?.block ?? 0, energy: combat?.energy ?? energy,
      hand: combat?.hand ?? [], drawPile: combat?.drawPile ?? [],
      discardPile: combat?.discardPile ?? [], exhaustPile: combat?.exhaustPile ?? [],
      enemies: combat?.enemies ?? enemies, rngCalls: rng.getCallCounts(),
      actionStats: actionQueue.getStats(),
    });
  }

  return { startCombat, playCard, endTurn, getState, hookBus, actionQueue };
}
