/**
 * Modern Dark-Cryptography Geometric Vector Card Art Provider (36 Baked Cards)
 * Serves all 36 offline-baked modern cryptographic SVG illustrations
 * (12 DES/Status/Curse + 8 3DES + 8 AES + 8 RSA; zero network latency,
 * file:// and Android WebView safe) with automatic SVG ID uniquification,
 * DataURL caching, and minimal crisp inner-frame polish for unbaked legacy SVG cards
 * (preserving their native modern cryptography colors with zero medieval desaturation).
 */

import { PHASE0_CARD_KEYS } from '../../bridge/contracts.js';
import { BAKED_PHASE0_CARD_ART, BAKED_PHASE0_META } from './bakedPhase0Manifest.js';

let _svgUidCounter = 0;

const ALL_BAKED_KEYS = Object.freeze(Object.keys(BAKED_PHASE0_CARD_ART));

/**
 * Rewrites internal SVG `id`, `url(#...)`, `href="#..."`, and `xlink:href="#..."`
 * attributes with a unique per-instance prefix to prevent gradient/filter ID collisions
 * when multiple copies of the same card are mounted in the DOM simultaneously.
 *
 * @param {string} svg
 * @param {string} [prefix]
 * @returns {string}
 */
export function uniquifyCardSvgIds(svg, prefix) {
  if (!svg || typeof svg !== 'string') return '';
  const pfx = prefix || `pa${++_svgUidCounter}_`;
  /** @type {Set<string>} */
  const ids = new Set();
  svg.replace(/\bid="([^"]+)"/g, (_, id) => {
    ids.add(id);
    return _;
  });
  if (ids.size === 0) return svg;

  let out = svg;
  for (const id of ids) {
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nextId = `${pfx}${id}`;
    out = out
      .replace(new RegExp(`\\bid="${escaped}"`, 'g'), `id="${nextId}"`)
      .replace(new RegExp(`url\\(#${escaped}\\)`, 'g'), `url(#${nextId})`)
      .replace(new RegExp(`(xlink:href|href)="#${escaped}"`, 'g'), `$1="#${nextId}"`);
  }
  return out;
}

/**
 * Encodes an SVG string into a UTF-8 DataURL compatible with browsers,
 * `file://` origins, and Android WebView.
 *
 * @param {string} svg
 * @returns {string}
 */
function svgToDataUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Creates the modern dark-cryptography card art provider covering all 36 baked cards.
 * Implements `IPainterlyCardArtProvider` plus `getCardArtSvg`, `getMeta`,
 * `listBakedKeys`, and `enhanceUnbakedArtContainer`.
 */
export function createPainterlyCardArtProvider() {
  /** @type {Map<string, string>} */
  const dataUrlCache = new Map();

  /**
   * @param {string} artKey
   * @returns {boolean}
   */
  function hasArt(artKey) {
    return typeof artKey === 'string' && Object.prototype.hasOwnProperty.call(BAKED_PHASE0_CARD_ART, artKey);
  }

  /**
   * @param {string} artKey
   * @returns {string | null}
   */
  function getCardArtDataUrl(artKey) {
    if (!hasArt(artKey)) return null;
    let cached = dataUrlCache.get(artKey);
    if (!cached) {
      cached = svgToDataUrl(BAKED_PHASE0_CARD_ART[artKey]);
      dataUrlCache.set(artKey, cached);
    }
    return cached;
  }

  /**
   * Returns an inline SVG string with automatically uniquified internal IDs
   * for razor-sharp vector rendering at any DPR.
   *
   * @param {string} artKey
   * @returns {string | null}
   */
  function getCardArtSvg(artKey) {
    if (!hasArt(artKey)) return null;
    return uniquifyCardSvgIds(BAKED_PHASE0_CARD_ART[artKey]);
  }

  /**
   * @returns {readonly string[]}
   */
  function listPhase0Keys() {
    return PHASE0_CARD_KEYS;
  }

  /**
   * Returns all 36 baked art keys (Phase 0 + Phase 1).
   * @returns {readonly string[]}
   */
  function listBakedKeys() {
    return ALL_BAKED_KEYS;
  }

  /**
   * @param {string} artKey
   */
  function getMeta(artKey) {
    if (!hasArt(artKey)) return null;
    return BAKED_PHASE0_META[artKey] || null;
  }

  /**
   * Applies ultra-light inner-frame contrast polish onto unbaked legacy SVG card art
   * containers (zero desaturation, zero medieval paper tint), so legacy modern-crypto
   * SVG cards harmonize seamlessly with the 36 newly baked hero-integrated cards while
   * keeping protected real-person photos and animated GIFs completely untouched.
   *
   * @param {HTMLElement | null} clipEl
   * @param {string} [cardType]
   */
  function enhanceUnbakedArtContainer(clipEl, cardType) {
    if (!clipEl) return;
    // Never alter protected real-person photos or animated GIFs
    if (clipEl.querySelector('.card-art-photo-wrap, .card-art-gif-wrap')) {
      clipEl.classList.remove('cs-opt-unbaked-art');
      const existingWash = clipEl.querySelector('.cs-opt-art-wash');
      if (existingWash) existingWash.remove();
      return;
    }
    clipEl.classList.add('cs-opt-unbaked-art');
    let wash = clipEl.querySelector('.cs-opt-art-wash');
    if (!wash) {
      wash = document.createElement('div');
      wash.className = 'cs-opt-art-wash';
      wash.setAttribute('aria-hidden', 'true');
      clipEl.appendChild(wash);
    }
    if (cardType) {
      wash.dataset.cardType = cardType;
    }
  }

  return {
    hasArt,
    getCardArtDataUrl,
    getCardArtSvg,
    listPhase0Keys,
    listBakedKeys,
    getMeta,
    enhanceUnbakedArtContainer,
  };
}
