import { createActionQueue } from '../engine/ActionQueue.js';
import { createHookBus } from './HookBus.js';
import { MultiStreamRng } from '../rng/MultiStreamRng.js';

const installed = new WeakMap();
const streamArgs = {
  buildGraphMap: [2, 'mapRng'], generateShopData: [0, 'shopRng'],
  rollRelicByRarity: [1, 'relicRng'], rollPotionByRarity: [2, 'potionRng'],
  shuffle: [1, 'shuffleRng'],
};

// Legacy G and the input lock are lexical bindings in the classic script.
// The window fallbacks also allow a small, DOM-free host in tests.
function currentRun(host) { return typeof G !== 'undefined' ? G : host.G; }
function busy(host) { return typeof isBusy !== 'undefined' ? isBusy : host.isBusy; }
function setBusy(host, value) {
  if (typeof isBusy !== 'undefined') isBusy = value;
  else if ('isBusy' in host) host.isBusy = value;
}
function legacyToken(host) { return typeof actionToken !== 'undefined' ? actionToken : host.actionToken; }

function after(result, callback) {
  if (typeof result?.then === 'function') {
    return result.then(async value => { await callback(value); return value; });
  }
  callback(result);
  return result;
}

function createRunRandom(host, getRun, manager) {
  const Factory = manager?.MultiStreamRng ?? MultiStreamRng;
  const create = seed => {
    if (manager?.create) return manager.create(seed);
    if (manager?.createMultiStreamRng) return manager.createMultiStreamRng(seed);
    if (typeof manager === 'function') return manager.prototype?.stream ? new manager(seed) : manager(seed);
    return new Factory(seed);
  };
  let owner = getRun();
  let rng = manager?.getRng?.() ?? manager?.get?.() ?? manager?.current ??
    (manager?.stream ? manager : owner ? null : create(160));
  let embarking = null;
  const setRng = next => {
    rng = next;
    owner = getRun();
    if (owner && !owner.isMultiplayer) owner.optRng = rng;
    if (manager?.setRng) manager.setRng(rng);
    else if (manager?.set) manager.set(rng);
    else if (manager && 'current' in manager) manager.current = rng;
    return rng;
  };
  const restore = snap => {
    if (snap.optRngState) {
      try {
        return manager?.restore ? manager.restore(snap.optRngState) : Factory.restore(snap.optRngState);
      } catch { /* Older or incomplete checkpoints fall back to the run seed. */ }
    }
    return create(snap.seed ?? ((snap.hero?.id ?? 'DES') + ':' + (snap.floor ?? 0)));
  };
  const getRng = () => {
    const run = getRun();
    if (embarking) return embarking;
    if (!run || run.isMultiplayer) return rng;
    if (run.optRng) return run.optRng;
    if (run === owner && rng) return setRng(rng);
    return setRng(restore(run.floorSnapshot ?? run));
  };
  const saveKey = typeof SAVE_KEY !== 'undefined' ? SAVE_KEY : host.SAVE_KEY ?? 'crypto_spire_sl_save_v2';

  function install(wrap) {
    wrap('embarkGame', original => function (...args) {
      // Boss shuffle and map generation both occur before the assignment to G.
      const previous = getRun();
      embarking = create(Math.floor(Math.random() * 0x100000000));
      try {
        const result = original.apply(this, args);
        if (getRun() && (getRun() !== previous || result !== undefined)) setRng(embarking);
        return result;
      } finally { embarking = null; }
    });

    for (const [name, [index, stream]] of Object.entries(streamArgs)) {
      wrap(name, original => function (...args) {
        // v1.6 passes Math.random explicitly for ordinary solo shops.
        const useDefault = args[index] == null || (name === 'generateShopData' && args[index] === Math.random);
        if (useDefault && (!getRun()?.isMultiplayer || embarking)) {
          const next = getRng()?.fn(stream);
          if (next) args[index] = next;
        }
        return original.apply(this, args);
      });
    }

    wrap('saveFloorSnapshot', original => function (...args) {
      const run = getRun();
      const previous = run?.floorSnapshot;
      return after(original.apply(this, args), () => {
        const snap = run?.floorSnapshot;
        // The renderer can suppress benchmark saves. Never rewrite an old checkpoint.
        if (!snap || previous === snap || run.tutorial || run.isMultiplayer || run !== getRun()) return;
        snap.optRngState = getRng().serialize();
        if (Array.isArray(snap.deck)) {
          snap.deck = snap.deck.map(({ _enchCombatState, ...card }) => card);
        }
        try { host.localStorage?.setItem(saveKey, JSON.stringify(snap)); }
        catch { /* Keep the in-memory checkpoint when storage is unavailable. */ }
      });
    });

    wrap('loadSavedGame', original => function (...args) {
      const previous = getRun();
      const previousSnapshot = previous?.floorSnapshot;
      return after(original.apply(this, args), () => {
        const run = getRun();
        if (!run || run.isMultiplayer || (run === previous && previousSnapshot === run.floorSnapshot)) return;
        // A combat load can already have requested (and advanced) this RNG.
        if (run !== previous && run.optRng) return;
        let snap = run.floorSnapshot;
        if (!snap) {
          try { snap = JSON.parse(host.localStorage?.getItem(saveKey) ?? 'null'); }
          catch { /* Use the legacy run itself. */ }
        }
        setRng(restore(snap ?? run));
      });
    });
  }
  return { getRng, setRng, install };
}

function installCards(host, wrap, getRun, hookBus, enchantSystem, damagePreview) {
  const mods = {
    calcCardRawDmg: 'modifyRawDamage',
    calcCardBlk: 'modifyBlock',
    getCardPlayCost: 'modifyCardCost',
  };
  for (const [name, hook] of Object.entries(mods)) {
    wrap(name, original => function (card, ...args) {
      const value = original.call(this, card, ...args);
      const run = getRun();
      const combat = name === 'getCardPlayCost' ? args[0] ?? run?.combat : run?.combat;
      const target = name === 'calcCardRawDmg' ? args[0] ?? null : null;
      return hookBus.runValue(hook, value, { run, combat, card, target });
    });
  }

  if (damagePreview?.formatCardDescClean) {
    const deps = {
      getRun,
      calcCardRawDmg: (...a) => host.calcCardRawDmg?.(...a),
      calcDmg: (...a) => host.calcDmg?.(...a),
      calcCardBlk: (...a) => host.calcCardBlk?.(...a),
      getEnchantmentInfo(card) {
        const info = enchantSystem?.getCardEnchantmentView?.(card);
        return info && { ...info, definition: enchantSystem.getDefinition?.(info.id) };
      },
    };
    wrap('formatCardDescDynamic', () => (card, target, liveMode) =>
      damagePreview.formatCardDescClean(card, target, liveMode, deps));
  }

  if (!enchantSystem) return;
  wrap('restoreDeckCard', original => function (saved, ...args) {
    const card = original.call(this, saved, ...args);
    enchantSystem.restoreCardEnchantment(card, saved);
    return card;
  });
  wrap('upgradeCardObj', original => function (card, ...args) {
    if (!card?.enchantment) return original.call(this, card, ...args);
    const record = { ...card.enchantment };
    // Upgrade the intrinsic flags first so replacing a later enchantment cannot
    // undo a keyword granted by the forge.
    if (card._baseFlags) {
      Object.assign(card, card._baseFlags);
      delete card._baseFlags;
    }
    try { return original.call(this, card, ...args); }
    finally {
      card.enchantment = record;
      enchantSystem.applyStaticFlags(card);
    }
  });

  for (const name of ['cloneCard', 'makeUpgradedPreview']) {
    wrap(name, original => function (source, ...args) {
      const input = name === 'cloneCard' && source?.id ? source.id : source;
      const copy = original.call(this, input, ...args);
      if (source?.enchantment && copy) {
        enchantSystem.preserveEnchantmentOnClone(source, copy);
      } else if (copy?.enchantment) enchantSystem.applyStaticFlags(copy);
      return copy;
    });
  }
}

function installCombat(host, wrap, getRun, hookBus, queue, enchantSystem, onRenderSync, activeCardStack) {
  const emit = (hook, ctx) => hookBus.emitSync(hook, ctx);
  const alive = enemy => enemy && !enemy.escaped && enemy.hp > 0;
  const context = (run, combat) => ({ run, combat, actionQueue: queue });

  wrap('startCombatFromSnapshot', original => function (...args) {
    queue.invalidate();
    const token = queue.getToken();
    hookBus.clearScope('turn');
    hookBus.clearScope('combat');
    // v1.6 selects innate cards while building the opening pile.
    for (const card of getRun()?.deck ?? []) {
      if (card.enchantment) enchantSystem?.applyStaticFlags(card);
    }
    const result = original.apply(this, args);
    const run = getRun();
    return after(result, () => {
      const combat = run?.combat;
      if (!combat || run !== getRun() || token !== queue.getToken()) return;
      emit('onCombatStart', context(run, combat));
      emit('onTurnStart', context(run, combat));
    });
  });

  // The original playCard calls winCombat *before* its promise resolves.
  // Settle a killing blow before victory healing and the next floor save.
  const pending = new WeakMap();
  wrap('winCombat', original => function (...args) {
    const combat = getRun()?.combat;
    const stats = queue.getStats();
    if (combat && !stats.running && !stats.queued && !combat.enemies?.some(alive)) {
      pending.get(combat)?.(true);
    }
    return original.apply(this, args);
  });

  wrap('playCard', original => function (...args) {
    const [handIndex, targetIdx, dropX, dropY, echoCtx] = args;
    const run = getRun();
    const combat = run?.combat;
    const card = echoCtx ? echoCtx.card : combat?.hand?.[handIndex];
    if (!combat || !card) return original.apply(this, args);

    const isEcho = Boolean(echoCtx);
    const before = combat.playedThisTurn ?? 0;
    const turn = combat.turnNum;
    const token = queue.getToken();
    const action = legacyToken(host);
    const current = () => getRun() === run && run.combat === combat && !combat._mpCombatEnded &&
      token === queue.getToken() && action === legacyToken(host) && turn === combat.turnNum;
    const enemies = combat.enemies ?? [];
    const target = alive(enemies[targetIdx]) ? enemies[targetIdx] :
      (!card.aoe && card.type === 'attack' ? enemies.find(alive) : null);
    const xSpent = echoCtx?.xSpent ?? (card.cost < 0 ? combat.energy : 0);
    let settled = false;
    function finish(victory = false) {
      // Echoes bypass the hand, cost and playedThisTurn increment in v1.6.
      if (settled || !current() || (!isEcho && !(combat.playedThisTurn > before))) return;
      settled = true;
      const ctx = {
        ...context(run, combat), card, target, targetIdx, dropX, dropY, isEcho, xSpent,
        gainPlayerBlock: host.gainPlayerBlock,
        applyEnemyDebuff: host.applyEnemyDebuff,
        applyEnemyCipher: host.applyEnemyCipher,
        async drawCards(count) {
          if (!(count > 0) || !current()) return;
          if (typeof host.drawCardsAnimated === 'function') {
            await host.drawCardsAnimated(count, action);
          }
        },
        notify(msg, color = '#4ade80') {
          const heroEl = typeof document !== 'undefined' ? document.getElementById('hero-unit') : null;
          if (heroEl) host.popUnitText?.(heroEl, msg, color);
        },
        async echoCard() {
          if (isEcho || !current() || combat.inquisitorForceEndTurn || combat._mpInquisitorLocked ||
              !enemies.some(alive)) return;
          const { _enchCombatState, enchantment, ...copy } = card;
          const echo = { card: copy, fromEnchantment: true, xSpent };
          // The stock echo path expects its outer play to release the input lock
          // and handle victory. Enchantment reactions run after that play returned.
          const previous = busy(host);
          try {
            await host.playCard(-1, targetIdx, dropX, dropY, echo);
          } finally {
            if (current()) setBusy(host, previous);
          }
        },
      };
      if (victory) {
        queue.addToBottom({ type: 'onAfterCardPlayed', execute: () => emit('onAfterCardPlayed', ctx) });
        queue.flushSync();
        return;
      }
      queue.addToBottom({
        type: 'onAfterCardPlayed',
        execute: async () => {
          if (!current()) return;
          const hadTargets = enemies.some(alive);
          const previous = busy(host);
          if (!run.isMultiplayer) setBusy(host, true);
          try { await hookBus.emit('onAfterCardPlayed', ctx); }
          finally { if (current() && !run.isMultiplayer) setBusy(host, previous); }
          if (!current()) return;
          if (hadTargets && !run.isMultiplayer && host.canResolveLocalVictory?.(combat)) {
            host.winCombat?.();
            return;
          }
          if (enemies.length && !enemies.some(alive)) return;
          host.renderCombat?.();
          onRenderSync?.();
        },
      });
      // An echo queued by the active drain must not await its own parent action.
      if (isEcho && queue.getStats().running) return;
      const fastMode = typeof fastModeEnabled !== 'undefined' ? fastModeEnabled : host.fastModeEnabled;
      return queue.drain({ token, fastMode });
    }

    if (!isEcho && !run.isMultiplayer && !busy(host)) pending.set(combat, finish);
    activeCardStack.push(card);
    let popped = false;
    const popCard = () => {
      if (popped) return;
      popped = true;
      const idx = activeCardStack.lastIndexOf(card);
      if (idx >= 0) activeCardStack.splice(idx, 1);
    };
    const cleanup = () => {
      popCard();
      if (pending.get(combat) === finish) pending.delete(combat);
    };
    try {
      const result = after(original.apply(this, args), () => {
        popCard();
        return finish();
      });
      if (result?.then) return result.finally(cleanup);
      cleanup();
      return result;
    } catch (error) {
      cleanup();
      throw error;
    }
  });

  wrap('endPlayerTurn', original => function (...args) {
    const run = getRun();
    const combat = run?.combat;
    const turn = combat?.turnNum;
    const wasBusy = busy(host);
    const result = original.apply(this, args);
    // The real async function takes the lock before its first await. A rejected
    // play or multiplayer ready toggle leaves it untouched.
    if (combat && !wasBusy && (busy(host) !== false || turn !== combat.turnNum)) {
      emit('onTurnEnd', context(run, combat));
      hookBus.clearScope('turn');
      enchantSystem?.resetTurnState(combat);
    }
    return result;
  });

  wrap('beginPlayerTurn', original => function (combat, ...args) {
    const run = getRun();
    return after(original.call(this, combat, ...args), () => {
      if (run && getRun() === run && run.combat === combat) emit('onTurnStart', context(run, combat));
    });
  });

  wrap('gainPlayerBlock', original => function (combat, amount, ...args) {
    const before = combat?.block ?? 0;
    const result = original.call(this, combat, amount, ...args);
    const gained = combat?.block - before;
    if (gained > 0) emit('onBlockGained', { ...context(getRun(), combat), amount: gained });
    return result;
  });
  wrap('exhaustCard', original => function (card, ...args) {
    const run = getRun();
    const combat = run?.combat;
    const result = original.call(this, card, ...args);
    if (card && combat) emit('onCardExhausted', { ...context(run, combat), card });
    return result;
  });
  wrap('hitEnemy', original => function (target, ...args) {
    const run = getRun();
    const combat = run?.combat;
    const before = target?.hp;
    const result = original.call(this, target, ...args);
    if (before > 0 && target.hp < before) {
      const amount = before - Math.max(0, target.hp);
      const ctx = { ...context(run, combat), target, amount, damage: amount };
      emit('onDamageDealt', ctx);
      if (target.hp <= 0) emit('onUnitDeath', ctx);
    }
    return result;
  });
}

export function installCoreRuntimeBridge({
  hookBus = createHookBus(), actionQueue = createActionQueue(), enchantSystem,
  rngManager, damagePreview, onCampfireOpen, onRenderSync,
} = {}) {
  const host = globalThis.window ?? globalThis;
  if (installed.has(host)) return installed.get(host);
  const getRun = () => currentRun(host);
  const wrap = (name, factory) => {
    if (typeof host[name] === 'function') host[name] = factory(host[name]);
  };
  const { getRng, setRng, install } = createRunRandom(host, getRun, rngManager);
  install(wrap);
  if (enchantSystem) {
    enchantSystem.registerHooks(hookBus);
    enchantSystem.getRng = () => getRng()?.stream('enchantRng');
  }
  const activeCardStack = [];
  installCards(host, wrap, getRun, hookBus, enchantSystem, damagePreview);
  installCombat(host, wrap, getRun, hookBus, actionQueue, enchantSystem, onRenderSync, activeCardStack);
  wrap('showScreen', original => function (screen, ...args) {
    return after(original.call(this, screen, ...args), () => {
      if (screen === 'scr-rest') onCampfireOpen?.();
    });
  });

  function getDiagnostics() {
    const stats = actionQueue.getStats();
    const rng = getRng();
    return {
      activeHooks: hookBus.getStats().activeHooks, queuedActions: stats.queued,
      processedActions: stats.processed,
      enchantedDeckCount: getRun()?.deck?.filter(card => card.enchantment).length ?? 0,
      masterSeed: rng?.masterSeed, rngCalls: rng?.getCallCounts() ?? {},
    };
  }
  const getActiveAttackCard = () => activeCardStack.length ? activeCardStack[activeCardStack.length - 1] : null;
  const controller = { getRng, setRng, getDiagnostics, getActiveAttackCard };
  installed.set(host, controller);
  return controller;
}
