/** @typedef {import('./contracts.js').LayoutState} LayoutState */
/** @typedef {import('./contracts.js').RectCSS} RectCSS */
/** @callback Listener
 * @param {LayoutState} layout
 * @returns {void}
 */

/** @param {DOMRect} bounds @param {RectCSS} [origin] @returns {RectCSS} */
function rect({ left, top, width, height }, origin) {
  const x = left - (origin?.x ?? 0);
  const y = top - (origin?.y ?? 0);
  return Object.freeze({ x, y, width, height, cx: x + width / 2, cy: y + height / 2, bottomY: y + height });
}

// Only stageRect is viewport-relative. All actor and effect coordinates are local CSS pixels.
export class LayoutBridge {
  /** @type {Set<Listener>} */ listeners = new Set();
  /** @type {Set<Element>} */ observed = new Set();
  /** @type {ResizeObserver | undefined} */ observer;
  frame = 0;
  /** @type {LayoutState} */ state;

  schedule = () => {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const layout = this.measure();
      for (const notify of this.listeners) notify(layout);
    });
  };

  constructor() {
    if (typeof ResizeObserver !== 'undefined') this.observer = new ResizeObserver(this.schedule);
    window.addEventListener('resize', this.schedule);
    window.addEventListener('orientationchange', this.schedule);
    window.visualViewport?.addEventListener('resize', this.schedule);
    window.visualViewport?.addEventListener('scroll', this.schedule);
    this.state = this.measure();
  }

  get current() { return this.state; }

  // Explicit reads are synchronous. Only observer/viewport events notify subscribers,
  // so a renderCombat hook can measure then commit exactly once.
  measure() {
    const stage = document.querySelector('#scr-combat .dungeon-scene');
    const box = stage?.getBoundingClientRect();
    const stageRect = rect(box?.width && box.height ? box : new DOMRect(0, 0, innerWidth, innerHeight));
    const { width, height } = stageRect;
    const watched = new Set();
    if (stage) watched.add(stage);
    /** @param {Element | null | undefined} el */
    const anchor = (el) => {
      if (!el) return null;
      watched.add(el);
      const bounds = el.getBoundingClientRect();
      return bounds.width && bounds.height ? rect(bounds, stageRect) : null;
    };
    const heroAnchor = anchor(stage?.querySelector('#hero-sprite'));
    const petAnchor = anchor(stage?.querySelector('#pet-sprite'));
    /** @type {Record<string, RectCSS>} */ const enemyAnchors = Object.create(null);
    /** @type {Record<string, RectCSS>} */ const allyAnchors = Object.create(null);
    stage?.querySelectorAll('.enemy-unit').forEach(unit => {
      const uid = unit.getAttribute('data-uid') || unit.id.replace(/^enemy-/, '');
      const layer = unit.querySelector(':scope > svg, .lee-combat-art, .wang-primordial-art, .mingen-combat-art');
      const bounds = anchor(layer) ?? anchor(unit);
      if (uid && bounds) enemyAnchors[uid] = bounds;
    });
    stage?.querySelectorAll('.party-ally[data-ally-id]').forEach(unit => {
      const bounds = anchor(unit.querySelector('.party-sprite')) ?? anchor(unit);
      const id = unit.getAttribute('data-ally-id');
      if (id && bounds) allyAnchors[id] = bounds;
    });
    for (const el of this.observed) {
      if (!watched.has(el)) {
        this.observer?.unobserve(el);
        this.observed.delete(el);
      }
    }
    for (const el of watched) {
      if (!this.observed.has(el)) {
        this.observer?.observe(el);
        this.observed.add(el);
      }
    }
    const css = getComputedStyle(document.documentElement);
    return this.state = Object.freeze({
      width, height, dpr: window.devicePixelRatio || 1,
      safeTop: parseFloat(css.getPropertyValue('--safe-t')) || 0,
      safeBottom: parseFloat(css.getPropertyValue('--safe-b')) || 0,
      isLandscape: width > height, isMobile: Math.min(width, height) <= 600 || matchMedia('(pointer: coarse)').matches,
      stageRect, heroAnchor, petAnchor,
      enemyAnchors: Object.freeze(enemyAnchors), allyAnchors: Object.freeze(allyAnchors),
    });
  }

  /** @param {Listener} cb */
  subscribe(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  destroy() {
    window.removeEventListener('resize', this.schedule);
    window.removeEventListener('orientationchange', this.schedule);
    window.visualViewport?.removeEventListener('resize', this.schedule);
    window.visualViewport?.removeEventListener('scroll', this.schedule);
    this.observer?.disconnect();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.listeners.clear();
    this.observed.clear();
  }
}
