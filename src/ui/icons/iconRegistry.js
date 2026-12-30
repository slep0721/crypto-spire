/**
 * Zero-Emoji Modern Dark Cryptography Vector Icon Registry for Crypto Spire Optimized Edition.
 * High-contrast, high-luminance crisp vector aesthetic aligned with modern StS / cyber-crypto UI:
 * - Crisp obsidian ink outlines (#12151e, refined 1.8–2.2px strokes)
 * - Luminous ivory/silver surfaces (#f4f7fb / #cbd5e1)
 * - Modern bright gold/amber (#f5b942 / #fbbf24)
 * - Steel silver-blue (#94a3b8 / #e6edf5)
 * - Vibrant jewel accents: ruby (#f04a58), sky (#38bdf8), emerald (#34d399), amethyst (#c084fc)
 * Gradient IDs are uniquely prefixed per rendered SVG instance to prevent DOM collisions.
 */

/**
 * @typedef {Object} IconRenderOptions
 * @property {number} [size]
 * @property {string} [className]
 * @property {string} [ariaLabel]
 */

/**
 * @typedef {Object} IconProvider
 * @property {(iconId: string, opts?: IconRenderOptions) => string} render
 * @property {(iconId: string) => boolean} has
 * @property {(legacyKey: string) => string} mapStatusKey
 * @property {(relicId: string) => string} mapRelicKey
 */

/** @typedef {(id: (name: string) => string) => string} IconBuilder */

const INK = '#12151e';
const PARCH = '#f4f7fb';
const PARCH_DARK = '#cbd5e1';
const BRONZE = '#f5b942';
const BRONZE_DEEP = '#b46914';
const IRON = '#94a3b8';
const IRON_DARK = '#334155';
const CRIMSON = '#f04a58';
const CRIMSON_DEEP = '#991b2e';
const SLATE_BLUE = '#38bdf8';
const SLATE_DEEP = '#0369a1';
const MOSS = '#34d399';
const MOSS_DEEP = '#047857';
const PLUM = '#c084fc';
const PLUM_DEEP = '#6b21a8';
const OCHRE = '#fbbf24';
const OCHRE_DEEP = '#b45309';

/** @type {Record<string, IconBuilder>} */
const ICON_BUILDERS = {
  /* ==================== Status Icons (18) ==================== */
  'status.vuln': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ff7a8a"/>
        <stop offset="52%" stop-color="${CRIMSON}"/>
        <stop offset="100%" stop-color="${CRIMSON_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M16 2.6 L26 6.8 L24.2 19.6 L16 29.2 L7.8 19.6 L6 6.8 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M16 5.5 L23.2 8.6 L21.8 18.2 L16 25.8 L10.2 18.2 L8.8 8.6 Z" fill="none" stroke="#ffe4e6" stroke-width="1.2" opacity="0.82"/>
    <path d="M17.2 5.4 L13.4 12.6 L17.6 15.2 L12.8 21.8 L15.4 26.8" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M17.6 6.4 L14.3 12.4 L18.2 15.1 L13.8 21.4" fill="none" stroke="${PARCH}" stroke-width="1.15" stroke-linecap="round" opacity="0.85"/>`,

  'status.weak': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e9d5ff"/>
        <stop offset="50%" stop-color="${PLUM}"/>
        <stop offset="100%" stop-color="${PLUM_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M25.5 7 L19.8 12.8 L16.2 11.4 L13 15.6 L11.4 13.8 L5.8 20.6 L11 22.2 L7.2 26.8 L11.2 28.4 L17.6 21.2 L14.2 19.6 L19.2 15.4 L22.2 16.8 L27.6 10.6 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M11 6.5 L15.8 4.4 L15.2 9.4 L20.4 7.8" fill="none" stroke="${PARCH}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>
    <path d="M21.4 20.2 L25.6 24.4 M25.6 20.2 L21.4 24.4" stroke="${BRONZE}" stroke-width="2.1" stroke-linecap="round"/>`,

  'status.frail': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f1f5f9"/>
        <stop offset="55%" stop-color="${IRON}"/>
        <stop offset="100%" stop-color="#475569"/>
      </linearGradient>
    </defs>
    <path d="M15.2 3.2 L6.2 6.8 L5.8 16.5 L14.2 28.2 L12.4 19.2 L16.8 15.4 L13.4 9.8 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M18.6 4.4 L26.2 7.8 L25.6 17.6 L17.6 28.4 L18.2 18.8 L21.6 14.6 L17.6 9.8 Z" fill="#64748b" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M14.4 13.4 L18.2 12 L19.2 16.4" fill="none" stroke="${PARCH}" stroke-width="1.4" stroke-linecap="round"/>`,

  'status.str': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ff808f"/>
        <stop offset="48%" stop-color="${CRIMSON}"/>
        <stop offset="100%" stop-color="${CRIMSON_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M5.5 23 L19.5 9 L16.5 6 L26.5 4.2 L25 14.5 L22 11.5 L8.5 25.5 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M12.2 21.8 L20.8 13.2 L19 11.4" fill="none" stroke="#fff1f2" stroke-width="1.5" stroke-linecap="round" opacity="0.88"/>
    <path d="M4.2 14.2 L8.8 18.8 L11.4 16.2 L14 18.8 L11.4 21.4 L14.4 24.4 L11 27.8 L3.2 20 Z" fill="${BRONZE}" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>`,

  'status.dex': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#a7f3d0"/>
        <stop offset="50%" stop-color="${MOSS}"/>
        <stop offset="100%" stop-color="${MOSS_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M27.2 4.6 C19.4 5.2 12.2 9.4 8.6 17.6 C7 21.2 6.8 24.2 6.4 26.8 C9.4 26.2 13 24.8 16.4 22.8 C23.4 18.6 26.6 11.8 27.2 4.6 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M6.4 26.8 L22.2 9.6" fill="none" stroke="${PARCH}" stroke-width="1.8" stroke-linecap="round" opacity="0.92"/>
    <path d="M12.6 19.6 L11.4 13.8 M16.4 15.8 L21.8 16.2 M18.8 13 L18.2 8.8" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" opacity="0.55"/>
    <path d="M3.8 28.4 L7.6 24.6" stroke="${BRONZE}" stroke-width="2.3" stroke-linecap="round"/>`,

  'status.poison': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#bef264"/>
        <stop offset="50%" stop-color="#22c55e"/>
        <stop offset="100%" stop-color="#047857"/>
      </linearGradient>
    </defs>
    <rect x="12.2" y="3.2" width="7.6" height="4.4" rx="1.4" fill="${BRONZE}" stroke="${INK}" stroke-width="1.9"/>
    <path d="M12.8 7.6 L12.8 11.6 L6.8 20.6 C4.8 23.6 6.8 28.2 10.6 28.2 H21.4 C25.2 28.2 27.2 23.6 25.2 20.6 L19.2 11.6 V7.6 Z" fill="#1e293b" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M9.1 19.8 L11.2 17 C13.2 18.6 15.4 16.2 17.8 17.6 C19.8 18.8 21.4 18.6 23.1 20.4 C24.6 22.8 23.6 26.2 20.8 26.2 H11.2 C8.2 26.2 7.2 22.8 9.1 19.8 Z" fill="url(#${id('a')})"/>
    <circle cx="13.2" cy="22.8" r="1.7" fill="#fef9c3" opacity="0.9"/>
    <circle cx="18.6" cy="21.4" r="1.2" fill="${PARCH}" opacity="0.8"/>
    <path d="M23.8 5.2 C25.2 7.4 26.2 9.2 26.2 10.8 A2.4 2.4 0 0 1 21.4 10.8 C21.4 9.2 22.4 7.4 23.8 5.2 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="1.7"/>`,

  'status.block': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#bae6fd"/>
        <stop offset="48%" stop-color="${SLATE_BLUE}"/>
        <stop offset="100%" stop-color="${SLATE_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M16 2.8 L27.2 7 V16 C27.2 22.4 22.2 26.8 16 29.2 C9.8 26.8 4.8 22.4 4.8 16 V7 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M16 5.4 L24.6 8.6 V15.8 C24.6 20.8 20.6 24.4 16 26.4 C11.4 24.4 7.4 20.8 7.4 15.8 V8.6 Z" fill="none" stroke="${PARCH}" stroke-width="1.6" stroke-linejoin="round" opacity="0.86"/>
    <path d="M16 6.2 V25.8" stroke="#ffffff" stroke-width="1.3" opacity="0.48"/>`,

  'status.artifact': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="52%" stop-color="${BRONZE}"/>
        <stop offset="100%" stop-color="${BRONZE_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M14 2.4 H18 L19 6 L22 7.2 L25.2 5.4 L28 8.2 L26.2 11.4 L27.4 14.4 L30.4 15.4 V19.4 L27.2 20.4 L26 23.4 L27.8 26.4 L25 29.2 L22 27.4 L19 28.6 L18 30.8 H14 L13 28.6 L10 27.4 L7 29.2 L4.2 26.4 L6 23.4 L4.8 20.4 L1.6 19.4 V15.4 L4.6 14.4 L5.8 11.4 L4 8.2 L6.8 5.4 L10 7.2 L13 6 Z" transform="scale(0.84) translate(3,2.5)" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <circle cx="16" cy="16" r="6" fill="${IRON_DARK}" stroke="${INK}" stroke-width="1.9"/>
    <circle cx="16" cy="16" r="3" fill="${SLATE_BLUE}" stroke="${PARCH}" stroke-width="1.1"/>`,

  'status.intangible': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="55%" stop-color="#cbd5e1"/>
        <stop offset="100%" stop-color="#64748b"/>
      </linearGradient>
    </defs>
    <path d="M16 3 C9.2 3 5.2 8.2 5.2 14.8 V26.8 L9.4 23.4 L12.8 27.2 L16 23.4 L19.2 27.2 L22.6 23.4 L26.8 26.8 V14.8 C26.8 8.2 22.8 3 16 3 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <ellipse cx="12.1" cy="13.8" rx="1.8" ry="2.2" fill="${INK}"/>
    <ellipse cx="19.9" cy="13.8" rx="1.8" ry="2.2" fill="${INK}"/>`,

  'status.cipher': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#e9d5ff"/>
        <stop offset="50%" stop-color="${PLUM}"/>
        <stop offset="100%" stop-color="${PLUM_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M10.2 13.8 V9.6 A5.8 5.8 0 0 1 21.8 9.6 V13.8" fill="none" stroke="${BRONZE}" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M10.2 13.8 V9.6 A5.8 5.8 0 0 1 21.8 9.6 V13.8" fill="none" stroke="${INK}" stroke-width="1.1" stroke-linecap="round"/>
    <rect x="6" y="13.2" width="20" height="15" rx="3" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1"/>
    <rect x="8.6" y="15.8" width="14.8" height="9.8" rx="1.5" fill="none" stroke="#fef08a" stroke-width="1.3" opacity="0.88"/>
    <circle cx="16" cy="19.8" r="2.2" fill="${PARCH}" stroke="${INK}" stroke-width="1.1"/>
    <path d="M16 21.8 V24.4" stroke="${PARCH}" stroke-width="2.1" stroke-linecap="round"/>`,

  'status.thorns': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fde68a"/>
        <stop offset="52%" stop-color="${OCHRE}"/>
        <stop offset="100%" stop-color="${OCHRE_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M16 2 L19.4 9.6 L27.6 5.6 L22.4 13.2 L30 16 L22.4 18.8 L27.6 26.4 L19.4 22.4 L16 30 L12.6 22.4 L4.4 26.4 L9.6 18.8 L2 16 L9.6 13.2 L4.4 5.6 L12.6 9.6 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="16" cy="16" r="4.8" fill="${IRON_DARK}" stroke="${PARCH}" stroke-width="1.4"/>`,

  'status.regen': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#a7f3d0"/>
        <stop offset="50%" stop-color="${MOSS}"/>
        <stop offset="100%" stop-color="${MOSS_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M16 27.6 C16 27.6 4.2 20.2 4.2 12.2 A6.3 6.3 0 0 1 16 9.2 A6.3 6.3 0 0 1 27.8 12.2 C27.8 20.2 16 27.6 16 27.6 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M16 11.4 V20.8 M11.3 16.1 H20.7" stroke="${PARCH}" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M16 11.4 V20.8 M11.3 16.1 H20.7" stroke="${INK}" stroke-width="0.8" stroke-linecap="round"/>`,

  'status.plated': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e0f2fe"/>
        <stop offset="48%" stop-color="#60a5fa"/>
        <stop offset="100%" stop-color="#1d4ed8"/>
      </linearGradient>
    </defs>
    <path d="M16 2.8 L26.8 6.8 V15.8 C26.8 22.2 22 26.6 16 29 C10 26.6 5.2 22.2 5.2 15.8 V6.8 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M6.4 12.4 H25.6 M7.2 17.6 H24.8 M9.8 22.4 H22.2" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <path d="M7.8 11.2 H24.2 M8.6 16.4 H23.4 M11.2 21.2 H20.8" stroke="${PARCH}" stroke-width="1.15" stroke-linecap="round" opacity="0.8"/>
    <circle cx="10.2" cy="9.2" r="1.2" fill="${BRONZE}"/>
    <circle cx="21.8" cy="9.2" r="1.2" fill="${BRONZE}"/>`,

  'status.metallicize': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="50%" stop-color="${IRON}"/>
        <stop offset="100%" stop-color="#475569"/>
      </linearGradient>
    </defs>
    <polygon points="16,2.8 27.6,9.4 27.6,22.6 16,29.2 4.4,22.6 4.4,9.4" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <polygon points="16,7.6 22.8,11.6 22.8,20.4 16,24.4 9.2,20.4 9.2,11.6" fill="#334155" stroke="${PARCH}" stroke-width="1.3" stroke-linejoin="round"/>
    <polygon points="16,11 20,13.4 20,18.6 16,21 12,18.6 12,13.4" fill="${SLATE_BLUE}" stroke="${INK}" stroke-width="1.1"/>`,

  'status.ritual': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f5d0fe"/>
        <stop offset="48%" stop-color="#d946ef"/>
        <stop offset="100%" stop-color="#86198f"/>
      </linearGradient>
    </defs>
    <path d="M16 2.8 C19.4 7.4 21.6 10 21.6 13.4 A5.6 5.6 0 0 1 10.4 13.4 C10.4 10 12.6 7.4 16 2.8 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M16 8.6 C17.3 10.6 17.9 11.9 17.9 13.4 A1.9 1.9 0 0 1 14.1 13.4 C14.1 11.9 14.7 10.6 16 8.6 Z" fill="#fef08a"/>
    <rect x="11.2" y="18.2" width="9.6" height="9.2" rx="1.4" fill="#475569" stroke="${INK}" stroke-width="2"/>
    <path d="M7.6 27.6 H24.4" stroke="${BRONZE}" stroke-width="2.6" stroke-linecap="round"/>`,

  'status.focus': (id) => `
    <defs>
      <radialGradient id="${id('a')}" cx="38%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#e0f2fe"/>
        <stop offset="48%" stop-color="${SLATE_BLUE}"/>
        <stop offset="100%" stop-color="${SLATE_DEEP}"/>
      </radialGradient>
    </defs>
    <polygon points="16,2.4 20.6,11.4 29.6,16 20.6,20.6 16,29.6 11.4,20.6 2.4,16 11.4,11.4" fill="${BRONZE}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="16" cy="16" r="7.6" fill="url(#${id('a')})" stroke="${INK}" stroke-width="1.9"/>
    <circle cx="16" cy="16" r="2.8" fill="#ffffff" stroke="${INK}" stroke-width="0.9"/>`,

  'status.buffer': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#bae6fd"/>
        <stop offset="50%" stop-color="${SLATE_BLUE}"/>
        <stop offset="100%" stop-color="${SLATE_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M16 2.8 L27.6 8.2 V18.6 C27.6 24 22.4 27.6 16 29.4 C9.6 27.6 4.4 24 4.4 18.6 V8.2 Z" fill="${IRON_DARK}" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M16 6.4 L24.2 10.2 V17.8 C24.2 21.8 20.6 24.4 16 25.8 C11.4 24.4 7.8 21.8 7.8 17.8 V10.2 Z" fill="url(#${id('a')})" stroke="${BRONZE}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M16 10.4 L20.2 16 L16 21.6 L11.8 16 Z" fill="${PARCH}" stroke="${INK}" stroke-width="1.2"/>`,

  'status.archive_seal': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stop-color="#fff8e6"/>
        <stop offset="56%" stop-color="#e8d4aa"/>
        <stop offset="100%" stop-color="#bfa06a"/>
      </linearGradient>
      <linearGradient id="${id('b')}" x1="0" y1="0" x2="1" y2="0.4">
        <stop offset="0%" stop-color="#e9d5ff"/>
        <stop offset="48%" stop-color="${PLUM}"/>
        <stop offset="100%" stop-color="${PLUM_DEEP}"/>
      </linearGradient>
      <radialGradient id="${id('c')}" cx="38%" cy="32%" r="66%">
        <stop offset="0%" stop-color="#ff8596"/>
        <stop offset="52%" stop-color="${CRIMSON}"/>
        <stop offset="100%" stop-color="${CRIMSON_DEEP}"/>
      </radialGradient>
    </defs>
    <path d="M6.2 2.8 H19.6 L25.4 8.6 V28.4 H6.2 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M19.6 2.8 V8.6 H25.4" fill="#d4b882" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M9.8 9.2 H16.8 M9.8 12.8 H14.4" stroke="#7c6343" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M6.2 22.8 L25.4 11.4 V16.2 L6.2 27.2 Z" fill="url(#${id('b')})" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>
    <circle cx="15.8" cy="18" r="6.8" fill="url(#${id('c')})" stroke="${INK}" stroke-width="2"/>
    <circle cx="15.8" cy="18" r="4.7" fill="none" stroke="#fde68a" stroke-width="1.1" opacity="0.78"/>
    <path d="M12.5 18 H19.1" stroke="#fffbeb" stroke-width="2.7" stroke-linecap="round"/>`,

  'status.rift_mouth': () => `
    <g transform="scale(1.333333)">
      <path d="M12 1.5 L13.6 5.4 L21.2 12 L13.6 18.6 L12 22.5 L10.4 18.6 L2.8 12 L10.4 5.4 Z" fill="#090511" stroke="#ff2a6d" stroke-width="1.5" transform="translate(0.6,0)"/>
      <path d="M12 1.5 L13.6 5.4 L21.2 12 L13.6 18.6 L12 22.5 L10.4 18.6 L2.8 12 L10.4 5.4 Z" fill="none" stroke="#67e8f9" stroke-width="1.3" transform="translate(-0.6,0)"/>
      <path d="M5.2 11.4 L8.4 8.2 L12 7 L15.6 8.2 L18.8 11.4 L16 10.6 L14.5 12.6 L12.8 9.6 L12 12.8 L11.2 9.6 L9.5 12.6 L8 10.6 Z" fill="#090511" stroke="#ffffff" stroke-width="0.9"/>
      <path d="M5.2 12.6 L8.4 15.8 L12 17 L15.6 15.8 L18.8 12.6 L16 13.4 L14.5 11.4 L12.8 14.4 L12 11.2 L11.2 14.4 L9.5 11.4 L8 13.4 Z" fill="#090511" stroke="#ffffff" stroke-width="0.9"/>
    </g>`,

  'status.rift_eye': () => `
    <g transform="scale(1.333333)">
      <path d="M12 1.5 L13.2 6.8 L22.2 12 L13.2 17.2 L12 22.5 L10.8 17.2 L1.8 12 L10.8 6.8 Z" fill="#090511" stroke="#ff2a6d" stroke-width="1.5" transform="translate(0.7,0)"/>
      <path d="M12 1.5 L13.2 6.8 L22.2 12 L13.2 17.2 L12 22.5 L10.8 17.2 L1.8 12 L10.8 6.8 Z" fill="none" stroke="#67e8f9" stroke-width="1.3" transform="translate(-0.7,0)"/>
      <polygon points="12,6.4 16.2,12 12,17.6 7.8,12" fill="#67e8f9" stroke="#ffffff" stroke-width="1"/>
      <polygon points="12,7.2 13.6,10.2 11,12 13.3,13.8 12,16.8 10.6,13.8 12.9,12 10.7,10.2" fill="#090511"/>
    </g>`,

  'status.rift_hand': () => `
    <g transform="scale(1.333333)">
      <g transform="translate(0.6,0)" fill="none" stroke="#ff2a6d" stroke-width="1.4" stroke-linejoin="round">
        <path d="M9.6 18.8 L10.4 22.2 L12 20.8 L13.6 22.2 L14.4 18.8 L15.8 14.2 L14 11.6 L10 11.6 L8.2 14.2 Z"/>
        <path d="M8.6 15.8 L4.2 12.8 L3.2 10.2 M9.2 12 L6.4 6.2 L4.8 4.4 M11.6 11.6 L11.4 3.4 L10.2 2 M13.8 12 L16.2 4.8 L15.8 3.2 M15.4 13.8 L19.4 9.2 L19.8 7"/>
      </g>
      <path d="M9.6 18.8 L10.4 22.2 L12 20.8 L13.6 22.2 L14.4 18.8 L15.8 14.2 L14 11.6 L10 11.6 L8.2 14.2 Z" fill="#090511" stroke="#67e8f9" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M8.6 15.8 C6.4 15.2 4.4 13.6 3.6 10.6 C3.2 9.4 2.8 8.8 2.4 8.4 C4.2 8.8 5.4 10 6.2 11.8 L8.6 13.6 Z" fill="#090511" stroke="#ffffff" stroke-width="1.1"/>
      <path d="M9.2 12.2 C7.8 9.2 6.8 6.8 5.4 4.2 C7.2 4.6 8.4 6 9.2 8 L10.6 11.6 Z" fill="#090511" stroke="#ffffff" stroke-width="1.1"/>
      <path d="M11.2 11.6 C10.8 8.2 10.8 5.2 10.2 2.2 C12 2.8 12.8 4.4 13 6.8 L13 11.6 Z" fill="#090511" stroke="#ffffff" stroke-width="1.1"/>
      <path d="M13.6 12 C14.6 9 15.4 6.6 15.8 3.6 C17.2 4.4 17.6 6 17 8.4 L15.2 12.4 Z" fill="#090511" stroke="#ffffff" stroke-width="1.1"/>
      <path d="M15.4 13.8 C17 11.6 18.6 9.8 19.6 7 C20.6 8 20.6 9.6 19.8 11.4 L16.2 15.4 Z" fill="#090511" stroke="#ffffff" stroke-width="1.1"/>
    </g>`,

  'status.generic': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="52%" stop-color="${BRONZE}"/>
        <stop offset="100%" stop-color="${BRONZE_DEEP}"/>
      </linearGradient>
    </defs>
    <polygon points="16,3 27,16 16,29 5,16" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <polygon points="16,8.2 22.2,16 16,23.8 9.8,16" fill="${IRON_DARK}" stroke="${PARCH}" stroke-width="1.1"/>
    <circle cx="16" cy="16" r="2.4" fill="${PARCH}"/>`,

  /* ==================== Intent Icons (5) — Crisp, High-Readability StS Style ==================== */
  'intent.attack': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="48%" stop-color="#dfe8ef"/>
        <stop offset="100%" stop-color="#8b9baa"/>
      </linearGradient>
      <linearGradient id="${id('b')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffe28a"/>
        <stop offset="55%" stop-color="#d98b2b"/>
        <stop offset="100%" stop-color="#7a3e0e"/>
      </linearGradient>
    </defs>
    <!-- Bright metallic sword blade + crisp crimson streak + golden crossguard -->
    <path d="M27.6 4.4 L21.2 4.8 L9.8 16.2 L15.8 22.2 L27.2 10.8 Z" fill="url(#${id('a')})" stroke="#120b0c" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M25.6 6.4 L14.2 17.8" stroke="#f04a42" stroke-width="2.2" stroke-linecap="round" opacity="0.9"/>
    <path d="M24.2 6.8 L12.8 18.2" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.92"/>
    <path d="M8.2 14.2 L17.8 23.8 L15.4 26.2 L11.6 22.4 L7.6 26.4 L5.6 24.4 L9.6 20.4 L5.8 16.6 Z" fill="url(#${id('b')})" stroke="#120b0c" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="13" cy="19" r="1.8" fill="#ff5449" stroke="#120b0c" stroke-width="1"/>`,

  'intent.defend': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#9be4ff"/>
        <stop offset="46%" stop-color="#3ca4e0"/>
        <stop offset="100%" stop-color="#195c94"/>
      </linearGradient>
    </defs>
    <!-- Crisp cerulean heraldic shield with bright specular rim -->
    <path d="M16 2.6 L27.2 6.8 V15.8 C27.2 22.8 22.2 27.2 16 29.6 C9.8 27.2 4.8 22.8 4.8 15.8 V6.8 Z" fill="url(#${id('a')})" stroke="#0f1722" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M16 5.6 L24.2 8.8 V15.6 C24.2 20.8 20.4 24.4 16 26.4 C11.6 24.4 7.8 20.8 7.8 15.6 V8.8 Z" fill="none" stroke="#e4f7ff" stroke-width="1.7" stroke-linejoin="round" opacity="0.88"/>
    <path d="M16 6.2 V25.8" stroke="#ffffff" stroke-width="1.4" opacity="0.48"/>`,

  'intent.buff': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stop-color="#e38819"/>
        <stop offset="52%" stop-color="#ffca42"/>
        <stop offset="100%" stop-color="#fff6bd"/>
      </linearGradient>
    </defs>
    <!-- Bright warm-gold upward power-up chevron + starburst -->
    <path d="M16 2.6 L28.2 15.6 H21.2 V28.8 H10.8 V15.6 H3.8 Z" fill="url(#${id('a')})" stroke="#1c1106" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M16 6.8 L23 14.4 H18.2 V26 H13.8 V14.4 H9 Z" fill="none" stroke="#fffbe0" stroke-width="1.4" opacity="0.85"/>`,

  'intent.debuff': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e9a6ff"/>
        <stop offset="48%" stop-color="#b44ce6"/>
        <stop offset="100%" stop-color="#601d8a"/>
      </linearGradient>
    </defs>
    <!-- Clear vibrant amethyst-violet hex arrow / curse sigil -->
    <path d="M16 29.4 L3.8 16.4 H10.8 V3.2 H21.2 V16.4 H28.2 Z" fill="url(#${id('a')})" stroke="#190924" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M16 24.8 L9.2 17.6 H13.8 V6.4 H18.2 V17.6 H22.8 Z" fill="none" stroke="#f7dcff" stroke-width="1.3" opacity="0.82"/>
    <circle cx="16" cy="12.5" r="2.6" fill="#9ef05b" stroke="#190924" stroke-width="1.3"/>`,

  'intent.unknown': (id) => `
    <defs>
      <radialGradient id="${id('a')}" cx="38%" cy="30%" r="68%">
        <stop offset="0%" stop-color="#fff4bf"/>
        <stop offset="55%" stop-color="#e8b443"/>
        <stop offset="100%" stop-color="#8c5a14"/>
      </radialGradient>
    </defs>
    <circle cx="16" cy="16" r="12.4" fill="url(#${id('a')})" stroke="#170f08" stroke-width="2.4"/>
    <circle cx="16" cy="16" r="9.4" fill="#2b211a" stroke="#ffe49e" stroke-width="1.2"/>
    <path d="M12.2 12.2 C12.2 9.4 19.8 9.2 19.8 12.8 C19.8 15.2 16 15.8 16 18.6" fill="none" stroke="#fff4cc" stroke-width="2.9" stroke-linecap="round"/>
    <circle cx="16" cy="22.8" r="1.9" fill="#fff4cc"/>`,

  /* ==================== Legacy Resources & UI Icons (9) ==================== */
  'ui.hp': (id) => ICON_BUILDERS['topbar.hp'](id),
  'ui.gold': (id) => ICON_BUILDERS['topbar.gold'](id),
  'ui.deck': (id) => ICON_BUILDERS['topbar.deck'](id),
  'ui.settings': (id) => ICON_BUILDERS['topbar.settings'](id),

  'ui.energy': (id) => `
    <defs>
      <radialGradient id="${id('a')}" cx="38%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="52%" stop-color="${OCHRE}"/>
        <stop offset="100%" stop-color="${OCHRE_DEEP}"/>
      </radialGradient>
    </defs>
    <circle cx="16" cy="16" r="12.2" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1"/>
    <path d="M18 5.8 L9.8 17.6 H15.4 L13.8 26.2 L22.2 14.4 H16.6 Z" fill="#ffffff" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`,

  'ui.relic': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="48%" stop-color="${BRONZE}"/>
        <stop offset="100%" stop-color="${BRONZE_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M10.4 4.6 H21.6 L20.4 13.8 C20 17.4 18.2 19.6 16 19.6 C13.8 19.6 12 17.4 11.6 13.8 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M10.4 7.4 C6.2 7.4 5.8 12.8 11.4 13.4 M21.6 7.4 C25.8 7.4 26.2 12.8 20.6 13.4" fill="none" stroke="${BRONZE}" stroke-width="2.1" stroke-linecap="round"/>
    <rect x="14.2" y="19.6" width="3.6" height="4.4" fill="${BRONZE}" stroke="${INK}" stroke-width="1.6"/>
    <path d="M9.6 24 H22.4 L24.2 27.6 H7.8 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
    <circle cx="16" cy="11.2" r="2.2" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.1"/>`,

  'ui.potion': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#bae6fd"/>
        <stop offset="48%" stop-color="${SLATE_BLUE}"/>
        <stop offset="100%" stop-color="${SLATE_DEEP}"/>
      </linearGradient>
    </defs>
    <rect x="12.2" y="3" width="7.6" height="4" rx="1.2" fill="${BRONZE}" stroke="${INK}" stroke-width="1.9"/>
    <path d="M13 7 V11.4 A9.2 9.2 0 1 0 19 11.4 V7 Z" fill="#1e293b" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M8.8 18.8 A7.2 7.2 0 1 0 23.2 18.8 C21 17.6 18.2 20 16 18.8 C13.8 17.6 11 19.8 8.8 18.8 Z" fill="url(#${id('a')})"/>
    <circle cx="13.4" cy="22.4" r="1.5" fill="#ffffff" opacity="0.88"/>`,

  'ui.enchant': (id) => `
    <defs>
      <radialGradient id="${id('a')}" cx="42%" cy="38%" r="64%">
        <stop offset="0%" stop-color="#ff8fa3"/>
        <stop offset="52%" stop-color="${CRIMSON}"/>
        <stop offset="100%" stop-color="${CRIMSON_DEEP}"/>
      </radialGradient>
    </defs>
    <path d="M16 2.8 L20 6.2 L25.2 6.8 L25.8 12 L29.2 16 L25.8 20 L25.2 25.2 L20 25.8 L16 29.2 L12 25.8 L6.8 25.2 L6.2 20 L2.8 16 L6.2 12 L6.8 6.8 L12 6.2 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="16" cy="16" r="7.4" fill="none" stroke="#fef08a" stroke-width="1.5"/>
    <polygon points="16,9.8 18.1,13.9 22.2,16 18.1,18.1 16,22.2 13.9,18.1 9.8,16 13.9,13.9" fill="${PARCH}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>`,

  'ui.boss': (id) => ICON_BUILDERS['map.boss'](id),

  /* ==================== Topbar Icons (10) — High-Contrast Modern Vector Style ==================== */
  'topbar.hp': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ff5c72"/>
        <stop offset="55%" stop-color="#f04a58"/>
        <stop offset="100%" stop-color="#dc2638"/>
      </linearGradient>
    </defs>
    <path d="M16 27.6 C16 27.6 3.8 19.8 3.8 11.8 A6.4 6.4 0 0 1 16 8.9 A6.4 6.4 0 0 1 28.2 11.8 C28.2 19.8 16 27.6 16 27.6 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M7.6 11.4 C8.2 8.7 10.3 7.3 12.6 7.5" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.88"/>
    <circle cx="9.6" cy="13.8" r="1.1" fill="#ffffff" opacity="0.65"/>`,

  'topbar.gold': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="50%" stop-color="#fbbf24"/>
        <stop offset="100%" stop-color="#f59e0b"/>
      </linearGradient>
      <linearGradient id="${id('b')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f59e0b"/>
        <stop offset="100%" stop-color="#d97706"/>
      </linearGradient>
    </defs>
    <ellipse cx="12.2" cy="21.6" rx="7.6" ry="3.2" fill="url(#${id('b')})" stroke="${INK}" stroke-width="1.9"/>
    <ellipse cx="12.2" cy="18.2" rx="7.6" ry="3.2" fill="url(#${id('a')})" stroke="${INK}" stroke-width="1.9"/>
    <ellipse cx="12.2" cy="14.8" rx="7.6" ry="3.2" fill="url(#${id('a')})" stroke="${INK}" stroke-width="1.9"/>
    <circle cx="20.6" cy="17.6" r="7.1" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2"/>
    <circle cx="20.6" cy="17.6" r="4.6" fill="none" stroke="#fffbeb" stroke-width="1.1" opacity="0.85"/>
    <path d="M20.6 14.1 L22.7 17.6 L20.6 21.1 L18.5 17.6 Z" fill="#fef9c3" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>`,

  'topbar.map': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#fde68a"/>
        <stop offset="50%" stop-color="#f8fafc"/>
        <stop offset="100%" stop-color="#e2e8f0"/>
      </linearGradient>
    </defs>
    <path d="M4.2 7.2 L11.8 4.8 L20.2 7.8 L27.8 5 V24.2 L20.2 27 L11.8 24 L4.2 26.8 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M11.8 4.8 V24 M20.2 7.8 V27" stroke="#64748b" stroke-width="1.4" opacity="0.8"/>
    <path d="M7.8 19.2 C9.6 14.2 13.8 17 16 14.4 C18.4 11.6 21.4 15.2 23.6 12" fill="none" stroke="#0284c7" stroke-width="2.1" stroke-dasharray="2.4 2" stroke-linecap="round"/>
    <circle cx="23.6" cy="11.8" r="2.2" fill="${CRIMSON}" stroke="${INK}" stroke-width="1"/>`,

  'topbar.deck': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#64748b"/>
        <stop offset="100%" stop-color="#334155"/>
      </linearGradient>
      <linearGradient id="${id('b')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="100%" stop-color="#e2e8f0"/>
      </linearGradient>
    </defs>
    <rect x="4.4" y="7.4" width="16.2" height="20" rx="2.4" transform="rotate(-9 12.5 17.4)" fill="url(#${id('a')})" stroke="${INK}" stroke-width="1.9"/>
    <rect x="10.4" y="4.6" width="16.8" height="21.4" rx="2.4" transform="rotate(5 18.8 15.3)" fill="url(#${id('b')})" stroke="${INK}" stroke-width="2"/>
    <rect x="12.6" y="7.2" width="12.4" height="16.2" rx="1.2" transform="rotate(5 18.8 15.3)" fill="none" stroke="${BRONZE}" stroke-width="1.3" opacity="0.9"/>
    <path d="M18.9 11.2 L22.2 15.3 L18.3 19.3 L15 15.2 Z" fill="${BRONZE}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="18.6" cy="15.3" r="1.4" fill="${CRIMSON}"/>`,

  'topbar.sound_on': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="55%" stop-color="#e6edf5"/>
        <stop offset="100%" stop-color="#94a3b8"/>
      </linearGradient>
    </defs>
    <path d="M4.8 12.8 H10 L18.4 6.6 V25.4 L10 19.2 H4.8 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M21.8 11.4 A6.5 6.5 0 0 1 21.8 20.6" fill="none" stroke="#38bdf8" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M25.2 8.2 A10.6 10.6 0 0 1 25.2 23.8" fill="none" stroke="#e6edf5" stroke-width="2" stroke-linecap="round"/>`,

  'topbar.sound_off': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e6edf5"/>
        <stop offset="100%" stop-color="#94a3b8"/>
      </linearGradient>
    </defs>
    <path d="M4.8 12.8 H10 L18.4 6.6 V25.4 L10 19.2 H4.8 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round" opacity="0.88"/>
    <path d="M21.4 12.2 L27.6 19.8 M27.6 12.2 L21.4 19.8" stroke="#ff5c72" stroke-width="2.8" stroke-linecap="round"/>`,

  'topbar.fullscreen': () => `
    <path d="M5 12.4 V5 H12.4 M19.6 5 H27 V12.4 M27 19.6 V27 H19.6 M12.4 27 H5 V19.6" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M5 12.4 V5 H12.4 M19.6 5 H27 V12.4 M27 19.6 V27 H19.6 M12.4 27 H5 V19.6" fill="none" stroke="#e6edf5" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="11.2" y="11.2" width="9.6" height="9.6" rx="1.2" fill="none" stroke="#94a3b8" stroke-width="1.5"/>`,

  'topbar.settings': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="50%" stop-color="#cbd5e1"/>
        <stop offset="100%" stop-color="#94a3b8"/>
      </linearGradient>
    </defs>
    <path d="M14 2.6 H18 L19 6.2 L22.2 7.5 L25.4 5.6 L28.2 8.4 L26.3 11.6 L27.6 14.8 L29.6 15.6 V19.6 L27.6 20.4 L26.3 23.6 L28.2 26.8 L25.4 29.6 L22.2 27.7 L19 29 L18 30.8 H14 L13 29 L9.8 27.7 L6.6 29.6 L3.8 26.8 L5.7 23.6 L4.4 20.4 L2.4 19.6 V15.6 L4.4 14.8 L5.7 11.6 L3.8 8.4 L6.6 5.6 L9.8 7.5 L13 6.2 Z" transform="scale(0.86) translate(2.6,1.8)" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <circle cx="16" cy="16" r="5.6" fill="#1e293b" stroke="${INK}" stroke-width="1.6"/>
    <circle cx="16" cy="16" r="2.8" fill="#e6edf5"/>`,

  'topbar.floor': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="55%" stop-color="#cbd5e1"/>
        <stop offset="100%" stop-color="#94a3b8"/>
      </linearGradient>
    </defs>
    <path d="M4.5 27.2 V21.4 H10.8 V15.6 H17.2 V9.8 H23.6 V4.6 H27.8 V27.2 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M4.5 21.4 H10.8 M10.8 15.6 H17.2 M17.2 9.8 H23.6 M23.6 4.6 H27.8" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.9"/>
    <path d="M10.8 21.4 H27.2 M17.2 15.6 H27.2 M23.6 9.8 H27.2" stroke="#475569" stroke-width="1.1" opacity="0.55"/>`,

  'topbar.timer': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#bae6fd"/>
        <stop offset="55%" stop-color="#38bdf8"/>
        <stop offset="100%" stop-color="#0284c7"/>
      </linearGradient>
      <linearGradient id="${id('b')}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#e2e8f0"/>
        <stop offset="50%" stop-color="#fef08a"/>
        <stop offset="100%" stop-color="#cbd5e1"/>
      </linearGradient>
    </defs>
    <path d="M9.6 5.8 C9.6 12.6 14.4 14.2 16 16 C14.4 17.8 9.6 19.4 9.6 26.2 H22.4 C22.4 19.4 17.6 17.8 16 16 C17.6 14.2 22.4 12.6 22.4 5.8 Z" fill="#1e293b" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M11.6 7.8 H20.4 C20 11.4 17.4 13.4 16 14.6 C14.6 13.4 12 11.4 11.6 7.8 Z" fill="url(#${id('a')})"/>
    <path d="M11.6 24.8 C12.4 22.2 14.6 21 16 20 C17.4 21 19.6 22.2 20.4 24.8 Z" fill="${OCHRE}"/>
    <path d="M16 15.6 V20.2" stroke="#bae6fd" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M7.6 4.4 H24.4 M7.6 27.6 H24.4" stroke="url(#${id('b')})" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M7.6 4.4 H24.4 M7.6 27.6 H24.4" stroke="${INK}" stroke-width="0.9" stroke-linecap="round"/>`,

  /* ==================== Map Node Icons (7) ==================== */
  'map.enemy': () => `
    <path d="M6.4 6.2 L25.6 25.4 M25.6 6.2 L6.4 25.4" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <path d="M6.4 6.2 L25.6 25.4 M25.6 6.2 L6.4 25.4" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>
    <path d="M16 7.6 C10.8 7.6 8.2 11.2 8.2 15.6 C8.2 18.2 9.8 20 11.6 20.6 V24.2 H20.4 V20.6 C22.2 20 23.8 18.2 23.8 15.6 C23.8 11.2 21.2 7.6 16 7.6 Z" fill="${PARCH}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="12.8" cy="15.4" rx="2.1" ry="2.4" fill="${INK}"/>
    <ellipse cx="19.2" cy="15.4" rx="2.1" ry="2.4" fill="${INK}"/>
    <path d="M14.8 19 L16 17.2 L17.2 19 Z" fill="${INK}"/>
    <path d="M13.6 21.2 V23.8 M16 21.2 V23.8 M18.4 21.2 V23.8" stroke="${INK}" stroke-width="1.4"/>`,

  'map.elite': () => `
    <path d="M8.6 11.6 C4.4 9.6 3.8 5.2 6.8 3.2 C7.8 6.4 10 8.2 12.2 9.2 Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M23.4 11.6 C27.6 9.6 28.2 5.2 25.2 3.2 C24.2 6.4 22 8.2 19.8 9.2 Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M16 7.4 C10.2 7.4 7.4 11.6 7.4 16.4 C7.4 19.6 9.2 21.4 11.2 22.2 V26.8 H20.8 V22.2 C22.8 21.4 24.6 19.6 24.6 16.4 C24.6 11.6 21.8 7.4 16 7.4 Z" fill="${PARCH}" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M9.6 14 L14.4 16.2 L12.2 18.8 L9.8 17 Z" fill="${INK}"/>
    <path d="M22.4 14 L17.6 16.2 L19.8 18.8 L22.2 17 Z" fill="${INK}"/>
    <circle cx="12.2" cy="16.2" r="1.2" fill="#ff5c72"/>
    <circle cx="19.8" cy="16.2" r="1.2" fill="#ff5c72"/>
    <path d="M13 23.2 V26.2 M16 23.2 V26.2 M19 23.2 V26.2" stroke="${INK}" stroke-width="1.5"/>`,

  'map.rest': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="48%" stop-color="#fb923c"/>
        <stop offset="100%" stop-color="#ef4444"/>
      </linearGradient>
    </defs>
    <path d="M5.4 26.8 L26.6 22.4 M5.4 22.4 L26.6 26.8" stroke="${INK}" stroke-width="4.4" stroke-linecap="round"/>
    <path d="M5.4 26.8 L26.6 22.4 M5.4 22.4 L26.6 26.8" stroke="#d97706" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M16 3.8 C20.2 9 23 12.2 23 16.4 A7 7 0 0 1 9 16.4 C9 12.2 11.8 9 16 3.8 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M16 11 C17.9 13.6 18.8 15.2 18.8 16.8 A2.8 2.8 0 0 1 13.2 16.8 C13.2 15.2 14.1 13.6 16 11 Z" fill="#fffbeb"/>`,

  'map.shop': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="52%" stop-color="#f5b942"/>
        <stop offset="100%" stop-color="#d97706"/>
      </linearGradient>
    </defs>
    <path d="M11.6 5.2 L16 7.4 L20.4 5.2 L18.6 10.6 H13.4 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M13 10.6 C8.4 12.6 6.2 17.8 6.8 22.6 C7.2 25.8 10.4 27.6 16 27.6 C21.6 27.6 24.8 25.8 25.2 22.6 C25.8 17.8 23.6 12.6 19 10.6 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M11.4 10.8 H20.6" stroke="#b45309" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="16" cy="19.6" r="4.6" fill="#fffbeb" stroke="${INK}" stroke-width="1.6"/>
    <path d="M16 16.8 L18 19.6 L16 22.4 L14 19.6 Z" fill="#f59e0b" stroke="${INK}" stroke-width="0.9" stroke-linejoin="round"/>`,

  'map.event': () => `
    <path d="M10.4 10.2 C10.4 4.8 21.8 4.4 21.8 10.6 C21.8 14.8 16 15.8 16 20.6" fill="none" stroke="${INK}" stroke-width="6.8" stroke-linecap="round"/>
    <path d="M10.4 10.2 C10.4 4.8 21.8 4.4 21.8 10.6 C21.8 14.8 16 15.8 16 20.6" fill="none" stroke="#fef08a" stroke-width="3.6" stroke-linecap="round"/>
    <circle cx="16" cy="26.2" r="3.4" fill="#fef08a" stroke="${INK}" stroke-width="2"/>`,

  'map.chest': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f59e0b"/>
        <stop offset="100%" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${id('b')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="100%" stop-color="#f5b942"/>
      </linearGradient>
    </defs>
    <path d="M5.2 14.4 V11 C5.2 7.8 8.2 5.8 16 5.8 C23.8 5.8 26.8 7.8 26.8 11 V14.4 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <rect x="5.2" y="14.4" width="21.6" height="12.2" rx="1.6" fill="#d97706" stroke="${INK}" stroke-width="2"/>
    <path d="M9.6 6.4 V26.6 M22.4 6.4 V26.6" stroke="#e2e8f0" stroke-width="2.4"/>
    <path d="M5.2 14.4 H26.8" stroke="url(#${id('b')})" stroke-width="2.4"/>
    <rect x="13.6" y="13" width="4.8" height="6" rx="1" fill="url(#${id('b')})" stroke="${INK}" stroke-width="1.6"/>
    <circle cx="16" cy="16" r="1" fill="${INK}"/>`,

  'map.boss': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="65%" stop-color="${PARCH_DARK}"/>
        <stop offset="100%" stop-color="#94a3b8"/>
      </linearGradient>
      <linearGradient id="${id('b')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="100%" stop-color="${BRONZE}"/>
      </linearGradient>
    </defs>
    <path d="M7.2 10.8 L9.2 3.8 L13.4 8.2 L16 3.2 L18.6 8.2 L22.8 3.8 L24.8 10.8 Z" fill="url(#${id('b')})" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M16 9.8 C9.4 9.8 5.8 13.8 5.8 19 C5.8 22 7.6 24 10.2 24.8 V28.4 H21.8 V24.8 C24.4 24 26.2 22 26.2 19 C26.2 13.8 22.6 9.8 16 9.8 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <circle cx="12" cy="18.2" r="2.9" fill="${INK}"/>
    <circle cx="20" cy="18.2" r="2.9" fill="${INK}"/>
    <circle cx="12" cy="18.2" r="1.4" fill="#ff5c72"/>
    <circle cx="20" cy="18.2" r="1.4" fill="#ff5c72"/>
    <path d="M14.6 21.8 L16 19.6 L17.4 21.8 Z" fill="${INK}"/>
    <path d="M12.8 25 V27.8 M16 25 V27.8 M19.2 25 V27.8" stroke="${INK}" stroke-width="1.6"/>`,

  /* ==================== Special Combat Rune (1) ==================== */
  'fx.ember_sigil': (id) => `
    <defs>
      <radialGradient id="${id('a')}" cx="50%" cy="46%" r="54%">
        <stop offset="0%" stop-color="#ff7a8a"/>
        <stop offset="58%" stop-color="${CRIMSON_DEEP}"/>
        <stop offset="100%" stop-color="${IRON_DARK}"/>
      </radialGradient>
    </defs>
    <circle cx="16" cy="16" r="12.2" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1"/>
    <circle cx="16" cy="16" r="9.2" fill="none" stroke="${BRONZE}" stroke-width="1.4" opacity="0.9"/>
    <path d="M16 6.2 L20.6 14 L25.2 16 L18.2 25.8 L16 22.2 L13.8 25.8 L6.8 16 L11.4 14 Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <polygon points="16,10.8 18.8,16 16,20.2 13.2,16" fill="#fef08a" stroke="${INK}" stroke-width="1"/>`,

  /* ==================== Starter Hero Relics (4 Dedicated) ==================== */
  'relic.ip': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fbbf24"/>
        <stop offset="52%" stop-color="#d97706"/>
        <stop offset="100%" stop-color="#92400e"/>
      </linearGradient>
    </defs>
    <polygon points="16,2.8 27,8.4 27,23.6 16,29.2 5,23.6 5,8.4" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M16 4.4 V27.6" stroke="${INK}" stroke-width="2"/>
    <path d="M9.6 11.6 H13.8 M9.6 16 H13.8 M9.6 20.4 H13.8 M18.2 11.6 H22.4 M18.2 16 H22.4 M18.2 20.4 H22.4" stroke="#fffbeb" stroke-width="2" stroke-linecap="round"/>
    <circle cx="16" cy="16" r="3.2" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.4"/>`,

  'relic.ede': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e9d5ff"/>
        <stop offset="50%" stop-color="${PLUM}"/>
        <stop offset="100%" stop-color="${PLUM_DEEP}"/>
      </linearGradient>
    </defs>
    <path d="M16 2.8 L27.6 8.2 L24.8 22 L16 29.2 L7.2 22 L4.4 8.2 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M16 7.4 L22.6 10.6 L20.8 19.6 L16 24.2 L11.2 19.6 L9.4 10.6 Z" fill="${IRON_DARK}" stroke="#fef08a" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M16 10.8 V20.8 M12.2 15.6 H19.8" stroke="${PARCH}" stroke-width="2.2" stroke-linecap="round"/>`,

  'relic.fips': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#bae6fd"/>
        <stop offset="50%" stop-color="${SLATE_BLUE}"/>
        <stop offset="100%" stop-color="${SLATE_DEEP}"/>
      </linearGradient>
    </defs>
    <rect x="4.6" y="4.6" width="22.8" height="22.8" rx="3.4" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2.1"/>
    <path d="M10.4 4.6 V27.4 M16 4.6 V27.4 M21.6 4.6 V27.4 M4.6 10.4 H27.4 M4.6 16 H27.4 M4.6 21.6 H27.4" stroke="#ffffff" stroke-width="1.2" opacity="0.55"/>
    <polygon points="16,9.4 22.6,16 16,22.6 9.4,16" fill="${BRONZE}" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>
    <circle cx="16" cy="16" r="2.3" fill="#ffffff"/>`,

  'relic.postmark': (id) => `
    <defs>
      <linearGradient id="${id('a')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="52%" stop-color="${BRONZE}"/>
        <stop offset="100%" stop-color="${BRONZE_DEEP}"/>
      </linearGradient>
    </defs>
    <circle cx="10.8" cy="16" r="6.6" fill="url(#${id('a')})" stroke="${INK}" stroke-width="2"/>
    <circle cx="10.8" cy="16" r="2.5" fill="${IRON_DARK}" stroke="${INK}" stroke-width="1.3"/>
    <path d="M17.2 14.2 H28.4 V17.6 H25.4 V21.4 H22.4 V17.6 H20 V20.2 H17.2 Z" fill="url(#${id('a')})" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>`,

  /* ==================== Common / Uncommon / Rare / Shop / Event Relic Icons (36+) ==================== */
  'relic.wax_seal': () => `
    <circle cx="16" cy="16" r="11.6" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.1"/>
    <circle cx="16" cy="16" r="7.8" fill="${CRIMSON_DEEP}" stroke="#fef08a" stroke-width="1.3"/>
    <path d="M16 10.6 L19.6 16 L16 21.4 L12.4 16 Z" fill="${PARCH}" stroke="${INK}" stroke-width="1.3"/>`,

  'relic.quill': () => `
    <path d="M26.2 4.6 C19.4 5.2 13 9.8 10 17.8 L7 26.8 L9.8 27.6 L13.4 20.6 C20.4 18.8 25.4 12.6 26.2 4.6 Z" fill="${PARCH}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M7.8 26.4 L22 9.2" stroke="${SLATE_DEEP}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M13.6 14.4 L18.2 14.6 M15.6 11.4 L20.4 11.8" stroke="${BRONZE}" stroke-width="1.4" stroke-linecap="round"/>`,

  'relic.clock': () => `
    <circle cx="16" cy="16.8" r="11.2" fill="${BRONZE}" stroke="${INK}" stroke-width="2"/>
    <circle cx="16" cy="16.8" r="8.4" fill="${PARCH}" stroke="${INK}" stroke-width="1.6"/>
    <path d="M16 10.8 V16.8 L20.2 19" fill="none" stroke="${INK}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M12.8 4.4 H19.2" stroke="${OCHRE}" stroke-width="2.8" stroke-linecap="round"/>`,

  'relic.disk': () => `
    <rect x="5" y="4.6" width="22" height="22.8" rx="2.6" fill="#64748b" stroke="${INK}" stroke-width="2.1"/>
    <rect x="9.6" y="4.8" width="12.8" height="7.6" fill="#e2e8f0" stroke="${INK}" stroke-width="1.6"/>
    <rect x="16.8" y="6.6" width="3" height="4" fill="${INK}"/>
    <rect x="8.6" y="16.2" width="14.8" height="9" rx="1.2" fill="${PARCH}" stroke="${INK}" stroke-width="1.4"/>`,

  'relic.cert': () => `
    <rect x="6" y="4.6" width="20" height="22.8" rx="1.8" fill="${PARCH}" stroke="${INK}" stroke-width="2"/>
    <path d="M10 10.2 H22 M10 14.2 H20 M10 18.2 H16" stroke="#475569" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="20.2" cy="21" r="4" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.6"/>
    <path d="M18.6 24.4 L17.6 29.2 L20.2 27.6 L22.8 29.2 L21.8 24.4" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`,

  'relic.chain': () => `
    <ellipse cx="12.2" cy="19.6" rx="6.6" ry="4.4" transform="rotate(-42 12.2 19.6)" fill="none" stroke="${INK}" stroke-width="5.2"/>
    <ellipse cx="12.2" cy="19.6" rx="6.6" ry="4.4" transform="rotate(-42 12.2 19.6)" fill="none" stroke="${BRONZE}" stroke-width="2.6"/>
    <ellipse cx="19.8" cy="12.4" rx="6.6" ry="4.4" transform="rotate(-42 19.8 12.4)" fill="none" stroke="${INK}" stroke-width="5.2"/>
    <ellipse cx="19.8" cy="12.4" rx="6.6" ry="4.4" transform="rotate(-42 19.8 12.4)" fill="none" stroke="#e2e8f0" stroke-width="2.6"/>`,

  'relic.salt': () => `
    <rect x="10.2" y="5" width="11.6" height="4.8" rx="1.4" fill="${BRONZE}" stroke="${INK}" stroke-width="2"/>
    <path d="M10.4 9.8 L8.4 25.4 C8.2 27 9.6 27.8 11.4 27.8 H20.6 C22.4 27.8 23.8 27 23.6 25.4 L21.6 9.8 Z" fill="${PARCH}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M9.6 18.2 H22.4" stroke="${SLATE_BLUE}" stroke-width="1.5" stroke-dasharray="2 2"/>
    <circle cx="13.8" cy="22.4" r="1.2" fill="${IRON}"/>
    <circle cx="18.2" cy="21.6" r="1.2" fill="${IRON}"/>`,

  'relic.die': () => `
    <rect x="5.4" y="5.4" width="21.2" height="21.2" rx="4.2" fill="${PARCH}" stroke="${INK}" stroke-width="2.1"/>
    <circle cx="11.2" cy="11.2" r="2.1" fill="${INK}"/>
    <circle cx="20.8" cy="11.2" r="2.1" fill="${INK}"/>
    <circle cx="16" cy="16" r="2.3" fill="${CRIMSON}"/>
    <circle cx="11.2" cy="20.8" r="2.1" fill="${INK}"/>
    <circle cx="20.8" cy="20.8" r="2.1" fill="${INK}"/>`,

  'relic.badge': () => `
    <path d="M16 3.2 L26 7.4 V16.2 C26 22.4 21.4 26.8 16 29 C10.6 26.8 6 22.4 6 16.2 V7.4 Z" fill="${SLATE_BLUE}" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M10.8 15.8 L14.4 19.6 L21.6 11.8" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,

  'relic.stone': () => `
    <polygon points="7,10 15,4.2 24.4,7.6 27.6,17.4 22.4,27 10.6,27.6 4.6,20.2" fill="#94a3b8" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M15 4.2 L16.2 14.6 L27.6 17.4 M16.2 14.6 L10.6 27.6" fill="none" stroke="${INK}" stroke-width="1.7"/>
    <path d="M9.6 11.8 L13.8 8.6" stroke="#ffffff" stroke-width="1.7" stroke-linecap="round" opacity="0.85"/>`,

  'relic.blade': () => `
    <path d="M24.8 4.4 L19.4 5.2 L10.8 15.4 L15.2 19.8 L25.4 11.2 Z" fill="#e2e8f0" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M8.8 14.4 L16.8 22.4 M11.8 19.2 L7 24.6 L8.6 26.2 L13.4 20.8" stroke="${BRONZE}" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M8.8 14.4 L16.8 22.4" stroke="${INK}" stroke-width="0.9"/>`,

  'relic.pouch': (id) => ICON_BUILDERS['map.shop'](id),

  'relic.scales': () => `
    <path d="M16 5.2 V26.8 M9.6 26.8 H22.4 M6.4 10.2 H25.6" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M6.4 10.2 H25.6 M16 5.2 V26.8" stroke="${BRONZE}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M4.2 18.2 L6.4 10.8 L8.6 18.2 Z M23.4 18.2 L25.6 10.8 L27.8 18.2 Z" fill="${PARCH}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="16" cy="5.2" r="2.2" fill="${BRONZE}" stroke="${INK}" stroke-width="1.4"/>`,

  'relic.chest_box': (id) => ICON_BUILDERS['map.chest'](id),

  'relic.thorns': (id) => ICON_BUILDERS['status.thorns'](id),

  'relic.ring': () => `
    <circle cx="16" cy="18.2" r="9.4" fill="none" stroke="${INK}" stroke-width="5.2"/>
    <circle cx="16" cy="18.2" r="9.4" fill="none" stroke="${BRONZE}" stroke-width="2.8"/>
    <polygon points="16,4.2 20.4,8.6 16,12.8 11.6,8.6" fill="${SLATE_BLUE}" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>`,

  'relic.scroll': () => `
    <path d="M7.6 6.4 H24.4 V25.6 H7.6 Z" fill="${PARCH}" stroke="${INK}" stroke-width="2"/>
    <rect x="5.4" y="4.8" width="21.2" height="3.8" rx="1.8" fill="${BRONZE}" stroke="${INK}" stroke-width="1.8"/>
    <rect x="5.4" y="23.4" width="21.2" height="3.8" rx="1.8" fill="${BRONZE}" stroke="${INK}" stroke-width="1.8"/>
    <path d="M11 12.2 H21 M11 16 H21 M11 19.6 H17.4" stroke="#334155" stroke-width="1.8" stroke-linecap="round"/>`,

  'relic.frost': () => `
    <path d="M16 3.6 V28.4 M5.2 9.8 L26.8 22.2 M26.8 9.8 L5.2 22.2" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M16 3.6 V28.4 M5.2 9.8 L26.8 22.2 M26.8 9.8 L5.2 22.2" stroke="${SLATE_BLUE}" stroke-width="2.2" stroke-linecap="round"/>
    <polygon points="16,12 19.6,16 16,20 12.4,16" fill="#ffffff" stroke="${INK}" stroke-width="1.5"/>`,

  'relic.gear': (id) => ICON_BUILDERS['topbar.settings'](id),

  'relic.compass': () => `
    <circle cx="16" cy="16" r="11.6" fill="${BRONZE}" stroke="${INK}" stroke-width="2.1"/>
    <circle cx="16" cy="16" r="8.6" fill="${PARCH}" stroke="${INK}" stroke-width="1.5"/>
    <polygon points="16,7.6 18.8,16 16,24.4 13.2,16" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="16" cy="16" r="1.8" fill="${INK}"/>`,

  'relic.urn': () => `
    <rect x="11.8" y="3.8" width="8.4" height="3.2" rx="1.2" fill="${BRONZE}" stroke="${INK}" stroke-width="1.8"/>
    <path d="M12.6 7 C12.6 10.2 7.2 12.2 7.6 18.8 C7.8 24.4 11.2 27.6 16 27.6 C20.8 27.6 24.2 24.4 24.4 18.8 C24.8 12.2 19.4 10.2 19.4 7 Z" fill="#e2e8f0" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M8.6 18.6 H23.4" stroke="${BRONZE}" stroke-width="2.4"/>`,

  'relic.vial': (id) => ICON_BUILDERS['status.poison'](id),

  'relic.anchor': () => `
    <circle cx="16" cy="7.2" r="2.8" fill="none" stroke="${INK}" stroke-width="3.4"/>
    <circle cx="16" cy="7.2" r="2.8" fill="none" stroke="${BRONZE}" stroke-width="1.5"/>
    <path d="M16 10 V26.6 M10.6 13.6 H21.4 M7.4 20.2 C8.2 25.4 12.6 27 16 27 C19.4 27 23.8 25.4 24.6 20.2" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M16 10 V26.6 M10.6 13.6 H21.4 M7.4 20.2 C8.2 25.4 12.6 27 16 27 C19.4 27 23.8 25.4 24.6 20.2" fill="none" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round"/>`,

  'relic.eye': () => `
    <path d="M3.2 16 C7 9.4 11.4 7.2 16 7.2 C20.6 7.2 25 9.4 28.8 16 C25 22.6 20.6 24.8 16 24.8 C11.4 24.8 7 22.6 3.2 16 Z" fill="${PARCH}" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <circle cx="16" cy="16" r="5.2" fill="${SLATE_BLUE}" stroke="${INK}" stroke-width="1.8"/>
    <circle cx="16" cy="16" r="2.3" fill="${INK}"/>
    <circle cx="14.5" cy="14.5" r="1.2" fill="#ffffff"/>`,

  'relic.crown': () => `
    <path d="M4.6 23.4 L6.4 9.6 L12.2 15.2 L16 6.8 L19.8 15.2 L25.6 9.6 L27.4 23.4 Z" fill="#fbbf24" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <rect x="4.6" y="22.8" width="22.8" height="4.2" rx="1.2" fill="#d97706" stroke="${INK}" stroke-width="1.9"/>
    <circle cx="16" cy="18.6" r="2.2" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.1"/>`,

  'relic.mask': () => `
    <path d="M6.4 6.8 H25.6 V17 C25.6 23 20.8 27.2 16 28.6 C11.2 27.2 6.4 23 6.4 17 Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M10.4 13.8 L14.4 15.4 L10.6 17.2 Z M21.6 13.8 L17.6 15.4 L21.4 17.2 Z" fill="${INK}"/>
    <path d="M12.6 21.8 C14.6 23.4 17.4 23.4 19.4 21.8" fill="none" stroke="${PARCH}" stroke-width="2.1" stroke-linecap="round"/>`,

  'relic.book': () => `
    <path d="M6.4 5.2 H24.4 V26.8 H6.4 Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M9.6 5.2 V26.8" stroke="${INK}" stroke-width="1.9"/>
    <path d="M13 11.4 H21.2 M13 15.8 H21.2 M13 20 H18.2" stroke="#fef08a" stroke-width="1.9" stroke-linecap="round"/>
    <rect x="5.4" y="23.6" width="18" height="3.2" fill="${PARCH}" stroke="${INK}" stroke-width="1.5"/>`,

  'relic.lantern': () => `
    <path d="M12 4.8 H20 M16 4.8 V8" stroke="${BRONZE}" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M9.6 9.2 H22.4 L20.8 24.4 H11.2 Z" fill="#334155" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M16 12 C18.2 14.8 19.2 16.6 19.2 18.8 A3.2 3.2 0 0 1 12.8 18.8 C12.8 16.6 13.8 14.8 16 12 Z" fill="#fef08a" stroke="${INK}" stroke-width="1.2"/>
    <path d="M8.4 24.6 H23.6" stroke="${BRONZE}" stroke-width="2.6" stroke-linecap="round"/>`,

  'relic.gate': () => `
    <path d="M4.6 8.4 H27.4 M6.8 13.8 H25.2" stroke="${CRIMSON}" stroke-width="3.6" stroke-linecap="square"/>
    <path d="M4.6 8.4 H27.4 M6.8 13.8 H25.2" stroke="${INK}" stroke-width="0.9" stroke-linecap="square"/>
    <path d="M10.2 9 V27.2 M21.8 9 V27.2" stroke="${CRIMSON}" stroke-width="3.4"/>
    <path d="M10.2 9 V27.2 M21.8 9 V27.2" stroke="${INK}" stroke-width="0.9"/>`,

  'relic.prism': () => `
    <polygon points="16,3.4 27.2,23.6 4.8,23.6" fill="${SLATE_BLUE}" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <polygon points="16,3.4 27.2,23.6 16,20.2" fill="${PLUM}" opacity="0.82"/>
    <polygon points="16,3.4 4.8,23.6 16,20.2" fill="#e0f2fe" opacity="0.58"/>
    <path d="M16 3.4 V20.2 M4.8 23.6 L16 20.2 L27.2 23.6" stroke="${INK}" stroke-width="1.4"/>`,

  'relic.key': (id) => ICON_BUILDERS['relic.postmark'](id),

  'relic.coin_card': () => `
    <rect x="4" y="8" width="24" height="16" rx="2.6" fill="#475569" stroke="${INK}" stroke-width="2"/>
    <rect x="4" y="11.6" width="24" height="3.6" fill="${BRONZE}" stroke="${INK}" stroke-width="1.1"/>
    <rect x="7.4" y="18.2" width="5.8" height="3.2" rx="0.6" fill="#fef08a" stroke="${INK}" stroke-width="1"/>
    <path d="M16.2 19.8 H24" stroke="${PARCH}" stroke-width="1.7" stroke-linecap="round"/>`,

  'relic.hourglass': (id) => ICON_BUILDERS['topbar.timer'](id),

  'relic.feather_wing': () => `
    <path d="M26.6 5.6 C18 6 10.6 11.2 5.4 23.2 C10.6 22.8 14.8 21.4 17.8 19.2 C14.6 19.2 11.8 19 10.2 18.6 C15.2 16.4 20.2 15.2 23 13.8 C19.6 13.8 16.8 13.8 15 13.4 C19.8 11 24.4 9 26.6 5.6 Z" fill="${PARCH}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M6.4 22.8 L21.4 9.8" stroke="${BRONZE}" stroke-width="1.6" stroke-linecap="round"/>`,

  'relic.hound': () => `
    <circle cx="16" cy="16" r="11.6" fill="#475569" stroke="${BRONZE}" stroke-width="2.1"/>
    <path d="M10.4 12.6 L8.6 8 L13.4 10.6 H18.6 L23.4 8 L21.6 12.6 V18.8 L16 24.2 L10.4 18.8 Z" fill="#1e293b" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <circle cx="13.4" cy="14.8" r="1.4" fill="#fef08a"/>
    <circle cx="18.6" cy="14.8" r="1.4" fill="#fef08a"/>`,

  'relic.shades': () => `
    <path d="M3.6 12.4 H28.4 V15.4 L26 20.2 H18.2 L16 16.2 L13.8 20.2 H6 L3.6 15.4 Z" fill="#1e293b" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M6.4 14.2 H12.8 L11.4 18.2 H7.6 Z M19.2 14.2 H25.6 L24.4 18.2 H20.6 Z" fill="${SLATE_BLUE}" opacity="0.92"/>
    <path d="M6.8 14.2 L11.6 14.2" stroke="#ffffff" stroke-width="1.2" opacity="0.85"/>`,

  'relic.mushroom': () => `
    <path d="M5.4 17.6 C5.4 9.6 10.4 5.4 16 5.4 C21.6 5.4 26.6 9.6 26.6 17.6 Z" fill="${CRIMSON}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <rect x="12.4" y="17.6" width="7.2" height="9.2" rx="1.6" fill="${PARCH}" stroke="${INK}" stroke-width="2"/>
    <circle cx="11.6" cy="12" r="2.2" fill="${PARCH}"/>
    <circle cx="20.4" cy="13.6" r="1.9" fill="${PARCH}"/>`,

  'relic.abacus': () => `
    <rect x="4.6" y="5.8" width="22.8" height="20.4" rx="2.2" fill="#d97706" stroke="${INK}" stroke-width="2"/>
    <path d="M6.4 11.4 H25.6 M6.4 16 H25.6 M6.4 20.6 H25.6" stroke="${INK}" stroke-width="1.6"/>
    <circle cx="10.4" cy="11.4" r="2.2" fill="${PARCH}" stroke="${INK}" stroke-width="1.1"/>
    <circle cx="15.2" cy="11.4" r="2.2" fill="${PARCH}" stroke="${INK}" stroke-width="1.1"/>
    <circle cx="21" cy="16" r="2.2" fill="#fef08a" stroke="${INK}" stroke-width="1.1"/>
    <circle cx="11.2" cy="20.6" r="2.2" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.1"/>`,

  'relic.fan': () => `
    <path d="M16 25.4 L5 13 C8.8 7.8 23.2 7.8 27 13 Z" fill="${PARCH}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M16 25.4 L10.6 9.8 M16 25.4 V8.6 M16 25.4 L21.4 9.8" stroke="#475569" stroke-width="1.4"/>
    <circle cx="16" cy="24.6" r="2" fill="${BRONZE}" stroke="${INK}" stroke-width="1.3"/>`,

  'relic.nib': () => `
    <path d="M16 4 L23.4 15.8 L19.2 26.8 H12.8 L8.6 15.8 Z" fill="#fbbf24" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M16 4 V16.2" stroke="${INK}" stroke-width="2"/>
    <circle cx="16" cy="17.2" r="2.2" fill="${INK}"/>`,

  'relic.sbox': () => `
    <rect x="5" y="5" width="22" height="22" rx="2.8" fill="#475569" stroke="${INK}" stroke-width="2.1"/>
    <rect x="8.6" y="8.6" width="6.2" height="6.2" rx="0.8" fill="${OCHRE}" stroke="${INK}" stroke-width="1.3"/>
    <rect x="17.2" y="8.6" width="6.2" height="6.2" rx="0.8" fill="${SLATE_BLUE}" stroke="${INK}" stroke-width="1.3"/>
    <rect x="8.6" y="17.2" width="6.2" height="6.2" rx="0.8" fill="${CRIMSON}" stroke="${INK}" stroke-width="1.3"/>
    <rect x="17.2" y="17.2" width="6.2" height="6.2" rx="0.8" fill="${MOSS}" stroke="${INK}" stroke-width="1.3"/>`,

  'relic.triple_lock': () => `
    <circle cx="16" cy="11.4" r="5.6" fill="${BRONZE}" stroke="${INK}" stroke-width="2"/>
    <circle cx="10.4" cy="20.4" r="5.6" fill="${SLATE_BLUE}" stroke="${INK}" stroke-width="2"/>
    <circle cx="21.6" cy="20.4" r="5.6" fill="${PLUM}" stroke="${INK}" stroke-width="2"/>
    <circle cx="16" cy="11.4" r="1.8" fill="${INK}"/>
    <circle cx="10.4" cy="20.4" r="1.8" fill="${INK}"/>
    <circle cx="21.6" cy="20.4" r="1.8" fill="${INK}"/>`,

  'relic.atom': () => `
    <ellipse cx="16" cy="16" rx="11.6" ry="4.6" fill="none" stroke="${SLATE_BLUE}" stroke-width="2.2"/>
    <ellipse cx="16" cy="16" rx="11.6" ry="4.6" transform="rotate(60 16 16)" fill="none" stroke="${BRONZE}" stroke-width="2.2"/>
    <ellipse cx="16" cy="16" rx="11.6" ry="4.6" transform="rotate(120 16 16)" fill="none" stroke="${PARCH}" stroke-width="2"/>
    <circle cx="16" cy="16" r="3.4" fill="#ffffff" stroke="${INK}" stroke-width="1.8"/>`,

  'relic.patch': () => `
    <path d="M9.8 6.4 H22.2 L25.6 10 V22 L22.2 25.6 H9.8 L6.4 22 V10 Z" fill="${PARCH}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M16 10.6 V21.4 M10.6 16 H21.4" stroke="${MOSS}" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M16 10.6 V21.4 M10.6 16 H21.4" stroke="${INK}" stroke-width="0.8" stroke-linecap="round"/>`,

  'relic.bolt': () => `
    <polygon points="18.6,3.4 8,17.8 15,17.8 13.4,28.6 24,14.2 17,14.2" fill="#fef08a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,

  'relic.whale': () => `
    <path d="M4.6 18.8 C5 11.4 10.8 7.8 17.8 8.6 C22.6 9.2 26.2 12.2 26.6 16.4 C24 16 21.8 17 20.6 19.6 H26.8 V22.4 C22.4 24.4 12.2 25 6.8 22.8 Z" fill="${SLATE_BLUE}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="11.2" cy="14.6" r="1.7" fill="#ffffff"/>`,

  'relic.mirror': () => `
    <ellipse cx="16" cy="14.6" rx="8.6" ry="10.2" fill="${BRONZE}" stroke="${INK}" stroke-width="2"/>
    <ellipse cx="16" cy="14.6" rx="6" ry="7.6" fill="#bae6fd" stroke="${INK}" stroke-width="1.5"/>
    <path d="M12.6 11.2 L16.8 16.8" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.9"/>
    <rect x="14.2" y="24.2" width="3.6" height="4.8" fill="${BRONZE_DEEP}" stroke="${INK}" stroke-width="1.5"/>`,

  'relic.hand': () => `
    <path d="M11 25.4 V11.4 C11 9.6 13.6 9.6 13.6 11.4 V15 M13.6 15 V8.6 C13.6 6.8 16.2 6.8 16.2 8.6 V15 M16.2 15 V9.6 C16.2 7.8 18.8 7.8 18.8 9.6 V15.4 M18.8 15.4 V12 C18.8 10.4 21.4 10.4 21.4 12 V20 C21.4 23.6 19 26.2 15.8 26.2 H12.8 C9.8 26.2 7.4 23.6 7.4 20 V16.4 C7.4 14.8 10 14.8 10 16.4 V20" fill="${PARCH}" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>`,

  'relic.chalice': (id) => ICON_BUILDERS['ui.relic'](id),

  // New Event / Shop / Rare Enchantment-Synergy Relics
  'relic.lighter': () => `
    <rect x="8.5" y="14.5" width="13.5" height="13.2" rx="2.2" fill="${BRONZE}" stroke="${INK}" stroke-width="2"/>
    <path d="M8.5 14.5 L8.5 10.2 L16.2 10.2 L17.6 14.5 Z" fill="${IRON}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <circle cx="19.8" cy="12.4" r="2.2" fill="${BRONZE_DEEP}" stroke="${INK}" stroke-width="1.4"/>
    <path d="M13.5 10.4 C11 7.6 12.2 3.8 15.2 2.4 C15.2 4.8 17.6 5.6 17.6 8.2 C17.6 9.8 16.2 11 14.6 11 Z" fill="#fb923c" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M14.4 9.8 C13.5 8.4 14.2 6.8 15.2 6.1 C15.8 7.3 16.2 8.4 15.2 9.8 Z" fill="#fef08a"/>
    <line x1="11.4" y1="20.2" x2="19.2" y2="20.2" stroke="${OCHRE}" stroke-width="1.5" stroke-linecap="round"/>`,

  'relic.cannon': () => `
    <path d="M6.4 16.4 L22.2 9.4 L25.6 15.6 L9.8 22.2 Z" fill="${IRON_DARK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="24" cy="12.5" rx="2.4" ry="3.8" transform="rotate(-24 24 12.5)" fill="#0f172a" stroke="${INK}" stroke-width="1.8"/>
    <path d="M26.2 8.2 L29.2 6.4 M27.4 11.4 L30 11.2 M25.2 6.2 L26.4 3.6" stroke="#fbbf24" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="11.6" cy="22.8" r="5.2" fill="${BRONZE}" stroke="${INK}" stroke-width="2"/>
    <circle cx="11.6" cy="22.8" r="2" fill="${OCHRE}" stroke="${INK}" stroke-width="1.4"/>
    <path d="M16.4 23.2 L24.6 25.8 L16.2 26.8 Z" fill="${BRONZE_DEEP}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`,

  'relic.royal_seal': () => `
    <circle cx="16" cy="17.2" r="10.4" fill="#b91c1c" stroke="${INK}" stroke-width="2"/>
    <circle cx="16" cy="17.2" r="7.4" fill="#991b1b" stroke="#fbbf24" stroke-width="1.5"/>
    <path d="M10.8 18.8 L11.8 13 L14.4 15.6 L16 11.6 L17.6 15.6 L20.2 13 L21.2 18.8 Z" fill="#fde047" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M12.2 25.8 L10 30 L14.2 28.4 L16 30.4 L17.8 28.4 L22 30 L19.8 25.8" fill="#dc2626" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`,

  'relic.boomerang': () => `
    <path d="M6.4 12.2 C11.4 5.8 19.6 5.2 25.6 9.2 C26.8 10 26.4 12 24.8 12.6 C19.8 11.4 15.8 12.6 14.4 16.4 C13.2 19.6 14.2 23.2 16.8 26.2 C15.2 28.2 12.4 28 10.6 26.2 C5.6 21.4 4.2 15.2 6.4 12.2 Z" fill="#34d399" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M9.6 11.4 C13.8 8.2 18.8 7.8 22.8 9.8" fill="none" stroke="#ecfdf5" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M10.4 16.4 L13.4 17.8 M9.6 20.6 L12.8 21.4" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/>`,

  'relic.damper': () => `
    <path d="M7.2 7.2 H24.8 V17.2 C24.8 23.2 20.4 27.2 16 29.2 C11.6 27.2 7.2 23.2 7.2 17.2 Z" fill="${IRON}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <rect x="11.2" y="10.2" width="9.6" height="11.2" rx="1.6" fill="#0f172a" stroke="${INK}" stroke-width="1.5"/>
    <path d="M12.6 12.6 H19.4 M12.6 15.8 H19.4 M12.6 19 H19.4" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>
    <circle cx="16" cy="24.2" r="1.8" fill="#7dd3fc" stroke="${INK}" stroke-width="1.2"/>`,

  'relic.void_core': () => `
    <circle cx="16" cy="16" r="11.2" fill="#1e1033" stroke="${INK}" stroke-width="2"/>
    <circle cx="16" cy="16" r="8.6" fill="none" stroke="#c084fc" stroke-width="1.6" stroke-dasharray="4 3"/>
    <path d="M16 7.4 C21.2 9.4 23.6 14.8 20.8 19.6 C18.8 23 13.8 24 10.6 21.4 C8 19.2 8.2 14.6 11.2 12.2 C13.6 10.2 17.4 10.8 18.8 13.4" fill="none" stroke="#e879f9" stroke-width="1.9" stroke-linecap="round"/>
    <circle cx="16" cy="16" r="4.2" fill="#090414" stroke="#f0abfc" stroke-width="1.5"/>
    <circle cx="16" cy="16" r="1.6" fill="#fae8ff"/>`,

  'relic.generic': (id) => ICON_BUILDERS['ui.relic'](id),
};

/** @type {Readonly<Record<string, string>>} */
const RELIC_ICON_MAP = Object.freeze({
  // Starter (4)
  rel_postmark: 'relic.postmark',
  rel_ip: 'relic.ip',
  rel_ede: 'relic.ede',
  rel_fips: 'relic.fips',
  // RSA Hero (3)
  rel_rsa_wax: 'relic.wax_seal',
  rel_rsa_quill: 'relic.quill',
  rel_rsa_clock: 'relic.clock',
  // Dev / Event / Common (17)
  rel_source_note: 'relic.disk',
  rel_ca: 'relic.cert',
  rel_dh: 'relic.chain',
  rel_salt: 'relic.salt',
  rel_iv: 'relic.die',
  rel_checksum: 'relic.badge',
  rel_iron_core: 'relic.stone',
  rel_whet_charm: 'relic.blade',
  rel_coin_pouch: 'relic.pouch',
  rel_load_balancer: 'relic.scales',
  rel_packet_buffer: 'relic.chest_box',
  rel_cache_line: 'relic.chest_box',
  rel_thorn_fw: 'relic.thorns',
  rel_handshake: 'relic.hand',
  rel_vital_patch: 'relic.patch',
  // New Custom Enchantment & Synergy Relics
  rel_lighter: 'relic.lighter',
  rel_cannon: 'relic.cannon',
  rel_royal_seal: 'relic.royal_seal',
  rel_boomerang: 'relic.boomerang',
  rel_damper: 'relic.damper',
  rel_void_core: 'relic.void_core',
  rel_key_ringlet: 'relic.ring',
  // Uncommon (15)
  rel_sha: 'relic.scroll',
  rel_snow: 'relic.frost',
  rel_nonce: 'relic.hourglass',
  rel_hmac: 'relic.wax_seal',
  rel_padding: 'relic.stone',
  rel_shuriken: 'relic.gear',
  rel_kunai: 'relic.compass',
  rel_ash_urn: 'relic.urn',
  rel_surge_limiter: 'relic.bolt',
  rel_rollback_index: 'relic.clock',
  rel_mummified_bus: 'relic.hand',
  rel_ornamental_fan: 'relic.fan',
  rel_meat_bone: 'relic.patch',
  rel_toxic_stream: 'relic.vial',
  rel_horn_cleat: 'relic.anchor',
  // Rare (16)
  rel_rsa: 'relic.key',
  rel_kerck: 'relic.blade',
  rel_quantum: 'relic.atom',
  rel_zero: 'relic.eye',
  rel_phoenix: 'relic.feather_wing',
  rel_clockwork: 'relic.clock',
  rel_pen_nib: 'relic.nib',
  rel_incense: 'relic.lantern',
  rel_panacea_core: 'relic.eye',
  rel_cipher_wedge: 'relic.stone',
  rel_stabilizer: 'relic.bolt',
  rel_calipers: 'relic.scales',
  rel_tungsten_rod: 'relic.anchor',
  rel_pocketwatch: 'relic.clock',
  rel_ice_cream: 'relic.chalice',
  rel_torii_gate: 'relic.gate',
  // Event (17)
  rel_lament: 'relic.whale',
  rel_wing_boots: 'relic.feather_wing',
  rel_wang_draw: 'relic.crown',
  rel_wang_vault: 'relic.urn',
  rel_brave_proof: 'relic.blade',
  rel_black_poodle: 'relic.hound',
  rel_bloodkey: 'relic.key',
  rel_mirror: 'relic.mirror',
  rel_cipher_tome: 'relic.book',
  rel_golden_idol: 'relic.crown',
  rel_necronomicon: 'relic.book',
  rel_enchiridion: 'relic.scroll',
  rel_mutagen: 'relic.vial',
  rel_odd_mushroom: 'relic.mushroom',
  rel_red_mask: 'relic.mask',
  rel_classmate_pencilcase: 'relic.chest_box',
  rel_codename_lee: 'relic.shades',
  // Shop (4)
  rel_vip: 'relic.coin_card',
  rel_abacus: 'relic.abacus',
  rel_keyring: 'relic.ring',
  rel_hourglass: 'relic.hourglass',
  // DES Class (3)
  rel_des_sbox: 'relic.sbox',
  rel_des_feistel_wheel: 'relic.gear',
  rel_des_56key_prism: 'relic.prism',
  // 3DES Class (3)
  rel_tdes_triple_lock: 'relic.triple_lock',
  rel_tdes_ember_kiln: 'relic.lantern',
  rel_tdes_bastion_seal: 'relic.gate',
  // AES Class (3)
  rel_aes_sbox_capacitor: 'relic.sbox',
  rel_aes_round_clock: 'relic.atom',
  rel_aes_galois_core: 'relic.prism',
  // Timeline Unlock (5)
  rel_tl_corridor_charm: 'relic.prism',
  rel_tl_feistel_gear: 'relic.gear',
  rel_tl_galois_astrolabe: 'relic.compass',
  rel_tl_lee_shades: 'relic.shades',
  rel_tl_rift_prism: 'relic.prism',
});

/** @type {Readonly<Record<string, string>>} */
const LEGACY_STATUS_MAP = Object.freeze({
  vuln: 'status.vuln',
  vulnerable: 'status.vuln',
  weak: 'status.weak',
  weakened: 'status.weak',
  frail: 'status.frail',
  str: 'status.str',
  strength: 'status.str',
  bonus_str: 'status.str',
  next_atk: 'status.str',
  power_blade: 'status.str',
  power_ash_str: 'status.str',
  pugnacious: 'status.str',
  dex: 'status.dex',
  dexterity: 'status.dex',
  poison: 'status.poison',
  erosion: 'status.poison',
  block: 'status.block',
  hc_armor: 'status.block',
  barricade: 'status.block',
  power_blk: 'status.block',
  power_des_pivot_block: 'status.block',
  power_exhaust_block: 'status.block',
  power_quarantine: 'status.block',
  artifact: 'status.artifact',
  safety_code: 'status.artifact',
  intangible: 'status.intangible',
  ghost: 'status.intangible',
  cipher: 'status.cipher',
  crack: 'status.cipher',
  brute_force: 'status.cipher',
  thorns: 'status.thorns',
  player_thorns: 'status.thorns',
  power_counter: 'status.thorns',
  power_block_damage: 'status.thorns',
  regen: 'status.regen',
  player_regen: 'status.regen',
  aes_repair: 'status.regen',
  plated: 'status.plated',
  plated_armor: 'status.plated',
  metallicize: 'status.metallicize',
  ritual: 'status.ritual',
  player_ritual: 'status.ritual',
  eclipse: 'status.ritual',
  focus: 'status.focus',
  aes_focus: 'status.focus',
  aes_loop: 'status.focus',
  aes_storm: 'status.focus',
  aes_echo: 'status.focus',
  aes_static: 'status.focus',
  aes_bias: 'status.weak',
  aes_retain_hand: 'status.focus',
  power_arch: 'status.focus',
  power_creative_ai: 'status.focus',
  power_mirror: 'status.focus',
  power_flow: 'status.focus',
  overload: 'status.focus',
  exploit_weakness: 'status.vuln',
  power_eternal: 'status.plated',
  power_void: 'status.intangible',
  power_draw: 'topbar.deck',
  power_exhaust_draw: 'topbar.deck',
  power_mana: 'ui.energy',
  buffer: 'status.buffer',
  aes_buffer: 'status.buffer',
  invincible: 'status.buffer',
  dup_card: 'ui.enchant',
  forced_sort: 'status.weak',
  archive_seal: 'status.archive_seal',
  draw_locked: 'status.weak',
  cheater_mode: 'status.vuln',
  back_exposed: 'status.vuln',
  dread_dominion: 'map.boss',
  inquisitor: 'status.cipher',
  clock_charge: 'status.artifact',
  core_protocol: 'status.artifact',
  council: 'status.ritual',
  pendulum: 'status.ritual',
  puppet_split: 'status.intangible',
  imprint: 'status.vuln',
  stolen: 'topbar.gold',
  rift_mouth: 'status.rift_mouth',
  rift_eye: 'status.rift_eye',
  rift_hand: 'status.rift_hand',
  // Intent mappings
  attack: 'intent.attack',
  defend: 'intent.defend',
  buff: 'intent.buff',
  debuff: 'intent.debuff',
  unknown: 'intent.unknown',
  // UI resource mappings
  hp: 'topbar.hp',
  gold: 'topbar.gold',
  energy: 'ui.energy',
  deck: 'topbar.deck',
  relic: 'ui.relic',
  potion: 'ui.potion',
  enchant: 'ui.enchant',
  boss: 'map.boss',
  settings: 'topbar.settings',
  map: 'topbar.map',
  sound_on: 'topbar.sound_on',
  sound_off: 'topbar.sound_off',
  fullscreen: 'topbar.fullscreen',
  floor: 'topbar.floor',
  timer: 'topbar.timer',
  // Map node mappings
  enemy: 'map.enemy',
  elite: 'map.elite',
  rest: 'map.rest',
  shop: 'map.shop',
  event: 'map.event',
  chest: 'map.chest',
  treasure: 'map.chest',
  // Special FX
  ember: 'fx.ember_sigil',
  ember_sigil: 'fx.ember_sigil',
  lee_ember: 'fx.ember_sigil',
});

/**
 * Map any Crypto Spire relic ID (all 89 defined relics + future IDs) to a
 * semantic, zero-emoji matte dark vector icon ID.
 * @param {string} relicId
 * @returns {string}
 */
export function mapRelicKey(relicId) {
  if (!relicId) return 'relic.generic';
  const raw = String(relicId).trim();
  if (Object.prototype.hasOwnProperty.call(ICON_BUILDERS, raw)) return raw;
  const lower = raw.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(RELIC_ICON_MAP, lower)) {
    return RELIC_ICON_MAP[lower];
  }
  if (lower.includes('key') || lower.includes('rsa')) return 'relic.key';
  if (lower.includes('clock') || lower.includes('watch') || lower.includes('time')) return 'relic.clock';
  if (lower.includes('hour')) return 'relic.hourglass';
  if (lower.includes('seal') || lower.includes('wax')) return 'relic.wax_seal';
  if (lower.includes('book') || lower.includes('tome')) return 'relic.book';
  if (lower.includes('scroll') || lower.includes('sha') || lower.includes('note')) return 'relic.scroll';
  if (lower.includes('mask')) return 'relic.mask';
  if (lower.includes('shade') || lower.includes('lee')) return 'relic.shades';
  if (lower.includes('crown') || lower.includes('idol') || lower.includes('wang')) return 'relic.crown';
  if (lower.includes('prism') || lower.includes('aes') || lower.includes('galois')) return 'relic.prism';
  if (lower.includes('gear') || lower.includes('wheel') || lower.includes('feistel')) return 'relic.gear';
  if (lower.includes('lock')) return 'relic.triple_lock';
  if (lower.includes('thorn') || lower.includes('spike')) return 'relic.thorns';
  if (lower.includes('ring')) return 'relic.ring';
  if (lower.includes('coin') || lower.includes('pouch') || lower.includes('gold')) return 'relic.pouch';
  if (lower.includes('mirror')) return 'relic.mirror';
  if (lower.includes('urn') || lower.includes('vault')) return 'relic.urn';
  if (lower.includes('eye') || lower.includes('zero')) return 'relic.eye';
  if (lower.includes('blade') || lower.includes('sword') || lower.includes('proof')) return 'relic.blade';
  if (lower.includes('wing') || lower.includes('phoenix')) return 'relic.feather_wing';
  if (lower.includes('ember') || lower.includes('kiln') || lower.includes('incense')) return 'relic.lantern';
  return 'relic.generic';
}

/**
 * @param {string} value
 * @returns {string}
 */
function escapeAttr(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

let iconSeq = 0;

/**
 * Create the zero-emoji matte dark vector icon provider.
 * @returns {IconProvider}
 */
export function createIconProvider() {
  /** @param {string} iconId */
  const has = (iconId) => Object.prototype.hasOwnProperty.call(ICON_BUILDERS, iconId);

  /** @param {string} legacyKey */
  const mapStatusKey = (legacyKey) => {
    if (!legacyKey) return 'status.generic';
    const raw = String(legacyKey).trim();
    if (has(raw)) return raw;
    const lower = raw.toLowerCase();
    if (has(lower)) return lower;
    if (lower.startsWith('rel_')) return mapRelicKey(lower);
    return LEGACY_STATUS_MAP[lower] ?? 'status.generic';
  };

  /**
   * @param {string} iconId
   * @param {IconRenderOptions} [opts]
   * @returns {string}
   */
  const render = (iconId, opts) => {
    const resolvedId = has(iconId)
      ? iconId
      : (String(iconId || '').toLowerCase().startsWith('rel_')
          ? mapRelicKey(iconId)
          : mapStatusKey(iconId));
    const builder = ICON_BUILDERS[resolvedId] ?? ICON_BUILDERS['status.generic'];
    const uid = `csoi_${++iconSeq}_`;
    const size = Math.max(10, Math.min(128, Math.round(opts?.size ?? 20)));
    const extraClass = opts?.className ? ` ${escapeAttr(opts.className)}` : '';
    const a11y = opts?.ariaLabel
      ? ` role="img" aria-label="${escapeAttr(opts.ariaLabel)}"`
      : ' aria-hidden="true"';

    const inner = builder((name) => `${uid}${name}`);
    return `<svg class="cs-opt-icon${extraClass}" viewBox="0 0 32 32" width="${size}" height="${size}" focusable="false"${a11y}>${inner}</svg>`;
  };

  return {
    render,
    has,
    mapStatusKey,
    mapRelicKey,
  };
}
