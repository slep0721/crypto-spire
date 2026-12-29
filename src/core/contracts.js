/**
 * Shared Phase 2 (StS2 Enchantment System) & Phase 3 (Core Logic Modernization)
 * contracts for Crypto Spire Optimized Edition (密碼學尖塔全面優化版).
 *
 * Pure zero-dependency ES2022 module with JSDoc types.
 *
 * CRITICAL INVARIANTS:
 * 1. Enchantments MUST be stored as an independent `card.enchantment` field
 *    (`{ id: string, level: number }`) and NEVER mutate `card.id` so
 *    `mp-server/src/protocol.js` deck/hand ID validation remains 100% compatible.
 * 2. AoE damage previews MUST NEVER display `min～max` ranges caused by individual
 *    enemy debuffs (e.g. Vulnerable/Intangible); AoE cards compute player-side
 *    outgoing damage (`target = null`) matching Slay the Spire 1 & 2.
 * 3. Multi-stream RNG channels are strictly isolated so combat shuffles never
 *    mutate map/shop/relic/enchantment outcomes.
 * 4. All gameplay modules degrade gracefully if legacy globals are absent
 *    (supporting pure Node.js headless execution and testing).
 */

/**
 * @typedef {'common' | 'uncommon' | 'rare'} EnchantmentRarity
 *
 * @typedef {Object} EnchantmentRecord
 * @property {string} id
 * @property {number} level
 *
 * @typedef {Object} EnchantmentCombatState
 * @property {number} triggersThisCombat
 * @property {number} triggersThisTurn
 *
 * @typedef {Object} EnchantmentDefinition
 * @property {string} id
 * @property {string} name
 * @property {EnchantmentRarity} rarity
 * @property {string} color
 * @property {string} icon
 * @property {string} shortTag
 * @property {number} maxLevel
 * @property {(level?: number) => string} describe
 * @property {(card: any) => boolean} eligible
 * @property {boolean} [grantRetain]
 * @property {boolean} [grantInnate]
 * @property {boolean} [grantEthereal]
 * @property {(raw: number, ctx: any, level: number) => number} [modifyRawDamage]
 * @property {(block: number, ctx: any, level: number) => number} [modifyBlock]
 * @property {(cost: number, ctx: any, level: number) => number} [modifyCost]
 * @property {(ctx: any, level: number) => void | Promise<void>} [onAfterCardPlayed]
 *
 * @typedef {'relic' | 'power' | 'enchantment' | 'status' | 'system'} HookSourceKind
 * @typedef {'run' | 'combat' | 'turn' | 'card'} HookScope
 *
 * @typedef {'modifyRawDamage' | 'modifyFinalDamage' | 'modifyBlock' | 'modifyCardCost' | 'modifyDrawCount'} ValueHookName
 * @typedef {'onCombatStart' | 'onTurnStart' | 'onCardPlayed' | 'onAfterCardPlayed' | 'onBlockGained' | 'onCardExhausted' | 'onDamageDealt' | 'onTurnEnd' | 'onUnitDeath'} EventHookName
 * @typedef {ValueHookName | EventHookName} HookName
 *
 * @typedef {Object} HookEntry
 * @property {string} id
 * @property {HookName} hook
 * @property {HookSourceKind} source
 * @property {HookScope} scope
 * @property {number} priority
 * @property {(valueOrCtx: any, ctx?: any) => any} handler
 *
 * @typedef {'mapRng' | 'cardRng' | 'relicRng' | 'potionRng' | 'aiRng' | 'shuffleRng' | 'eventRng' | 'enchantRng' | 'shopRng'} RngStreamName
 *
 * @typedef {Object} SerializedRngState
 * @property {number} masterSeed
 * @property {Record<RngStreamName, { state: number, calls: number }>} streams
 *
 * @typedef {Object} CombatAction
 * @property {string} id
 * @property {string} type
 * @property {number} [delayMs]
 * @property {() => void | Promise<void>} execute
 * @property {Record<string, any>} [meta]
 *
 * @typedef {Object} CoreDiagnostics
 * @property {number} activeHooks
 * @property {number} queuedActions
 * @property {number} processedActions
 * @property {number} enchantedDeckCount
 * @property {number} masterSeed
 * @property {Record<string, number>} rngCalls
 */

export const HOOK_PRIORITY = Object.freeze({
  relic: 100,
  power: 200,
  enchantment: 300,
  status: 400,
  system: 500,
});

export const RNG_STREAM_NAMES = Object.freeze([
  'mapRng',
  'cardRng',
  'relicRng',
  'potionRng',
  'aiRng',
  'shuffleRng',
  'eventRng',
  'enchantRng',
  'shopRng',
]);
