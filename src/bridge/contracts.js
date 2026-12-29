/**
 * Shared Phase 0 contracts for Crypto Spire Optimized Edition (密碼學尖塔全面優化版).
 * Pure zero-dependency ES2022 module with JSDoc types.
 *
 * @typedef {'high' | 'eco' | 'compat'} QualityMode
 * @typedef {'corridor' | 'archive' | 'human-city' | 'void' | 'final-lee'} SceneThemeId
 * @typedef {'attack' | 'skill' | 'power' | 'status' | 'curse'} CardType
 * @typedef {'starter' | 'common' | 'uncommon' | 'rare' | 'event' | 'curse' | 'token' | 'status'} CardRarity
 *
 * @typedef {Object} RectCSS
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {number} cx
 * @property {number} cy
 * @property {number} bottomY
 *
 * @typedef {Object} StatusView
 * @property {string} id
 * @property {string} label
 * @property {string} value
 * @property {'buff' | 'debuff' | 'mech' | 'cipher' | 'ghost'} tone
 *
 * @typedef {Object} ActorView
 * @property {string} uid
 * @property {'hero' | 'enemy' | 'ally' | 'pet'} kind
 * @property {string} [heroId]
 * @property {string} art
 * @property {string} [form]
 * @property {string} name
 * @property {number} hp
 * @property {number} maxHp
 * @property {number} block
 * @property {string} [intentCat]
 * @property {number} [intentDmg]
 * @property {1 | -1} facing
 * @property {boolean} visible
 * @property {boolean} [downed]
 * @property {boolean} [isProtectedPortrait]
 * @property {string} [portraitSrc]
 * @property {readonly StatusView[]} statuses
 * @property {RectCSS} [anchor]
 *
 * @typedef {Object} EnchantmentView
 * @property {string} id
 * @property {string} name
 * @property {string} color
 * @property {string} icon
 * @property {number} [level]
 *
 * @typedef {Object} CardView
 * @property {string} uid
 * @property {string} id
 * @property {string} name
 * @property {string} hero
 * @property {CardType} type
 * @property {CardRarity} rarity
 * @property {string} art
 * @property {number} cost
 * @property {number} baseCost
 * @property {boolean} upgraded
 * @property {boolean} playable
 * @property {boolean} [isXCost]
 * @property {boolean} [unplayable]
 * @property {string} bodyHtml
 * @property {EnchantmentView} [enchantment]
 *
 * @typedef {Object} LayoutState
 * @property {number} width
 * @property {number} height
 * @property {number} dpr
 * @property {number} safeTop
 * @property {number} safeBottom
 * @property {boolean} isLandscape
 * @property {boolean} isMobile
 * @property {RectCSS} stageRect
 * @property {RectCSS | null} heroAnchor
 * @property {RectCSS | null} petAnchor
 * @property {Record<string, RectCSS>} enemyAnchors
 * @property {Record<string, RectCSS>} allyAnchors
 *
 * @typedef {Object} BattleView
 * @property {number} revision
 * @property {string} screen
 * @property {boolean} inCombat
 * @property {number} combatSeed
 * @property {number} turn
 * @property {SceneThemeId} theme
 * @property {string} heroId
 * @property {number} energy
 * @property {number} maxEnergy
 * @property {readonly ActorView[]} actors
 * @property {readonly CardView[]} hand
 * @property {LayoutState} layout
 *
 * @typedef {Object} RendererDiagnostics
 * @property {'webgl2' | 'canvas2d' | 'unmounted'} backend
 * @property {QualityMode} quality
 * @property {number} fps
 * @property {number} [pixelRatio] Effective pixel ratio of the character art.
 * @property {number} [scenePixelRatio] Adaptive pixel ratio of the dungeon backdrop.
 * @property {number} activeParticles
 * @property {number} activeRigs
 * @property {number} activeDecals
 * @property {number} contextLostCount
 * @property {SceneThemeId} theme
 */

/**
 * Protected real-person / photo assets that MUST NEVER be AI-generated or redrawn.
 * Integrated directly into v1.6.0 using the canonical paths inside `assets/`.
 */
export const PROTECTED_ASSET_MAP = Object.freeze({
  'assets/boss_lee.png': 'assets/boss_lee.png',
  'assets/boss_lee_awakened.png': 'assets/boss_lee_awakened.png',
  'assets/mingen_awake.png': 'assets/mingen_awake.png',
  'assets/mingen_sleep.png': 'assets/mingen_sleep.png',
  'assets/wang_tiaowu.png': 'assets/wang_tiaowu.png',
  'assets/wang_tiaowu_form2.png': 'assets/wang_tiaowu_form2.png',
  'assets/neow_ntou.png': 'assets/neow_ntou.png',
  'assets/des_u_overload.gif': 'assets/des_u_overload.gif',
  'assets/evc_inherit_spirit.jpg': 'assets/evc_inherit_spirit.jpg',
});

/**
 * Phase 0 benchmark card art keys (12 S-tier representative cards:
 * 4 DES starters + 4 DES common/uncommon + 2 DES rares + 1 status + 1 curse).
 */
export const PHASE0_CARD_KEYS = Object.freeze([
  'des_strike',
  'des_defend',
  'des_ebox',
  'des_swap',
  'des_c_jab',
  'des_c_sweep',
  'des_u_feistel',
  'des_u_whirl',
  'des_r_execute',
  'des_r_mirror',
  'st_corrupt',
  'curse_deadlock',
]);

/**
 * Deterministic visual-only PRNG (Mulberry32) so shaders/particles/brush strokes
 * NEVER touch or pollute gameplay RNG streams.
 * @param {number} seed
 * @returns {() => number}
 */
export function createVisualRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
