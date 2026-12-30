import { PROTECTED_ASSET_MAP } from './contracts.js';
import { getEnchantmentDefinition } from '../core/enchantments/enchantmentCatalog.js';

/** @typedef {import('./contracts.js').ActorView} ActorView */
/** @typedef {import('./contracts.js').BattleView} BattleView */
/** @typedef {import('./contracts.js').CardView} CardView */
/** @typedef {import('./contracts.js').StatusView} StatusView */

// G, MP and currentScreenId are top-level lexical bindings of the classic script.
// Access them lazily. Reading window.G alone would miss the actual game.
export function legacyRun() { return typeof G === 'undefined' ? null : G; }
export function legacyParty() { return typeof MP === 'undefined' ? null : MP; }
export function legacyScreen() {
  return typeof currentScreenId === 'string' ? currentScreenId : document.querySelector('.screen.active')?.id || 'scr-home';
}

const preview = Object.freeze({ id: 'phase0', name: '星火附魔（預覽）', color: '#ffc766', icon: 'intent.buff', level: 1 });
let previewUid = null;
export function setPreviewCard(uid) { previewUid = uid; }

function resolveEnchantmentView(raw, card) {
  if (!raw || typeof raw !== 'object') return undefined;
  const def = getEnchantmentDefinition(raw.id);
  if (!def) {
    return raw.name ? Object.freeze({ ...raw }) : undefined;
  }
  const level = Math.min(def.maxLevel, Math.max(1, Math.trunc(raw.level) || 1));
  const fullDesc = def.describe(level, card);
  const shortDesc = typeof def.cardText === 'function' ? def.cardText(level, card) : fullDesc.split('。')[0];
  const spent = Boolean(def.oncePerCombat && (card?._enchCombatState?.triggersThisCombat ?? 0) > 0);
  return Object.freeze({
    id: def.id,
    name: def.name,
    color: def.color,
    icon: def.icon,
    level,
    rarity: def.rarity,
    shortDesc,
    fullDesc,
    spent,
  });
}

/** @returns {CardView} */
export function cardView(card, el) {
  const orb = el?.querySelector('.card-orb')?.textContent;
  const enchantment = resolveEnchantmentView(card.enchantment, card);
  return Object.freeze({
    uid: card.uid || card.id, id: card.id, name: card.name, hero: card.hero, type: card.type,
    rarity: card.rarity || 'common', art: card.art || card.id,
    cost: orb && Number.isFinite(Number(orb)) ? Number(orb) : card.cost,
    baseCost: card.cost, upgraded: !!card.upgraded,
    playable: orb !== '✕' && !!el?.classList.contains('playable'),
    isXCost: orb === 'X' || card.cost < 0, unplayable: orb === '✕' || card.type === 'curse' || !!card.unplayable,
    bodyHtml: el?.dataset.bodyHtml ?? card.desc ?? '',
    enchantment,
  });
}

function portraitFor(enemy) {
  const tags = [enemy.art, enemy.id, enemy.form];
  const has = (...keys) => keys.some(key => tags.includes(key));
  let file;
  if (has('boss_final_awakened', 'boss_lee_awakened')) file = 'boss_lee_awakened';
  else if (has('boss_final', 'boss_lee', 'en_final_boss')) file = 'boss_lee';
  else if (has('boss_wang_form2', 'wang_tiaowu_form2')) file = 'wang_tiaowu_form2';
  else if (has('boss_wang_form1', 'en_primordial_wang', 'wang_tiaowu')) file = 'wang_tiaowu';
  else if (has('elite_hunter', 'elite_mingen_awake', 'elite_mingen_sleep', 'mingen', 'mingen_awake', 'mingen_sleep')) {
    file = enemy.mingenAwake || has('elite_mingen_awake', 'mingen_awake') ? 'mingen_awake' : 'mingen_sleep';
  } else if (has('neow', 'neow_ntou')) file = 'neow_ntou';
  return file && PROTECTED_ASSET_MAP['assets/' + file + '.png'];
}

/** @returns {readonly StatusView[]} */
function statuses(unit) {
  return Object.freeze(Array.from(unit?.querySelectorAll('.mini-badge[data-icon-key]') ?? [], badge => {
    const id = badge.dataset.iconKey;
    const value = badge.querySelector('.sb-num')?.textContent ?? '';
    const label = badge.getAttribute('aria-label') || id;
    const tone = id === 'cipher' ? 'cipher' : id === 'intangible' ? 'ghost'
      : /mb-(weak|vuln|frail|poison|archive-seal|rift-)/.test(badge.className) ? 'debuff'
      : badge.classList.contains('mb-mech') ? 'mech' : 'buff';
    return Object.freeze({ id, label: value && label.endsWith(' ' + value) ? label.slice(0, -1 - value.length) : label, value, tone });
  }));
}

const heroArt = Object.freeze({ DES: 'des_hero', '3DES': 'tdes_hero', AES: 'aes_hero', RSA: 'rsa_hero' });

function actorsFor(run, combat, layout) {
  const party = run.isMultiplayer ? legacyParty() : null;
  const facing = document.getElementById('battle-stage')?.classList.contains('facing-left') ? -1 : 1;
  /** @type {ActorView[]} */
  const actors = [{
    uid: 'hero', kind: 'hero', heroId: run.hero.id, art: heroArt[run.hero.id] || heroArt.DES, name: run.hero.name,
    hp: run.hp, maxHp: run.maxHp, block: combat.block, facing, visible: true,
    downed: !!party?.localDowned, anchor: layout.heroAnchor ?? undefined,
    statuses: statuses(document.getElementById('hero-badges')),
  }];
  if (combat.pet) actors.push({
    uid: 'pet', kind: 'pet', art: 'black_poodle', name: '黑貴賓', hp: combat.pet.hp,
    maxHp: combat.pet.maxHp, block: combat.pet.block || 0, facing, visible: combat.pet.hp > 0,
    anchor: layout.petAnchor ?? undefined, statuses: Object.freeze([]),
  });
  for (const p of party?.players ?? []) {
    if (p.playerId === party.playerId) continue;
    const state = p.state || {};
    actors.push({
      uid: p.playerId, kind: 'ally', heroId: p.heroId || 'DES', art: heroArt[p.heroId] || heroArt.DES, name: p.name,
      hp: state.hp ?? 0, maxHp: state.maxHp ?? 80, block: state.block ?? 0,
      facing, visible: !!layout.allyAnchors[p.playerId], downed: state.alive === false,
      anchor: layout.allyAnchors[p.playerId],
      statuses: Object.freeze((state.statusSummary || []).map(s => Object.freeze({
        id: s.id, label: s.name || s.id, value: String(s.val ?? ''), tone: 'mech',
      }))),
    });
  }
  for (const e of combat.enemies) {
    // Preserve transformed forms and new art keys. Older relay snapshots can omit art.
    const art = e.art || (typeof getEnemyTmpl === 'function' && getEnemyTmpl(e.id)?.art) || e.form || e.id;
    const portraitSrc = portraitFor(e.art ? e : { ...e, art });
    const intentDmg = e.intent?.cat === 'attack' && typeof getEnemyAttackHits === 'function'
      ? getEnemyAttackHits(e, combat).reduce((total, hit) => total + hit, 0) : undefined;
    actors.push({
      uid: e.uid, kind: 'enemy', art, form: e.form || art, name: e.name,
      hp: e.hp, maxHp: e.maxHp, block: e.block, intentCat: e.intent?.cat, intentDmg,
      facing: e.flank === 'left' ? 1 : -1, visible: e.hp > 0 && !e.escaped && !e._introHidden,
      isProtectedPortrait: !!portraitSrc, portraitSrc, anchor: layout.enemyAnchors[e.uid],
      statuses: statuses(document.getElementById('enemy-' + e.uid)),
    });
  }
  return Object.freeze(actors.map(actor => Object.freeze(actor)));
}

export class RenderBridge {
  revision = 0;
  /** @type {BattleView | null} */ view = null;

  /** @param {{ commit(view: BattleView): void, emit(event: object): void }} renderer
   *  @param {import('./LayoutBridge.js').LayoutBridge} layout */
  constructor(renderer, layout) {
    this.renderer = renderer;
    this.layout = layout;
  }

  syncFromLegacy(screen = legacyScreen(), { stageActive = true } = {}) {
    const run = legacyRun();
    const combat = screen === 'scr-combat' && stageActive ? run?.combat : null;
    const layout = this.layout.current;
    const nodes = new Map();
    if (combat) {
      document.querySelectorAll('#hand-fan > [data-uid]').forEach(el => nodes.set(el.getAttribute('data-uid'), el));
    }
    const theme = typeof getActiveSceneTheme === 'function' ? getActiveSceneTheme() : 'corridor';
    this.view = Object.freeze({
      revision: ++this.revision, screen, inCombat: !!combat, combatSeed: combat?.combatSeed || 0,
      turn: combat?.turnNum || 0, theme, heroId: run?.hero?.id || 'DES',
      energy: combat?.energy || 0, maxEnergy: combat?.maxEnergy || 0,
      actors: combat ? actorsFor(run, combat, layout) : Object.freeze([]),
      hand: Object.freeze(combat ? combat.hand.map(card => cardView(card, nodes.get(card.uid))) : []),
      layout,
    });
    this.renderer.commit(this.view);
  }

  emitEvent(event) { this.renderer.emit(event); }
}
