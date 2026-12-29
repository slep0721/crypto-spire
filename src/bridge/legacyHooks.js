import { PHASE0_CARD_KEYS } from './contracts.js';
import { cardView, legacyParty, legacyRun, legacyScreen, setPreviewCard } from './RenderBridge.js';
import { enhanceCardElement } from '../ui/cards/cardFrames.js';
import { DungeonScene } from '../render/scenes/DungeonScene.js';

/** @typedef {'des_normal'|'tdes_normal'|'aes_normal'|'rsa_normal'|'des_elite'|'des_lee_boss'|'des_wang_boss'} BenchmarkPreset */
const presets = {
  des_normal: { kind: 'enemy', act: 1, ids: ['en_sniff', 'en_mite'] },
  tdes_normal: { kind: 'enemy', act: 1, hero: '3DES', ids: ['en_sniff', 'en_cto'],
    cards: ['tdes_enc', 'tdes_dec', 'tdes_ede', 'tdes_k2', 'tdes_c_bash', 'tdes_c_guard', 'tdes_c_sweep', 'tdes_c_compat'] },
  aes_normal: { kind: 'enemy', act: 1, hero: 'AES', ids: ['en_mite', 'en_hound'],
    cards: ['aes_sub', 'aes_shift', 'aes_mix', 'aes_ark', 'aes_c_byte', 'aes_c_row', 'aes_c_col', 'aes_c_key'] },
  rsa_normal: { kind: 'enemy', act: 1, hero: 'RSA', ids: ['en_mod', 'en_golem'],
    cards: ['rsa_key', 'rsa_guard', 'rsa_order', 'rsa_rush', 'rsa_shard', 'rsa_storm', 'rsa_signature', 'rsa_star'] },
  des_elite: { kind: 'elite', act: 1, ids: ['en_cpa', 'en_nemesis'] },
  des_lee_boss: { kind: 'final_boss', act: 2 },
  des_wang_boss: { kind: 'primordial_boss', act: 3 },
};
const benchmarks = new WeakSet();
let embarking = false;
let hooksInstalled = false;

function embarkBenchmark(heroId) {
  // Preserve player selections. These are lexical variables in the legacy classic script.
  const previous = [previewHeroId, selectedAscension, dreadEnabled, endingEnabled, soloRoute];
  try {
    embarking = true;
    previewHeroId = heroId;
    selectedAscension = 0;
    dreadEnabled = endingEnabled = false;
    soloRoute = 'corridor';
    window.embarkGame();
    const run = legacyRun();
    benchmarks.add(run);
    return run;
  } finally {
    embarking = false;
    [previewHeroId, selectedAscension, dreadEnabled, endingEnabled, soloRoute] = previous;
  }
}

/** @param {BenchmarkPreset} preset */
export async function startPhase0Benchmark(preset = 'des_normal') {
  if (!Object.hasOwn(presets, preset)) throw new RangeError('未知的標竿戰鬥');
  const party = legacyParty();
  const current = legacyRun();
  if (party?.roomCode || party?.connected || current?.isMultiplayer || (current && !benchmarks.has(current))) {
    window.showFsToast?.('請先退出目前的冒險或房間，再開始標竿戰鬥。');
    return false;
  }
  if (current) window.exitToTitle(false);
  const { kind, act, ids, hero = 'DES', cards } = presets[preset];
  const run = embarkBenchmark(hero);
  run.act = act;
  run.floor = run.floorsClimbed = 1;
  const first = Object.values(run.map.nodes).find(node => node.floor === 1);
  first.visited = true;
  run.currentNodeId = first.id;

  // Use authentic card definitions (NEVER inject fake `innate: true` or fake preview enchantments!).
  setPreviewCard(null);
  if (preset === 'des_normal' || cards) {
    const keys = cards ? [...cards, ...new Set(run.hero.starterDeck)]
      : PHASE0_CARD_KEYS.map(key => key === 'curse_deadlock' ? 'cur_dead_payload' : key);
    run.deck = keys.map(key => window.cloneCard(key));
  }
  const room = window.createEncounterRoomData(kind, 1, ids?.[0]);
  if (ids) {
    const second = window.createEncounterRoomData(kind, 1, ids[1]);
    room.enemies.push(second.enemies[0]);
    if (kind === 'elite') room.enemies[0].cpaRole = 'a';
  }
  room.combatSeed = 160;
  window.updateTopBar();
  await window.startCombatFromSnapshot(room);
  return legacyRun() === run && !!run.combat;
}

const barIcons = new Map([
  ['❤️', ['topbar.hp', 'ui.hp']], ['💰', ['topbar.gold', 'ui.gold']],
  ['🪜', ['topbar.floor']], ['⏱️', ['topbar.timer']], ['🗺️', ['topbar.map']],
  ['🃏', ['topbar.deck', 'ui.deck']], ['⚙️', ['topbar.settings', 'ui.settings']],
  ['🔊', ['topbar.sound_on']], ['🔉', ['topbar.sound_on']], ['🔇', ['topbar.sound_off']],
  ['⛶', ['topbar.fullscreen']], ['🗗', ['topbar.fullscreen']],
  ['⚔️', ['intent.attack']], ['🛡️', ['intent.defend']], ['💠', ['relic.fips', 'status.focus']],
  ['✉️', ['relic.postmark', 'status.cipher']], ['🌌', ['relic.prism', 'ui.enchant']],
  ['👁️', ['relic.eye', 'intent.unknown']],
]);

function decorateBar(icons) {
  // Only the leading text belongs to the icon. The numbers, potion slots,
  // click targets, titles and tutorial highlight nodes must retain identity.
  document.querySelectorAll('#sts-topbar :is(.tb-stat, .tb-icon-btn, #tb-hero-ico), #btn-bgm-mute, #btn-return-shop').forEach(el => {
    const text = el.firstChild;
    if (text?.nodeType !== Node.TEXT_NODE) return;
    const token = text.data.trimStart().split(/\s/, 1)[0];
    const id = barIcons.get(token)?.find(key => icons.has?.(key));
    if (!id) return;
    const html = icons.render(id, { size: 20, className: 'cs-opt-bar-icon' });
    if (!html) return;
    text.data = text.data.replace(token, '');
    el.insertAdjacentHTML('afterbegin', html);
  });
}

function relicSvg(icons, rid, size = 28) {
  const id = icons.mapRelicKey?.(rid) || 'ui.relic';
  return icons.has?.(id) && icons.render(id, { size, className: 'cs-opt-relic' });
}

function decorateSelection(icons, id, heroId) {
  const el = document.getElementById(id);
  const rid = GAME_DATA.heroes[heroId]?.relicId;
  if (!rid || !el || el.firstElementChild) return;
  const svg = relicSvg(icons, rid, 38);
  if (svg) el.innerHTML = svg;
}

function replaceIcons(icons) {
  const stage = document.getElementById('battle-stage');
  if (!stage) return;
  const replace = (node, id, className, size) => {
    if (node.querySelector(':scope > .cs-opt-icon')) return;
    const html = icons.render(id, { size, className });
    if (!html) return;
    const old = node.querySelector(':scope > svg');
    if (old) old.outerHTML = html;
    else {
      // Keep counters, intent values, keyboard labels and the original tooltip listeners.
      if (node.firstChild?.nodeType === Node.TEXT_NODE) node.firstChild.remove();
      node.insertAdjacentHTML('afterbegin', html);
    }
  };
  stage.querySelectorAll('.mini-badge[data-icon-key]').forEach(badge => {
    replace(badge, icons.mapStatusKey(badge.dataset.iconKey), 'sb-svg', 20);
  });
  stage.querySelectorAll('.enemy-intent').forEach(node => {
    if (!node.firstChild) return;
    const cat = node.dataset.sig?.split('|')[0];
    const id = 'intent.' + (cat === 'block' ? 'defend' : cat);
    replace(node, icons.has?.(id) ? id : 'intent.unknown', 'intent-svg', 32);
  });
}

function emitPartyAction(bridge, msg) {
  const run = legacyRun();
  const combat = run?.combat;
  const party = legacyParty();
  if (!run?.isMultiplayer || !combat || msg?.event !== 'PLAYER_ACTION' || msg.fromPlayerId === party?.playerId) return;
  const p = msg.payload;
  if (!p?.target || p.combatSeed !== combat.combatSeed || (p.mpAttempt !== undefined && p.mpAttempt !== (combat.mpAttempt || 0))) return;
  if (!['attack', 'skill', 'power'].includes(p.kind) || !party?.players.some(pl => pl.playerId === msg.fromPlayerId)) return;
  const anchor = bridge.layout.current.enemyAnchors[p.target];
  if (!anchor || !combat.enemies.some(e => e.uid === p.target && e.hp > 0 && !e.escaped)) return;
  const attack = p.kind === 'attack';
  const color = attack ? '#cfa36c' : '#9fb6ce';
  if (attack) bridge.emitEvent({ type: 'attack_swing', attackerUid: msg.fromPlayerId, targetUid: p.target, style: 'slash', color });
  bridge.emitEvent({ type: 'spell_light', x: anchor.cx, y: anchor.cy, color, intensity: .28, durationMs: 135 });
}

function emitSupport(bridge, combat, before, payload) {
  const run = legacyRun();
  if (!before || run?.combat !== combat || combat._mpCombatEnded) return;
  const anchor = bridge.layout.current.heroAnchor;
  const light = color => bridge.emitEvent({ type: 'spell_light', x: anchor?.cx, y: anchor?.cy, color, intensity: .4, durationMs: 190 });
  // Direct support adds block without gainPlayerBlock. Potions already use
  // that hook. Compare applied deltas so a deferred grant doesn't flash early.
  const block = combat.block - before.block;
  if (block > 0 && (payload.kind === 'block' || payload.block > 0)) {
    bridge.emitEvent({ type: 'shield_gain', targetUid: 'hero', amount: block });
    light('#82b9de');
  }
  if (run.hp > before.hp) light('#87c89b');
  if (combat.energy > before.energy && (payload.kind === 'energy' || payload.energy > 0 || payload.kind === 'potion')) light('#e4bc70');
}

function emitHit(bridge, enemy, hp, block, style, execution) {
  const damage = Math.max(0, hp - enemy.hp);
  const blocked = Math.max(0, block - enemy.block);
  if (!(damage || blocked)) return;
  const targetUid = enemy.uid;
  const anchor = bridge.layout.current.enemyAnchors[targetUid];
  const heavy = damage >= 15 || execution;
  const element = ['cipher', 'poison', 'fire', 'lightning', 'void'].includes(style) ? style : 'steel';
  const color = element === 'poison' ? '#82d933' : element === 'cipher' ? '#c58bff'
    : damage ? '#ffd47a' : '#71caff';
  const swing = element === 'cipher' || element === 'lightning' ? element : heavy ? 'heavy' : 'slash';
  bridge.emitEvent({ type: 'attack_swing', attackerUid: 'hero', targetUid, style: swing, color });
  bridge.emitEvent({
    type: 'hit_impact', targetUid, damage, blocked, blockBroken: blocked > 0 && enemy.block === 0,
    vfxStyle: style, element, isCrit: heavy,
  });
  if (damage && anchor) bridge.emitEvent({
    type: 'decal_spawn', kind: element === 'cipher' ? 'rune' : 'slash', x: anchor.cx, y: anchor.bottomY, color,
  });
  bridge.emitEvent({ type: 'screen_shake', intensity: heavy ? 6 : damage ? 2 : 1, durationMs: heavy ? 180 : 90 });
  bridge.emitEvent({
    type: 'spell_light', x: anchor?.cx, y: anchor?.cy, color, intensity: heavy ? 1 : .55, durationMs: 160,
  });
  if (hp > 0 && enemy.hp <= 0) bridge.emitEvent({
    type: 'unit_death', uid: targetUid, isBoss: !!enemy.tier?.includes('boss'), isExecution: !!execution,
  });
}

/**
 * Only decoration failures are caught. The original call, receiver, thrown errors,
 * return value and Promise identity always pass through unchanged.
 * @param {object} options
 * @param {import('./RenderBridge.js').RenderBridge} options.bridge
 * @param {import('./LayoutBridge.js').LayoutBridge} options.layout
 * @param {ReturnType<typeof import('../ui/icons/iconRegistry.js').createIconProvider>} options.icons
 * @param {ReturnType<typeof import('../ui/cards/painterlyArt.js').createPainterlyCardArtProvider>} options.artProvider
 * @param {ReturnType<typeof import('../ui/cards/cardPhysics.js').createCardPhysicsController>} options.cardPhysics
 * @param {ReturnType<typeof import('../ui/cards/targetingArrow.js').createTargetingArrow>} options.targetingArrow
 * @param {() => void} options.syncStage
 */
export function installLegacyHooks({ bridge, layout, icons, artProvider, cardPhysics, targetingArrow, syncStage }) {
  if (hooksInstalled) return;
  hooksInstalled = true;
  const warnings = new Set();
  const safe = (name, action) => {
    try { return action(); }
    catch (error) {
      if (!warnings.has(name)) console.warn('[Phase 0]', name, error);
      warnings.add(name);
    }
  };
  const hook = (name, before, after) => {
    const original = window[name];
    if (typeof original !== 'function') return;
    window[name] = function (...args) {
      const prev = before && safe(name, () => before(...args));
      const result = original.apply(this, args);
      safe(name, () => after(result, prev, ...args));
      return result;
    };
  };

  // renderRelicIcon supplies markup to both the bar and the compendium.
  // Preserve bespoke SVG and protected photo markup, replacing only glyphs.
  const originalRelic = window.renderRelicIcon;
  if (typeof originalRelic === 'function') {
    window.renderRelicIcon = function (relic, ...rest) {
      const original = originalRelic.call(this, relic, ...rest);
      if (original !== relic?.icon || original?.includes('<')) return original;
      return safe('renderRelicIcon', () => relicSvg(icons, relic.id)) || original;
    };
  }
  for (const name of ['updateTopBar', 'updateBgmUI', 'updateFullscreenUI']) {
    hook(name, null, () => decorateBar(icons));
  }
  safe('initialBar', () => decorateBar(icons));
  hook('selectHeroPreview', null, (_, prev, id) => decorateSelection(icons, 'sel-relic-ico', id));
  hook('mpRenderSelection', null, (_, prev, me) =>
    decorateSelection(icons, 'mp-sel-relic-ico', legacyParty()?.localHeroId || me?.heroId || 'DES'));

  // Guide compares textContent on every render. Normalize the display copy once
  // so the live region stays quiet and openTutorial keeps its single draw/tour.
  safe('tutorialText', () => {
    if (typeof COMBAT_TUTORIAL_TOUR === 'undefined') return;
    for (const lesson of COMBAT_TUTORIAL_TOUR) {
      if (lesson.text.includes('❤️')) lesson.text = lesson.text.replace('❤️', '紅心圖示');
    }
  });
  // Keep the classic v1.6.0 map style, icons, roads, and multiplayer vote pins intact.
  // mpShowAction only sends. Animate received actions once, on the relay path.
  hook('mpHandleCombatEvent', null, (_, prev, msg) => emitPartyAction(bridge, msg));
  hook('mpApplyAllySupport', combat => ({ hp: legacyRun()?.hp, block: combat.block, energy: combat.energy }),
    (result, before, combat, msg) => {
      const applied = () => safe('allySupportFx', () => emitSupport(bridge, combat, before, msg.payload));
      if (result?.then) result.then(applied, () => {});
      else applied();
    });

  // The retained scene is private to the renderer. Its two torch halos are
  // recomputed every frame on both backends, independently of #lee-fx-canvas.
  const updateScene = DungeonScene.prototype.update;
  if (typeof updateScene === 'function') {
    DungeonScene.prototype.update = function (...args) {
      const result = updateScene.apply(this, args);
      if (this.theme === 'final-lee' && this.torches) {
        for (const { flame, halo } of this.torches) {
          if (flame) flame.alpha = Math.min(flame.alpha, .18);
          if (halo) halo.alpha = Math.min(halo.alpha, .085);
        }
      }
      return result;
    };
  }

  // Benchmark-only saves must never overwrite or erase a real single-player checkpoint.
  for (const name of ['saveFloorSnapshot', 'clearSaveData', 'openNeowIntro']) {
    const original = window[name];
    if (typeof original !== 'function') continue;
    window[name] = function (...args) {
      if (embarking || (name !== 'openNeowIntro' && benchmarks.has(legacyRun()))) return;
      return original.apply(this, args);
    };
  }
  // v1.6 already builds mpCopyInviteLink from origin + pathname, discarding
  // quality and other query parameters. Leave it and the MP transport untouched.
  hook('syncDungeonBackdrops', null, () => syncStage());
  hook('showScreen', null, () => {
    if (bridge.view?.screen !== legacyScreen()) syncStage();
  });
  hook('renderCombat', null, () => {
    if (!legacyRun()?.combat || legacyScreen() !== 'scr-combat') return;
    syncStage();
    const fan = document.getElementById('hand-fan');
    if (fan) safe('syncHand', () => cardPhysics.syncHand(fan));
    safe('icons', () => replaceIcons(icons));
  });
  hook('buildCardElement', null, (el, _, card) => {
    if (el && card) enhanceCardElement(el, cardView(card, el), artProvider, icons);
  });
  hook('hitEnemy', e => e?.hp > 0 && !e.escaped && { hp: e.hp, block: e.block },
    (_, prev, enemy, dmg, ignoreBlock, attack, weak, style = 'slash', claim, execution = false) => {
      if (prev) emitHit(bridge, enemy, prev.hp, prev.block, style, execution);
    });
  hook('gainPlayerBlock', combat => combat.block, (_, before, combat) => {
    const amount = combat.block - before;
    if (!(amount > 0)) return;
    bridge.emitEvent({ type: 'shield_gain', targetUid: 'hero', amount });
    const anchor = layout.current.heroAnchor;
    bridge.emitEvent({ type: 'spell_light', x: anchor?.cx, y: anchor?.cy, color: '#74ceff', intensity: .6, durationMs: 220 });
  });
  hook('exhaustCard', () => legacyRun()?.combat?.exhaustPile.length, (_, count, card, vfx, x, y) => {
    if (!card || !(legacyRun()?.combat?.exhaustPile.length > count)) return;
    const stage = layout.current.stageRect;
    bridge.emitEvent({ type: 'card_exhaust', cardId: card.id,
      x: x ? x - stage.x : stage.width / 2, y: y ? y - stage.y : stage.height * .62 });
  });
  hook('playCard', (idx, target, x, y, echo) => {
    const combat = legacyRun()?.combat;
    const card = echo?.card || combat?.hand[idx];
    if (!combat || !card) return;
    const source = document.getElementById('hand-fan')?.children[idx]?.getBoundingClientRect();
    return { card, combat, count: combat.playedThisTurn, source, targetUid: combat.enemies[target]?.uid };
  }, (_, prev, idx, target, x, y, echo) => {
    // playCard spends the card synchronously before its first await. Rejections do not increment the counter.
    if (!prev || (!echo && prev.combat.playedThisTurn === prev.count)) return;
    const { card, source, targetUid } = prev;
    const { stageRect: stage, enemyAnchors, heroAnchor } = layout.current;
    const dest = enemyAnchors[targetUid] ?? heroAnchor;
    const toX = Number.isFinite(x) ? x - stage.x : dest?.cx ?? stage.width / 2;
    const toY = Number.isFinite(y) ? y - stage.y : dest?.cy ?? stage.height / 2;
    bridge.emitEvent({
      type: 'card_play', cardId: card.id, cardType: card.type, hero: card.hero, targetUid,
      fromX: source ? source.left + source.width / 2 - stage.x : stage.width / 2,
      fromY: source ? source.top + source.height / 2 - stage.y : stage.height, toX, toY,
    });
    bridge.emitEvent({ type: 'spell_light', x: toX, y: toY, color: '#ffce78', intensity: .55, durationMs: 200 });
  });

  // flushCardDragFrame is the shared, throttled path for beginCardDrag and updateCardDrag.
  // finishCardDrag calls cancelCardDrag for all releases including invalid drops.
  let aim;
  const originalArrow = window.drawTargetingArrow;
  if (typeof originalArrow === 'function') {
    window.drawTargetingArrow = function (...args) {
      if (typeof activeDrag !== 'undefined' && activeDrag?.needsTarget) {
        const shown = safe('targetingArrow', () => { targetingArrow.show(...args); return true; });
        if (shown) return;
      }
      return originalArrow.apply(this, args);
    };
  }
  hook('flushCardDragFrame', null, () => {
    if (!activeDrag) return;
    const { ghost, curX, curY, hoveredEnemyIdx, needsTarget } = activeDrag;
    if (needsTarget) {
      const targetUid = legacyRun()?.combat?.enemies[hoveredEnemyIdx]?.uid ?? null;
      if (targetUid !== aim) {
        aim = targetUid;
        bridge.emitEvent({ type: 'actor_aim', attackerUid: 'hero', targetUid });
      }
    }
    cardPhysics.setDragging(ghost, curX, curY);
  });
  hook('cancelCardDrag', () => !!activeDrag, (_, wasDragging) => {
    if (!wasDragging || activeDrag) return;
    safe('hideArrow', () => targetingArrow.hide());
    safe('clearDragging', () => cardPhysics.setDragging(null));
    if (aim != null) bridge.emitEvent({ type: 'actor_aim', attackerUid: 'hero', targetUid: null });
    aim = undefined;
  });
}
