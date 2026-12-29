/**
 * Modern Dark-Cryptography Geometric Vector Card Frames (5 Shaped Silhouettes)
 *
 * Aesthetic: Chamfered dark obsidian metal frames, fine cryptographic circuit engraving,
 * hero-aligned high-contrast palettes (DES crimson-gold, 3DES royal-violet-orchid,
 * AES deep-ocean-cerulean, RSA wine-violet-platinum), crisp frosted-obsidian description panel,
 * and modern hexagonal energy-sigil enchantment badge.
 * Zero medieval wood, zero rivets, zero weathered parchment.
 *
 * Strictly preserves `.card-orb`, `.card-banner`, `.card-art-frame`, `.card-art-clip`,
 * `.card-type-pill`, `.card-body-box`, `.card-body-text` so existing `fitCardText()`,
 * drag-and-drop, and live combat value updates remain 100% intact.
 */

const STYLE_ID = 'cs-opt-card-frames-style';
let _frameUid = 0;

/**
 * Hero modern obsidian-metal card backing & chamfer accent palettes (aligned to 4 heroes).
 */
const HERO_BACK_PALETTES = Object.freeze({
  DES: { top: '#3e1318', mid: '#260c10', bottom: '#18080b', accent: '#e5ab3e', circuit: '#f59e0b' },
  '3DES': { top: '#2b1245', mid: '#1c0b2e', bottom: '#12071f', accent: '#d896f7', circuit: '#c084fc' },
  AES: { top: '#0c263b', mid: '#091b2b', bottom: '#061320', accent: '#38bdf8', circuit: '#7dd3fc' },
  RSA: { top: '#2d152a', mid: '#1f0d1e', bottom: '#130814', accent: '#f2d282', circuit: '#e9d5ff' },
  NEUTRAL: { top: '#202634', mid: '#151a24', bottom: '#0d1017', accent: '#94a3b8', circuit: '#cbd5e1' },
  STATUS: { top: '#2e1015', mid: '#1d0a0d', bottom: '#100608', accent: '#f87171', circuit: '#ef4444' },
  CURSE: { top: '#2a0d23', mid: '#1a0817', bottom: '#0e040d', accent: '#f472b6', circuit: '#e11d48' },
});

/**
 * Rarity brushed dark-alloy metallic rim palettes.
 */
const RARITY_RIM_PALETTES = Object.freeze({
  starter: { hi: '#94a3b8', mid: '#475569', lo: '#1e293b' },
  common: { hi: '#cbd5e1', mid: '#64748b', lo: '#1e293b' },
  uncommon: { hi: '#7dd3fc', mid: '#0284c7', lo: '#0c2942' },
  rare: { hi: '#fde68a', mid: '#d4a13b', lo: '#5c3d0c' },
  event: { hi: '#e9d5ff', mid: '#9333ea', lo: '#2e1065' },
  curse: { hi: '#fda4af', mid: '#be123c', lo: '#3b0719' },
  status: { hi: '#fca5a5', mid: '#991b1b', lo: '#360b0d' },
  token: { hi: '#cbd5e1', mid: '#64748b', lo: '#242c3a' },
});

function ensureCardFrameStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.sts-card.cs-opt-card {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
  overflow: visible !important;
  isolation: isolate;
}
.sts-card.cs-opt-card > .card-banner,
.sts-card.cs-opt-card > .card-art-frame,
.sts-card.cs-opt-card > .card-body-box {
  position: relative;
  z-index: 2;
}
.sts-card.cs-opt-card > .card-orb {
  z-index: 6;
}

/* Crisp obsidian drop-shadow for sharp geometric depth */
.cs-opt-frame-svg {
  position: absolute;
  inset: -6px -5px -6px -5px;
  width: calc(100% + 10px);
  height: calc(100% + 12px);
  pointer-events: none;
  z-index: 0;
  overflow: visible;
  filter: drop-shadow(0 6px 10px rgba(4, 6, 12, 0.78));
  transition: filter 0.14s ease;
}

/* Crisp vector playable / hover edge highlight */
.cs-opt-frame-svg .cs-opt-playable-ring {
  opacity: 0;
  stroke: #38bdf8;
  transition: opacity 0.14s ease, stroke 0.14s ease;
}
.sts-card.cs-opt-card.playable .cs-opt-frame-svg .cs-opt-playable-ring {
  opacity: 0.82;
  stroke: #38bdf8;
}
.sts-card.cs-opt-card.card-upgraded.playable .cs-opt-frame-svg .cs-opt-playable-ring {
  opacity: 0.86;
  stroke: #4ade80;
}
.sts-card.cs-opt-card.r-rare.playable .cs-opt-frame-svg .cs-opt-playable-ring {
  opacity: 0.9;
  stroke: #fbbf24;
}
.hand-fan:not(.is-dragging) .sts-card.cs-opt-card:hover:not(.unplayable) .cs-opt-frame-svg,
.sts-card.cs-opt-card.cs-opt-hovered .cs-opt-frame-svg {
  filter: drop-shadow(0 12px 18px rgba(3, 5, 12, 0.9));
}
.hand-fan:not(.is-dragging) .sts-card.cs-opt-card:hover:not(.unplayable) .cs-opt-frame-svg .cs-opt-playable-ring,
.sts-card.cs-opt-card.cs-opt-hovered .cs-opt-frame-svg .cs-opt-playable-ring {
  opacity: 1;
  stroke: #fde68a;
}

/* Phase 2 Crystalline Rim Accent on Enchanted Cards */
.cs-opt-frame-svg .cs-opt-enchant-rim {
  opacity: 0;
  stroke: var(--enchant-color, #38bdf8);
  transition: opacity 0.18s ease, stroke 0.18s ease;
}
.sts-card.cs-opt-card[data-enchanted="true"] .cs-opt-frame-svg {
  filter:
    drop-shadow(0 6px 10px rgba(4, 6, 12, 0.78))
    drop-shadow(0 0 6px color-mix(in srgb, var(--enchant-color, #38bdf8) 42%, transparent));
}
.sts-card.cs-opt-card[data-enchanted="true"] .cs-opt-frame-svg .cs-opt-enchant-rim {
  opacity: 0.78;
  stroke-dasharray: 26 8 10 8;
  animation: csOptEnchantRimPulse 3.4s ease-in-out infinite;
}
.sts-card.cs-opt-card[data-enchanted="true"]:hover .cs-opt-frame-svg .cs-opt-enchant-rim,
.sts-card.cs-opt-card[data-enchanted="true"].cs-opt-hovered .cs-opt-frame-svg .cs-opt-enchant-rim {
  opacity: 0.96;
}
@keyframes csOptEnchantRimPulse {
  0%, 100% {
    opacity: 0.62;
    stroke-dashoffset: 0;
  }
  50% {
    opacity: 0.95;
    stroke-dashoffset: 24;
  }
}

/* Clean Dark Obsidian Frosted Description Panel */
.sts-card.cs-opt-card .card-body-box {
  background: linear-gradient(180deg, rgba(12, 16, 26, 0.9) 0%, rgba(7, 9, 16, 0.96) 100%) !important;
  border: 1px solid rgba(148, 163, 184, 0.24) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 2px 5px rgba(2, 4, 10, 0.6);
  color: #edf2f7;
}
.sts-card.cs-opt-card[data-enchanted="true"] .card-body-box {
  border-color: color-mix(in srgb, var(--enchant-color, #38bdf8) 42%, rgba(148, 163, 184, 0.24)) !important;
}

/* Compact, ultra-legible Enchantment Rule Line inside .card-body-box (scales with fitCardText) */
.sts-card.cs-opt-card .card-ench-line {
  --_ec: var(--ench-c, var(--enchant-color, #38bdf8));
  display: block;
  margin-top: 3px;
  padding: 2px 4px;
  border-radius: 3px;
  border-left: 2px solid var(--_ec);
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(10, 18, 32, 0.86);
  background: color-mix(in srgb, var(--_ec) 15%, rgba(7, 10, 19, 0.9));
  color: #f1f5f9;
  font-size: 0.86em;
  line-height: 1.18;
  font-weight: 700;
  letter-spacing: 0.01em;
  text-align: center;
  text-shadow: 0 1px 2px rgba(2, 4, 10, 0.92);
}
.sts-card.cs-opt-card .card-ench-line strong,
.sts-card.cs-opt-card .card-ench-line b,
.sts-card.cs-opt-card .card-ench-line .ench-name {
  color: var(--_ec);
  font-weight: 800;
}

/* 5 Modern Chamfered Art Frame Silhouettes */
.sts-card.cs-opt-card .card-art-frame {
  border-width: 1.5px;
  border-color: rgba(15, 23, 42, 0.95);
  box-shadow: inset 0 1px 4px rgba(2, 6, 14, 0.82), 0 1px 4px rgba(2, 6, 14, 0.65);
}
.sts-card.cs-opt-card .card-art-clip .cs-opt-baked-art,
.sts-card.cs-opt-card .card-art-clip > svg {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
  pointer-events: none;
  user-select: none;
}

/* 1. Attack: sharp twin-blade chamfered chevron window */
.sts-card.cs-opt-card[data-frame-type="attack"] .card-art-clip {
  clip-path: polygon(8% 0%, 92% 0%, 100% 14%, 97% 84%, 50% 100%, 3% 84%, 0% 14%);
}
.sts-card.cs-opt-card[data-frame-type="attack"] .card-art-frame {
  border-radius: 2px 2px 8px 8px;
}

/* 2. Skill: crisp beveled hexagonal shield window */
.sts-card.cs-opt-card[data-frame-type="skill"] .card-art-clip {
  clip-path: polygon(10% 0%, 90% 0%, 100% 16%, 100% 84%, 86% 100%, 14% 100%, 0% 84%, 0% 16%);
}
.sts-card.cs-opt-card[data-frame-type="skill"] .card-art-frame {
  border-radius: 6px;
}

/* 3. Power: precision octagonal medallion window */
.sts-card.cs-opt-card[data-frame-type="power"] .card-art-clip {
  clip-path: polygon(18% 0%, 82% 0%, 100% 22%, 100% 78%, 82% 100%, 18% 100%, 0% 78%, 0% 22%);
}
.sts-card.cs-opt-card[data-frame-type="power"] .card-art-frame {
  border-radius: 10px;
}

/* 4. Status: stepped cryptographic signal-fault cutout window */
.sts-card.cs-opt-card[data-frame-type="status"] .card-art-clip {
  clip-path: polygon(0% 0%, 62% 0%, 66% 7%, 100% 7%, 100% 78%, 94% 84%, 94% 100%, 34% 100%, 30% 93%, 0% 93%);
}
.sts-card.cs-opt-card[data-frame-type="status"] .card-art-frame {
  border-color: rgba(248, 113, 113, 0.55);
}

/* 5. Curse: asymmetric crystalline fracture facet window */
.sts-card.cs-opt-card[data-frame-type="curse"] .card-art-clip {
  clip-path: polygon(4% 0%, 76% 0%, 100% 12%, 95% 48%, 100% 92%, 70% 100%, 18% 96%, 0% 100%, 5% 46%, 0% 10%);
}
.sts-card.cs-opt-card[data-frame-type="curse"] .card-art-frame {
  border-color: rgba(232, 121, 249, 0.5);
}

/* Unbaked legacy SVG cards: zero medieval darkening/desaturation! Only ultra-clean inner frame polish */
.card-art-clip.cs-opt-unbaked-art > svg,
.card-art-clip.cs-opt-unbaked-art > img:not(.cs-opt-baked-art) {
  filter: contrast(1.03);
}
.cs-opt-art-wash {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 2;
  background: radial-gradient(ellipse at 50% 48%, transparent 66%, rgba(5, 8, 16, 0.34) 100%);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
}
.cs-opt-art-wash[data-card-type="curse"] {
  background: radial-gradient(ellipse at 50% 48%, transparent 60%, rgba(28, 6, 26, 0.42) 100%);
}

/* Crisp Metallic Diagonal Sheen (Rare / Upgraded / Enchanted) */
.cs-opt-foil-sheen {
  position: absolute;
  inset: 3px;
  border-radius: 6px;
  pointer-events: none;
  z-index: 3;
  opacity: 0;
  mix-blend-mode: screen;
  background:
    linear-gradient(
      calc(122deg + var(--foil-angle, 0deg)),
      transparent 24%,
      rgba(254, 243, 199, 0.06) 40%,
      rgba(255, 251, 235, 0.22) 50%,
      rgba(253, 224, 71, 0.08) 58%,
      transparent 72%
    );
  background-size: 220% 220%;
  background-position: var(--foil-x, 50%) var(--foil-y, 50%);
  transition: opacity 0.18s ease;
}
.sts-card.cs-opt-card.cs-opt-has-foil .cs-opt-foil-sheen {
  opacity: 0.36;
}
.sts-card.cs-opt-card.cs-opt-has-foil:hover .cs-opt-foil-sheen,
.sts-card.cs-opt-card.cs-opt-has-foil.cs-opt-hovered .cs-opt-foil-sheen {
  opacity: 0.68;
}
.sts-card.cs-opt-card.card-upgraded:not(.r-rare) .cs-opt-foil-sheen {
  background:
    linear-gradient(
      calc(122deg + var(--foil-angle, 0deg)),
      transparent 24%,
      rgba(134, 239, 172, 0.06) 40%,
      rgba(187, 247, 208, 0.2) 50%,
      rgba(74, 222, 128, 0.08) 58%,
      transparent 72%
    );
  background-size: 220% 220%;
  background-position: var(--foil-x, 50%) var(--foil-y, 50%);
}

.sts-card.cs-opt-card[data-enchanted="true"]:not(.r-rare):not(.card-upgraded) .cs-opt-foil-sheen {
  background:
    linear-gradient(
      calc(122deg + var(--foil-angle, 0deg)),
      transparent 24%,
      color-mix(in srgb, var(--enchant-color, #38bdf8) 14%, transparent) 40%,
      rgba(248, 250, 252, 0.2) 50%,
      color-mix(in srgb, var(--enchant-color, #38bdf8) 16%, transparent) 58%,
      transparent 72%
    );
  background-size: 220% 220%;
  background-position: var(--foil-x, 50%) var(--foil-y, 50%);
}

/* Modern Hexagonal Energy-Sigil Enchantment Badge */
.cs-opt-enchant-seal {
  position: absolute;
  top: -7px;
  right: 10px;
  min-width: 28px;
  height: 28px;
  padding: 0 3px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 1px;
  z-index: 6;
  pointer-events: auto;
  cursor: help;
  background: transparent;
  border: none;
  box-shadow: none;
  color: #f8fafc;
  font-size: 0.66rem;
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 1px 2px #05070e;
  filter: drop-shadow(0 2px 5px rgba(2, 4, 12, 0.85));
  animation: csOptEnchantSealPulse 2.8s ease-in-out infinite;
}
@keyframes csOptEnchantSealPulse {
  0%, 100% {
    filter:
      drop-shadow(0 2px 5px rgba(2, 4, 12, 0.85))
      drop-shadow(0 0 2px color-mix(in srgb, var(--enchant-color, #38bdf8) 45%, transparent));
  }
  50% {
    filter:
      drop-shadow(0 2px 6px rgba(2, 4, 12, 0.9))
      drop-shadow(0 0 7px color-mix(in srgb, var(--enchant-color, #38bdf8) 85%, transparent));
  }
}
/* Never interfere with card dragging or ghost pointer tracking */
.hand-fan.is-dragging .cs-opt-enchant-seal,
.sts-card.dragging-source .cs-opt-enchant-seal,
.sts-card-drag-ghost .cs-opt-enchant-seal {
  pointer-events: none !important;
}
.cs-opt-enchant-seal::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -2;
  clip-path: polygon(50% 0%, 94% 25%, 94% 75%, 50% 100%, 6% 75%, 6% 25%);
  background: linear-gradient(145deg, #f8fafc 0%, var(--enchant-color, #38bdf8) 55%, #0f172a 100%);
}
.cs-opt-enchant-seal::after {
  content: '';
  position: absolute;
  inset: 2px;
  z-index: -1;
  clip-path: polygon(50% 0%, 94% 25%, 94% 75%, 50% 100%, 6% 75%, 6% 25%);
  background: radial-gradient(circle at 38% 30%, var(--enchant-color, #0284c7) 0%, #0b1120 82%);
}
.cs-opt-enchant-seal[hidden] {
  display: none !important;
}
/* Dimmed / spent state for once-per-combat enchantments after triggering */
.cs-opt-enchant-seal.is-spent {
  animation: none !important;
  opacity: 0.56;
  filter: grayscale(0.92) brightness(0.46) drop-shadow(0 2px 3px rgba(2, 4, 12, 0.85)) !important;
}
.sts-card.cs-opt-card.cs-opt-enchant-spent .cs-opt-frame-svg .cs-opt-enchant-rim {
  animation: none !important;
  opacity: 0.16;
  filter: grayscale(0.85);
}
.sts-card.cs-opt-card.cs-opt-enchant-spent .card-ench-line {
  opacity: 0.55;
  filter: grayscale(0.7);
}
.cs-opt-enchant-tip {
  position: absolute;
  bottom: calc(100% + 6px);
  right: 0;
  min-width: 120px;
  max-width: 196px;
  padding: 5px 7px;
  border-radius: 5px;
  border: 1px solid var(--enchant-color, #38bdf8);
  background: rgba(7, 11, 20, 0.96);
  color: #f1f5f9;
  font-size: 0.64rem;
  font-weight: 600;
  line-height: 1.3;
  text-align: left;
  white-space: normal;
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.85);
  pointer-events: none;
  opacity: 0;
  transform: translateY(3px);
  transition: opacity 0.12s ease, transform 0.12s ease;
  z-index: 20;
}
.cs-opt-enchant-tip strong {
  display: block;
  color: var(--enchant-color, #38bdf8);
  font-weight: 800;
  margin-bottom: 1px;
}
.cs-opt-enchant-seal:hover .cs-opt-enchant-tip {
  opacity: 1;
  transform: translateY(0);
}
.hand-fan.is-dragging .cs-opt-enchant-tip,
.sts-card.dragging-source .cs-opt-enchant-tip,
.sts-card-drag-ghost .cs-opt-enchant-tip {
  display: none !important;
}
@media (prefers-reduced-motion: reduce) {
  .sts-card.cs-opt-card[data-enchanted="true"] .cs-opt-frame-svg .cs-opt-enchant-rim,
  .cs-opt-enchant-seal {
    animation: none !important;
  }
}
body[data-quality="compat"] .sts-card.cs-opt-card[data-enchanted="true"] .cs-opt-frame-svg .cs-opt-enchant-rim,
body[data-quality="compat"] .cs-opt-enchant-seal {
  animation: none !important;
}
.cs-opt-enchant-icon {
  width: 15px;
  height: 15px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.cs-opt-enchant-icon svg {
  width: 100%;
  height: 100%;
  display: block;
}
.cs-opt-enchant-lvl {
  position: absolute;
  bottom: -4px;
  right: -3px;
  min-width: 14px;
  height: 14px;
  padding: 0 2px;
  border-radius: 3px;
  background: #090d18;
  border: 1px solid var(--enchant-color, #38bdf8);
  color: #f8fafc;
  font-size: 0.54rem;
  font-weight: 900;
  display: grid;
  place-items: center;
}
`;
  document.head.appendChild(style);
}

/**
 * Generates the bespoke modern dark-cryptography chamfered metal SVG frame for each of the 5 card types.
 *
 * @param {'attack' | 'skill' | 'power' | 'status' | 'curse'} cardType
 * @param {string} hero
 * @param {string} rarity
 * @param {boolean} upgraded
 * @returns {string}
 */
function buildCardFrameSvg(cardType, hero, rarity, upgraded) {
  const uid = `cf${++_frameUid}_`;
  const heroKey = cardType === 'curse' ? 'CURSE' : cardType === 'status' ? 'STATUS' : (hero || 'NEUTRAL');
  const back = HERO_BACK_PALETTES[heroKey] || HERO_BACK_PALETTES.NEUTRAL;
  const rarKey = cardType === 'curse' ? 'curse' : cardType === 'status' ? 'status' : (rarity || 'common');
  const rim = RARITY_RIM_PALETTES[rarKey] || RARITY_RIM_PALETTES.common;

  const rimHi = upgraded && rarKey !== 'rare' ? '#86efac' : rim.hi;
  const rimMid = upgraded && rarKey !== 'rare' ? '#22c55e' : rim.mid;
  const heroAccent = back.accent;
  const ink = '#06080f';

  let outerPath = '';
  let innerPath = '';
  let ornamentMarkup = '';

  if (cardType === 'attack') {
    // Sharp twin-blade chamfered angular frame
    outerPath = 'M78,1 L92,9 L144,11 L154,23 L150,52 L155,64 L152,186 L138,206 L78,215 L18,206 L4,186 L1,64 L6,52 L2,23 L12,11 L64,9 Z';
    innerPath = 'M78,6 L90,13 L140,15 L148,25 L144,52 L149,64 L146,184 L134,200 L78,208 L22,200 L10,184 L7,64 L12,52 L8,25 L16,15 L66,13 Z';
    ornamentMarkup = `
      <!-- Twin-blade angular crown & lower spear chevron -->
      <polygon points="78,2 85,10 78,16 71,10" fill="${heroAccent}" stroke="${ink}" stroke-width="1.3"/>
      <polygon points="78,204 86,210 78,215 70,210" fill="${heroAccent}" stroke="${ink}" stroke-width="1.2"/>
      <polyline points="5,24 16,15 36,15" fill="none" stroke="${heroAccent}" stroke-width="1.4" opacity="0.88"/>
      <polyline points="151,24 140,15 120,15" fill="none" stroke="${heroAccent}" stroke-width="1.4" opacity="0.88"/>
      <polyline points="7,185 20,201 40,203" fill="none" stroke="${heroAccent}" stroke-width="1.3" opacity="0.72"/>
      <polyline points="149,185 136,201 116,203" fill="none" stroke="${heroAccent}" stroke-width="1.3" opacity="0.72"/>
      <!-- Precision side blade vents -->
      <line x1="6" y1="53" x2="11" y2="63" stroke="${rimHi}" stroke-width="1.5"/>
      <line x1="150" y1="53" x2="145" y2="63" stroke="${rimHi}" stroke-width="1.5"/>
    `;
  } else if (cardType === 'skill') {
    // Crisp hexagonal shield chamfered frame
    outerPath = 'M22,8 L134,8 L153,24 L153,182 L132,207 L78,214 L24,207 L3,182 L3,24 Z';
    innerPath = 'M24,13 L132,13 L147,26 L147,180 L129,201 L78,208 L27,201 L9,180 L9,26 Z';
    ornamentMarkup = `
      <!-- Top & bottom beveled hex-shield accent rails -->
      <line x1="34" y1="11" x2="122" y2="11" stroke="${heroAccent}" stroke-width="1.6" opacity="0.85"/>
      <polyline points="8,30 8,54 M148,30 148,54" fill="none" stroke="${heroAccent}" stroke-width="1.5" opacity="0.75"/>
      <polyline points="9,154 9,178 26,199" fill="none" stroke="${rimHi}" stroke-width="1.3" opacity="0.65"/>
      <polyline points="147,154 147,178 130,199" fill="none" stroke="${rimHi}" stroke-width="1.3" opacity="0.65"/>
      <polygon points="62,206 94,206 88,212 68,212" fill="${heroAccent}" stroke="${ink}" stroke-width="1.1"/>
    `;
  } else if (cardType === 'power') {
    // Precision octagonal geometric crown frame
    outerPath = 'M48,10 L66,2 L90,2 L108,10 L138,12 L153,26 L150,186 L136,207 L78,214 L20,207 L6,186 L3,26 L18,12 Z';
    innerPath = 'M50,15 L67,8 L89,8 L106,15 L134,17 L147,29 L144,184 L132,201 L78,208 L24,201 L12,184 L9,29 L22,17 Z';
    ornamentMarkup = `
      <!-- Geometric octagonal crown & circuit crest -->
      <polyline points="46,12 66,4 90,4 110,12" fill="none" stroke="${heroAccent}" stroke-width="2"/>
      <polygon points="78,3 85,10 78,17 71,10" fill="${heroAccent}" stroke="${ink}" stroke-width="1.3"/>
      <circle cx="78" cy="10" r="2" fill="#ffffff"/>
      <polyline points="11,36 11,26 22,16 36,16" fill="none" stroke="${heroAccent}" stroke-width="1.4" opacity="0.82"/>
      <polyline points="145,36 145,26 134,16 120,16" fill="none" stroke="${heroAccent}" stroke-width="1.4" opacity="0.82"/>
      <polyline points="16,190 25,202 44,204" fill="none" stroke="${heroAccent}" stroke-width="1.3" opacity="0.72"/>
      <polyline points="140,190 131,202 112,204" fill="none" stroke="${heroAccent}" stroke-width="1.3" opacity="0.72"/>
    `;
  } else if (cardType === 'status') {
    // Signal-fault stepped digital notch frame
    outerPath = 'M10,10 L64,10 L69,16 L96,16 L101,10 L146,10 L153,20 L153,68 L146,74 L146,98 L153,104 L153,194 L142,208 L92,208 L86,202 L62,202 L56,208 L14,208 L3,194 L3,138 L10,132 L10,108 L3,102 L3,20 Z';
    innerPath = 'M14,15 L62,15 L67,21 L98,21 L103,15 L142,15 L147,22 L147,66 L140,72 L140,100 L147,106 L147,192 L139,202 L94,202 L88,196 L60,196 L54,202 L17,202 L9,192 L9,140 L16,134 L16,106 L9,100 L9,22 Z';
    ornamentMarkup = `
      <!-- Stepped crimson signal-fault telemetry bars -->
      <line x1="66" y1="13" x2="99" y2="13" stroke="#ef4444" stroke-width="2"/>
      <line x1="149" y1="74" x2="149" y2="98" stroke="#f87171" stroke-width="2"/>
      <line x1="7" y1="108" x2="7" y2="132" stroke="#ef4444" stroke-width="2"/>
      <line x1="60" y1="205" x2="88" y2="205" stroke="#f87171" stroke-width="2"/>
    `;
  } else {
    // Curse: asymmetric dark-amethyst crystal fracture frame
    outerPath = 'M14,10 L52,5 L64,12 L112,4 L144,12 L154,6 L149,38 L155,70 L147,106 L154,148 L146,192 L152,208 L112,213 L82,206 L44,214 L8,205 L12,174 L2,138 L10,102 L2,64 L10,32 L4,7 Z';
    innerPath = 'M18,15 L52,11 L64,17 L110,10 L140,17 L144,39 L149,70 L141,106 L148,148 L140,190 L143,201 L112,207 L82,200 L46,207 L15,199 L18,174 L9,138 L16,102 L9,64 L16,33 Z';
    ornamentMarkup = `
      <!-- Crystalline rose-violet fracture facets -->
      <polyline points="5,8 17,20 12,34" fill="none" stroke="#e879f9" stroke-width="1.3" opacity="0.8"/>
      <polyline points="153,7 140,20 144,36" fill="none" stroke="#fb7185" stroke-width="1.3" opacity="0.8"/>
      <polygon points="112,4 118,-1 120,10" fill="#2e0a24" stroke="#f472b6" stroke-width="1"/>
      <polygon points="44,214 37,218 52,210" fill="#2e0a24" stroke="#e879f9" stroke-width="1"/>
      <line x1="154" y1="70" x2="142" y2="75" stroke="#fb7185" stroke-width="1.3" opacity="0.72"/>
      <line x1="3" y1="138" x2="15" y2="133" stroke="#c084fc" stroke-width="1.3" opacity="0.72"/>
    `;
  }

  return `<svg class="cs-opt-frame-svg" viewBox="0 0 156 216" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="${uid}bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${back.top}"/>
        <stop offset="52%" stop-color="${back.mid}"/>
        <stop offset="100%" stop-color="${back.bottom}"/>
      </linearGradient>
      <linearGradient id="${uid}rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${rimHi}"/>
        <stop offset="48%" stop-color="${rimMid}"/>
        <stop offset="100%" stop-color="${rim.lo}"/>
      </linearGradient>
      <linearGradient id="${uid}sheen" x1="0%" y1="0%" x2="100%" y2="85%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.1"/>
        <stop offset="44%" stop-color="#ffffff" stop-opacity="0"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.32"/>
      </linearGradient>
      <pattern id="${uid}grid" width="16" height="16" patternUnits="userSpaceOnUse">
        <path d="M 16 0 L 0 0 0 16" fill="none" stroke="${back.circuit}" stroke-width="0.55" opacity="0.16"/>
        <circle cx="0" cy="0" r="0.8" fill="${heroAccent}" opacity="0.22"/>
      </pattern>
      <clipPath id="${uid}clip">
        <path d="${innerPath}"/>
      </clipPath>
    </defs>
    <!-- Crisp vector playable / hover highlight stroke -->
    <path class="cs-opt-playable-ring" d="${outerPath}" fill="none" stroke-width="4.2" stroke-linejoin="round"/>
    <!-- Subtle crystalline rim accent for Phase 2 enchanted cards -->
    <path class="cs-opt-enchant-rim" d="${outerPath}" fill="none" stroke-width="2.6" stroke-linejoin="round"/>
    <!-- Outer chamfered metallic alloy rim -->
    <path d="${outerPath}" fill="url(#${uid}rim)" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <!-- Inner dark obsidian hero-tinted backing -->
    <path d="${innerPath}" fill="url(#${uid}bg)" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
    <!-- Subtle modern cryptographic circuit / coordinate engraving -->
    <g clip-path="url(#${uid}clip)">
      <rect x="0" y="0" width="156" height="216" fill="url(#${uid}grid)"/>
      <polyline points="10,44 26,44 34,52" fill="none" stroke="${heroAccent}" stroke-width="0.8" opacity="0.24"/>
      <polyline points="146,164 130,164 122,156" fill="none" stroke="${heroAccent}" stroke-width="0.8" opacity="0.24"/>
    </g>
    <!-- Clean dual-plane metallic sheen -->
    <path d="${innerPath}" fill="url(#${uid}sheen)"/>
    <!-- Crisp inner hairline accent bevel -->
    <path d="${innerPath}" fill="none" stroke="${heroAccent}" stroke-width="0.9" opacity="0.36"/>
    ${ornamentMarkup}
  </svg>`;
}

/**
 * Enhances a legacy `.sts-card` DOM element into a modern dark-cryptography geometric vector card
 * with 5 chamfered metal silhouettes, 36 baked vector hero-integrated illustrations, metallic sheen,
 * and hexagonal energy-sigil enchantment slot.
 * Safe to call repeatedly (idempotent) on reused hand card elements.
 *
 * @param {HTMLElement} el
 * @param {import('../../bridge/contracts.js').CardView} card
 * @param {import('../../bridge/contracts.js').IPainterlyCardArtProvider & { getCardArtSvg?: (k: string) => string | null, enhanceUnbakedArtContainer?: (el: HTMLElement | null, t?: string) => void }} artProvider
 * @param {{ render: (id: string, opts?: any) => string, has: (id: string) => boolean }} icons
 */
export function enhanceCardElement(el, card, artProvider, icons) {
  if (!el || !card) return;
  ensureCardFrameStyles();

  const cardType = card.type || 'skill';
  const hero = card.hero || 'NEUTRAL';
  const rarity = card.rarity || 'common';
  const upgraded = Boolean(card.upgraded);

  el.classList.add('cs-opt-card');
  el.dataset.frameType = cardType;

  // 1. Chamfered modern crypto SVG frame layer (rebuilt only if signature changed)
  const frameSig = `${cardType}|${hero}|${rarity}|${upgraded ? '1' : '0'}`;
  if (el.dataset.csOptFrameSig !== frameSig) {
    el.dataset.csOptFrameSig = frameSig;
    const oldSvg = el.querySelector(':scope > .cs-opt-frame-svg');
    if (oldSvg) oldSvg.remove();
    el.insertAdjacentHTML('afterbegin', buildCardFrameSvg(cardType, hero, rarity, upgraded));
  }

  // 2. Baked Modern Crypto Art Injection (preserves `.card-art-frame`, `.card-art-clip`, `.card-type-pill`)
  const clipEl = el.querySelector('.card-art-clip');
  if (clipEl && artProvider) {
    const artKey = card.art || card.id || '';
    if (artKey && artProvider.hasArt(artKey)) {
      clipEl.classList.remove('cs-opt-unbaked-art');
      if (clipEl.dataset.csOptArtKey !== artKey) {
        clipEl.dataset.csOptArtKey = artKey;
        // Repeated cards and drag ghosts share the same vector image. Keep
        // its gradients isolated without reparsing all SVG nodes per copy.
        const dataUrl = artProvider.getCardArtDataUrl(artKey);
        if (dataUrl) {
          const image = document.createElement('img');
          image.className = 'cs-opt-baked-art';
          image.alt = '';
          image.draggable = false;
          image.src = dataUrl;
          clipEl.replaceChildren(image);
        } else if (artProvider.getCardArtSvg) {
          clipEl.innerHTML = artProvider.getCardArtSvg(artKey);
        }
      }
    } else if (typeof artProvider.enhanceUnbakedArtContainer === 'function') {
      artProvider.enhanceUnbakedArtContainer(clipEl, cardType);
    }
  }

  // 3. Crisp Metallic Diagonal Sheen (Rare / Upgraded / Enchanted cards)
  const hasFoil = rarity === 'rare' || upgraded || Boolean(card.enchantment);
  el.classList.toggle('cs-opt-has-foil', hasFoil);
  let foilEl = el.querySelector(':scope > .cs-opt-foil-sheen');
  if (hasFoil && !foilEl) {
    foilEl = document.createElement('div');
    foilEl.className = 'cs-opt-foil-sheen';
    foilEl.setAttribute('aria-hidden', 'true');
    el.appendChild(foilEl);
  } else if (!hasFoil && foilEl) {
    foilEl.remove();
  }

  // 4. Modern Hexagonal Energy-Sigil Enchantment Slot & Crystalline Rim State
  let sealEl = el.querySelector(':scope > .cs-opt-enchant-seal');
  const ench = card.enchantment;
  if (ench) {
    const enchColor = ench.color || '#38bdf8';
    const enchName = ench.name || ench.id || '密文附魔';
    const enchDesc = ench.fullDesc || ench.shortDesc || (typeof ench.describe === 'function' ? ench.describe(ench.level || 1) : '') || '';
    const titleLabel = ench.level && ench.level > 1 ? `${enchName} Lv.${ench.level}` : enchName;
    const fullTitle = enchDesc ? `${titleLabel}：${enchDesc}` : titleLabel;

    const spent = Boolean(ench.spent);
    el.dataset.enchanted = 'true';
    el.classList.add('cs-opt-enchanted');
    el.classList.toggle('cs-opt-enchant-spent', spent);
    el.style.setProperty('--enchant-color', enchColor);

    if (!sealEl) {
      sealEl = document.createElement('div');
      sealEl.className = 'cs-opt-enchant-seal';
      el.appendChild(sealEl);
    }
    sealEl.classList.toggle('is-spent', spent);
    sealEl.dataset.spent = spent ? 'true' : 'false';
    const enchSig = `${ench.id}|${ench.icon}|${enchColor}|${ench.level ?? ''}|${enchName}|${enchDesc}|${spent ? '1' : '0'}`;
    if (sealEl.dataset.enchSig !== enchSig) {
      sealEl.dataset.enchSig = enchSig;
      sealEl.hidden = false;
      sealEl.style.setProperty('--enchant-color', enchColor);
      sealEl.title = fullTitle;
      sealEl.dataset.enchantDesc = enchDesc || titleLabel;
      sealEl.setAttribute('aria-label', fullTitle);

      const iconHtml = icons && typeof icons.has === 'function' && icons.has(ench.icon)
        ? icons.render(ench.icon, { size: 15, className: 'cs-opt-enchant-icon', ariaLabel: enchName })
        : `<span class="cs-opt-enchant-icon" aria-hidden="true">✦</span>`;
      const lvlHtml = ench.level && ench.level > 1
        ? `<span class="cs-opt-enchant-lvl">${ench.level}</span>`
        : '';
      const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const tipHtml = `<span class="cs-opt-enchant-tip" role="tooltip"><strong>${esc(titleLabel)}</strong>${enchDesc ? esc(enchDesc) : ''}</span>`;
      sealEl.innerHTML = `${iconHtml}${lvlHtml}${tipHtml}`;
    }
  } else {
    delete el.dataset.enchanted;
    el.classList.remove('cs-opt-enchanted', 'cs-opt-enchant-spent');
    el.style.removeProperty('--enchant-color');
    if (sealEl) {
      sealEl.hidden = true;
      sealEl.classList.remove('is-spent');
      delete sealEl.dataset.spent;
      delete sealEl.dataset.enchSig;
      delete sealEl.dataset.enchantDesc;
    }
  }
}
