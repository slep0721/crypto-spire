/**
 * Hand-inked parchment-style boss map emblems for Crypto Spire Optimized Edition.
 * Matches Slay the Spire 1 & 2 top-of-map boss icons using dark sepia ink (#231811)
 * bold silhouettes and muted thematic accents over parchment fills.
 */

/** @type {ReadonlyArray<string>} */
export const BOSS_MAP_ICON_IDS = Object.freeze([
  'en_boss',
  'en_boss_mitm',
  'en_boss_ddos',
  'en_hc_boss_inquisitor',
  'en_hc_boss_automaton',
  'en_hc_boss_twin_sun',
  'en_hc_boss_twin_moon',
  'en_ar_mirror',
  'en_ar_dial',
  'en_ar_author',
]);

const INK = '#231811';
const PAPER = '#eadcc0';
const PAPER_SHADE = '#ccb791';

/** @type {Record<string, string>} */
const BOSS_EMBLEM_BODY = Object.freeze({
  // 暴力破解巨像: Armored colossus helm, heavy twin horns/fists & glowing crimson key-cracker core
  en_boss: `
    <circle cx="32" cy="34" r="26" fill="#9e2f26" fill-opacity="0.16" stroke="${INK}" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.55"/>
    <!-- Heavy twin brute fists flanking the helm -->
    <path d="M8 31 L14 27 L18 33 L17 44 L10 47 L6 40 Z" fill="#5e5147" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M56 31 L50 27 L46 33 L47 44 L54 47 L58 40 Z" fill="#5e5147" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M9 36 H16 M9 41 H16 M48 36 H55 M48 41 H55" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>
    <!-- Twin sweeping iron horns -->
    <path d="M19 21 C12 17 10 9 14 5 C17 9 20 12 24 14 Z" fill="${PAPER_SHADE}" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
    <path d="M45 21 C52 17 54 9 50 5 C47 9 44 12 40 14 Z" fill="${PAPER_SHADE}" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
    <!-- Massive colossus helm -->
    <path d="M20 16 L32 10 L44 16 L47 36 L41 51 L32 56 L23 51 L17 36 Z" fill="#6b5c50" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M22 20 L32 15 L42 20 L43 32 L32 37 L21 32 Z" fill="${PAPER_SHADE}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <!-- Glowing crimson key-cracker core -->
    <circle cx="32" cy="31" r="6.8" fill="#a83228" stroke="${INK}" stroke-width="2.1"/>
    <circle cx="32" cy="31" r="2.8" fill="#f0c78e"/>
    <!-- Keyhole jaw slot -->
    <path d="M26 42 H38 L36 49 H28 Z" fill="#231811"/>
    <path d="M29 44 H35 M32 42 V49" stroke="#d49b4f" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M32 10 V15 M23 18 L27 23 M41 18 L37 23" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>
  `,

  // 中間人幻影: Hooded twin-split phantom mask with intercepted cipher link nodes left & right
  en_boss_mitm: `
    <circle cx="32" cy="33" r="26" fill="#325b6e" fill-opacity="0.14" stroke="${INK}" stroke-width="1.2" stroke-dasharray="3 4" opacity="0.55"/>
    <!-- Intercepted cipher link beams -->
    <path d="M12 34 H21 M43 34 H52" stroke="#3c7a78" stroke-width="2.4" stroke-dasharray="2.5 2.5" stroke-linecap="round"/>
    <circle cx="9" cy="34" r="4.8" fill="${PAPER}" stroke="${INK}" stroke-width="2.2"/>
    <circle cx="9" cy="34" r="1.9" fill="#3c7a78"/>
    <circle cx="55" cy="34" r="4.8" fill="${PAPER}" stroke="${INK}" stroke-width="2.2"/>
    <circle cx="55" cy="34" r="1.9" fill="#9e2f26"/>
    <!-- Pointed shadowy hood -->
    <path d="M32 6 C45 11 50 25 48 44 L39 53 L32 49 L25 53 L16 44 C14 25 19 11 32 6 Z" fill="#3d4d59" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <!-- Split twin mask halves -->
    <path d="M31 15 C22 18 19 29 22 41 L31 48 Z" fill="${PAPER}" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M33 15 C42 18 45 29 42 41 L33 48 Z" fill="#b7c2c4" stroke="${INK}" stroke-width="2.1" stroke-linejoin="round"/>
    <!-- Vertical interception slash -->
    <path d="M32 9 V56" stroke="#9e2f26" stroke-width="2.1" stroke-linecap="round"/>
    <!-- Asymmetric phantom eyes -->
    <path d="M23 30 L29 33 L24 35 Z" fill="#3c7a78" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M41 30 L35 33 L40 35 Z" fill="#9e2f26" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M26 41 Q32 45 38 41" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
  `,

  // 洪流核心: Storm vortex core with radiating multi-arrow torrent waves & fractured outer ring
  en_boss_ddos: `
    <!-- Fractured outer ring segments -->
    <path d="M13 21 A22 22 0 0 1 39 11" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M47 17 A22 22 0 0 1 51 43" fill="none" stroke="#2c6a7d" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M43 50 A22 22 0 0 1 17 48" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M11 40 A22 22 0 0 1 11 26" fill="none" stroke="#b27d32" stroke-width="2.4" stroke-linecap="round"/>
    <!-- Radiating multi-arrow torrent waves -->
    <g stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M32 16 L32 6 M28 10 L32 5 L36 10" fill="#2c6a7d"/>
      <path d="M32 48 L32 58 M28 54 L32 59 L36 54" fill="#2c6a7d"/>
      <path d="M16 32 L6 32 M10 28 L5 32 L10 36" fill="#2c6a7d"/>
      <path d="M48 32 L58 32 M54 28 L59 32 L54 36" fill="#2c6a7d"/>
      <path d="M21 21 L12 12 M13 18 L12 12 L18 13" fill="none"/>
      <path d="M43 21 L52 12 M46 13 L52 12 L51 18" fill="none"/>
      <path d="M21 43 L12 52 M18 51 L12 52 L13 46" fill="none"/>
      <path d="M43 43 L52 52 M51 46 L52 52 L46 51" fill="none"/>
    </g>
    <!-- Storm vortex spiral & core -->
    <circle cx="32" cy="32" r="14" fill="#2f6e7e" stroke="${INK}" stroke-width="2.4"/>
    <path d="M22 30 C24 21 38 20 41 30 C43 38 33 43 27 38 C23 35 25 28 31 28 C35 28 37 32 34 35" fill="none" stroke="${PAPER}" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="32" cy="32" r="4.2" fill="#d9a14a" stroke="${INK}" stroke-width="1.8"/>
  `,

  // 大教堂審判官: Tall cathedral mitre crown, stern iron visor, and crossed scales/halberd emblem
  en_hc_boss_inquisitor: `
    <circle cx="32" cy="34" r="25" fill="#b08632" fill-opacity="0.14" stroke="${INK}" stroke-width="1.1" stroke-dasharray="5 3" opacity="0.5"/>
    <!-- Crossed halberd & balance beam behind crown -->
    <path d="M10 53 L52 14 M54 53 L12 14" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M10 15 L18 12 L15 21 Z" fill="#8b7d72" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M54 15 L46 12 L49 21 Z" fill="#8b7d72" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <!-- Hanging scale pans -->
    <path d="M11 33 H19 L17 39 H13 Z M45 33 H53 L51 39 H47 Z" fill="#b08632" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M15 26 V33 M49 26 V33" stroke="${INK}" stroke-width="1.4"/>
    <!-- Tall cathedral mitre crown -->
    <path d="M21 28 L23 14 L32 4 L41 14 L43 28 Z" fill="#8d302a" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M32 7 V27 M25 18 H39" stroke="#d8b05c" stroke-width="2.3" stroke-linecap="round"/>
    <!-- Stern iron visor helm -->
    <path d="M20 27 H44 L42 46 L32 56 L22 46 Z" fill="${PAPER_SHADE}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M20 33 H44 M25 33 V46 M32 33 V53 M39 33 V46" stroke="${INK}" stroke-width="1.9" stroke-linecap="round"/>
    <rect x="23" y="34" width="18" height="4.2" fill="#231811"/>
    <circle cx="28" cy="36.1" r="1.2" fill="#e5b865"/>
    <circle cx="36" cy="36.1" r="1.2" fill="#e5b865"/>
  `,

  // 皇城鐘錶巨龍: Horned clockwork dragon head with interlocking gears & mechanical jaw
  en_hc_boss_automaton: `
    <!-- Interlocking background gears -->
    <g fill="#a97d35" stroke="${INK}" stroke-width="1.9">
      <circle cx="15" cy="21" r="8"/>
      <circle cx="15" cy="21" r="3" fill="${PAPER}"/>
      <circle cx="50" cy="43" r="7.5"/>
      <circle cx="50" cy="43" r="2.7" fill="${PAPER}"/>
    </g>
    <g stroke="${INK}" stroke-width="2.4" stroke-linecap="round">
      <path d="M15 10 V13 M15 29 V32 M4 21 H7 M23 21 H26"/>
      <path d="M50 33 V36 M50 50 V53 M40 43 H43 M57 43 H60"/>
    </g>
    <!-- Swept clockwork horns -->
    <path d="M25 22 L19 7 L31 15 Z" fill="#7a5833" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M40 20 L48 6 L46 21 Z" fill="#7a5833" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <!-- Dragon skull & snout -->
    <path d="M21 20 L38 15 L52 24 L57 34 L43 37 L37 42 L21 38 Z" fill="#b5893e" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <!-- Mechanical jaw with gear teeth -->
    <path d="M22 41 L40 42 L53 40 L48 51 L33 53 L21 47 Z" fill="${PAPER_SHADE}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M37 36 L40 42 M43 35 L45 41 M49 34 L50 40" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <!-- glowing mechanical eye & rivet -->
    <polygon points="35,24 43,23 41,29 34,29" fill="#231811"/>
    <circle cx="39" cy="26.2" r="2.2" fill="#e6b65a"/>
    <circle cx="28" cy="31" r="2.4" fill="#231811"/>
    <path d="M18 33 Q24 38 30 37" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
  `,

  // 白晝劍聖・索爾: Radiant solar halo with twin crossed sun-blades
  en_hc_boss_twin_sun: `
    <!-- Radiant solar halo rays -->
    <g fill="#c28a2e" stroke="${INK}" stroke-width="2" stroke-linejoin="round">
      <polygon points="32,3 35.5,14 28.5,14"/>
      <polygon points="32,61 35.5,50 28.5,50"/>
      <polygon points="3,32 14,28.5 14,35.5"/>
      <polygon points="61,32 50,28.5 50,35.5"/>
      <polygon points="11,11 21,15 15,21"/>
      <polygon points="53,11 49,21 43,15"/>
      <polygon points="11,53 15,43 21,49"/>
      <polygon points="53,53 43,49 49,43"/>
    </g>
    <circle cx="32" cy="32" r="17" fill="#ebd29b" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="32" cy="32" r="12.5" fill="none" stroke="#a8472a" stroke-width="1.6" stroke-dasharray="3 2.5"/>
    <!-- Twin crossed sun-blades -->
    <g stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
      <path d="M14 50 L49 15 L45 14 L13 46 Z" fill="${PAPER}"/>
      <path d="M50 50 L15 15 L19 14 L51 46 Z" fill="${PAPER}"/>
      <!-- Crossguards & hilts -->
      <path d="M15 41 L23 49 M49 41 L41 49" stroke="#a8472a" stroke-width="3.4"/>
      <path d="M11 53 L17 47 M53 53 L47 47" stroke-width="3.2"/>
    </g>
    <!-- Central solar core -->
    <circle cx="32" cy="32" r="5.5" fill="#c28a2e" stroke="${INK}" stroke-width="2.1"/>
    <circle cx="32" cy="32" r="2.2" fill="#fff0cc"/>
  `,

  // 永夜策士・露娜: Ornate crescent moon crest with tactical arcane rings
  en_hc_boss_twin_moon: `
    <!-- Tactical arcane outer rings -->
    <circle cx="32" cy="32" r="25" fill="#5c4678" fill-opacity="0.14" stroke="${INK}" stroke-width="1.8" stroke-dasharray="5 3"/>
    <circle cx="32" cy="32" r="19" fill="none" stroke="#5c4678" stroke-width="2" stroke-dasharray="2 3"/>
    <circle cx="32" cy="32" r="13" fill="none" stroke="${INK}" stroke-width="1.2" opacity="0.65"/>
    <!-- Orbital compass ticks -->
    <g fill="${PAPER}" stroke="${INK}" stroke-width="1.7">
      <circle cx="32" cy="7" r="2.6"/>
      <circle cx="57" cy="32" r="2.6"/>
      <circle cx="32" cy="57" r="2.6"/>
      <circle cx="7" cy="32" r="2.6"/>
    </g>
    <!-- Ornate crescent moon crest -->
    <path d="M40 12 A21 21 0 1 0 40 52 A15 15 0 1 1 40 12 Z" fill="#5c4678" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M35 15 A17 17 0 0 0 35 49" fill="none" stroke="#cfd7df" stroke-width="1.7" stroke-linecap="round" opacity="0.8"/>
    <!-- Arcane four-point star -->
    <path d="M42 22 L44.3 29.7 L52 32 L44.3 34.3 L42 42 L39.7 34.3 L32 32 L39.7 29.7 Z" fill="#d9c6e8" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
    <circle cx="42" cy="32" r="2" fill="#231811"/>
  `,

  // 昨日的自己: Fractured ornate archive mirror frame reflecting a shadowed figure silhouette
  en_ar_mirror: `
    <!-- Ornate archive mirror frame -->
    <rect x="14" y="6" width="36" height="52" rx="18" fill="#8b6b43" stroke="${INK}" stroke-width="2.7"/>
    <path d="M24 9 L32 3 L40 9" fill="#b08632" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M23 55 L32 61 L41 55" fill="#b08632" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <!-- Glass surface -->
    <rect x="19" y="12" width="26" height="40" rx="13" fill="#4e6d7a" stroke="${INK}" stroke-width="2"/>
    <!-- Shadowed figure silhouette reflection -->
    <circle cx="32" cy="27" r="6.2" fill="#231811"/>
    <path d="M22 47 C22 38 26 34 32 34 C38 34 42 38 42 47 Z" fill="#231811"/>
    <path d="M29 26.5 H30.8 M33.2 26.5 H35" stroke="#cfe0e5" stroke-width="1.6" stroke-linecap="round"/>
    <!-- Diagonal mirror sheen -->
    <path d="M23 19 L30 13 M22 25 L34 15" stroke="${PAPER}" stroke-width="1.6" stroke-linecap="round" opacity="0.45"/>
    <!-- Sharp glass fractures -->
    <path d="M19 29 L33 35 L45 26 M33 35 L39 49 M33 35 L25 46 M33 35 L32 14" fill="none" stroke="${PAPER}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M19 29 L33 35 L45 26" fill="none" stroke="${INK}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>
  `,

  // 逆行大鐘: Grand inverted clockface with reversed hands, Roman tick marks & pendulum
  en_ar_dial: `
    <!-- Pendulum below -->
    <path d="M32 45 V55" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="32" cy="56" r="5" fill="#a37b36" stroke="${INK}" stroke-width="2.2"/>
    <circle cx="32" cy="56" r="1.8" fill="${PAPER}"/>
    <!-- Outer antique brass clock rim -->
    <circle cx="32" cy="28" r="22" fill="#a37b36" stroke="${INK}" stroke-width="2.7"/>
    <circle cx="32" cy="28" r="17.5" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>
    <!-- Roman tick marks (emphasizing XII at bottom to signal inverted time) -->
    <g stroke="${INK}" stroke-width="2.1" stroke-linecap="round">
      <path d="M32 12 V16 M32 40 V44 M16 28 H20 M44 28 H48"/>
      <path d="M21 17 L23.5 19.5 M43 17 L40.5 19.5 M21 39 L23.5 36.5 M43 39 L40.5 36.5"/>
    </g>
    <!-- Reversed sweeping arrow ring -->
    <path d="M43 22 A13 13 0 0 0 21 22" fill="none" stroke="#8d302a" stroke-width="2" stroke-linecap="round"/>
    <path d="M23 18 L20.5 22.5 L25.5 23" fill="none" stroke="#8d302a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Reversed clock hands -->
    <path d="M32 28 L23 20" stroke="${INK}" stroke-width="2.9" stroke-linecap="round"/>
    <path d="M32 28 L38 39" stroke="#8d302a" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="32" cy="28" r="3" fill="${INK}"/>
    <circle cx="32" cy="28" r="1.1" fill="${PAPER}"/>
    <!-- Small top finial ring -->
    <circle cx="32" cy="4.5" r="2.6" fill="none" stroke="${INK}" stroke-width="2"/>
  `,

  // 末頁的撰者: Hooded archivist quill pen crossing a wax-sealed final tome
  en_ar_author: `
    <circle cx="32" cy="34" r="25" fill="#922f28" fill-opacity="0.12" stroke="${INK}" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.5"/>
    <!-- Final tome silhouette -->
    <path d="M13 16 L32 19 L51 16 V50 L32 54 L13 50 Z" fill="${PAPER_SHADE}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M32 19 V54" stroke="${INK}" stroke-width="2.2"/>
    <path d="M17 24 L28 26 M17 30 L28 32 M17 36 L28 38 M36 26 L47 24 M36 32 L47 30" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/>
    <!-- Crimson wax seal on bottom corner -->
    <circle cx="41" cy="43" r="6.4" fill="#922f28" stroke="${INK}" stroke-width="2"/>
    <circle cx="41" cy="43" r="3.4" fill="none" stroke="#e4c287" stroke-width="1.3"/>
    <path d="M39 48 L37 56 L41 53 L45 56 L43 48" fill="#922f28" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <!-- Diagonal archivist quill pen crossing the tome -->
    <path d="M12 52 C17 38 28 22 49 7 C52 17 44 29 29 37 C23 41 18 47 12 52 Z" fill="${PAPER}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M11 53 L47 9" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <!-- Feather ink barbs -->
    <path d="M31 24 L37 26 M37 17 L44 19 M25 32 L32 33" stroke="#5b3e2b" stroke-width="1.4" stroke-linecap="round"/>
    <!-- Nib drip -->
    <path d="M10 55 L14 50 L12 57 Z" fill="#231811"/>
  `,
});

/**
 * Returns whether a hand-inked map emblem exists for the given boss ID.
 * @param {string | null | undefined} bossId
 * @returns {boolean}
 */
export function hasBossMapEmblem(bossId) {
  return Boolean(bossId && Object.prototype.hasOwnProperty.call(BOSS_EMBLEM_BODY, bossId));
}

/**
 * Render a crisp hand-inked parchment SVG emblem for a supported non-photo boss.
 * Returns null if bossId is unknown.
 * @param {string | null | undefined} bossId
 * @param {{ size?: number, className?: string }} [options]
 * @returns {string | null}
 */
export function renderBossMapEmblem(bossId, { size = 68, className = 'cs-opt-boss-emblem' } = {}) {
  if (!hasBossMapEmblem(bossId)) return null;
  const safeSize = Number.isFinite(size) && size > 0 ? Math.round(size) : 68;
  const safeClass = String(className || 'cs-opt-boss-emblem').replace(/["'<>]/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${safeSize}" height="${safeSize}" class="${safeClass}" data-boss-emblem="${bossId}" aria-hidden="true">${BOSS_EMBLEM_BODY[bossId]}</svg>`;
}
