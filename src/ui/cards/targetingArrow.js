/**
 * Slay the Spire Signature 18-Node Segmented Quadratic Bézier Targeting Arrow
 *
 * - Independent fullscreen SVG overlay (`pointer-events: none`)
 * - 17 progressively enlarging hand-inked chevron segments along a parabolic
 *   quadratic Bézier curve + 1 sharp hand-drawn arrowhead at node 18
 * - Unlocked: matte ivory & antique bronze (#e3d9bf -> #9e8352) with #140f0d ink stroke
 * - Locked on target: matte dark blood-red (#cfa094 -> #8f2924 -> #4a1211) with tightened arc
 * - Zero neon blur glow; crisp hand-inked StS silhouette with lightweight dark offset shadow
 * - Zero per-frame DOM allocations; rAF automatically stops when hidden
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const NODE_COUNT = 17; // 17 body nodes + 1 arrowhead = 18 total nodes
const OVERLAY_ID = 'cs-opt-targeting-arrow-overlay';
const STYLE_ID = 'cs-opt-targeting-arrow-style';

function ensureArrowStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
#${OVERLAY_ID} {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  pointer-events: none;
  z-index: 94;
  overflow: visible;
  display: none;
}
#${OVERLAY_ID}.is-visible {
  display: block;
}
`;
  document.head.appendChild(style);
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

// Legacy flushCardDragFrame is already frame-limited. If it is queued, show()
// will draw the latest pointer position before paint, including on touch devices.
export function createTargetingArrow(isDragFramePending = () => false) {
  ensureArrowStyles();
  let motionQuery;
  try {
    motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  } catch {
    // Some webviews do not expose matchMedia.
  }
  motionQuery?.addEventListener?.('change', onMotionChange);
  const nodeTransforms = new Array(NODE_COUNT);
  let headTransform = '';
  let endXText = '';
  let endYText = '';
  let renderedLocked = null;

  /** @type {SVGSVGElement | null} */
  let svg = null;
  /** @type {SVGPathElement | null} */
  let spinePath = null;
  /** @type {SVGGElement[]} */
  let nodeGroups = [];
  /** @type {SVGPathElement[]} */
  let nodeShapes = [];
  /** @type {SVGPathElement[]} */
  let nodeHighlights = [];
  /** @type {SVGGElement | null} */
  let headGroup = null;
  /** @type {SVGPathElement | null} */
  let headShape = null;
  /** @type {SVGPathElement | null} */
  let headCore = null;
  /** @type {SVGCircleElement | null} */
  let lockRing = null;

  let visible = false;
  let destroyed = false;
  let rafId = 0;

  let curStartX = 0;
  let curStartY = 0;
  let curEndX = 0;
  let curEndY = 0;
  let curLocked = false;

  function ensureMounted() {
    if (svg && svg.isConnected) return;
    if (typeof document === 'undefined' || !document.body) return;

    const existing = document.getElementById(OVERLAY_ID);
    if (existing) existing.remove();

    svg = /** @type {SVGSVGElement} */ (
      createSvgEl('svg', {
        id: OVERLAY_ID,
        'aria-hidden': 'true',
      })
    );

    renderedLocked = null;
    const defs = createSvgEl('defs');
    defs.innerHTML = `
      <linearGradient id="cs-ta-bronze" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#e8dfc6"/>
        <stop offset="50%" stop-color="#a68b58"/>
        <stop offset="100%" stop-color="#59462a"/>
      </linearGradient>
      <linearGradient id="cs-ta-blood" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#d49e92"/>
        <stop offset="44%" stop-color="#962b26"/>
        <stop offset="100%" stop-color="#4a1312"/>
      </linearGradient>
      <filter id="cs-ta-shadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="2.5" stdDeviation="1.6" flood-color="#0d0807" flood-opacity="0.72"/>
      </filter>
    `;
    svg.appendChild(defs);

    // Subtle matte dark-ink under-shadow spline linking the 18 nodes
    spinePath = /** @type {SVGPathElement} */ (
      createSvgEl('path', {
        fill: 'none',
        stroke: 'rgba(20, 15, 13, 0.36)',
        'stroke-width': '4.5',
        'stroke-linecap': 'round',
      })
    );
    svg.appendChild(spinePath);

    // Pre-allocate 17 hand-inked chevron nodes
    nodeGroups = [];
    nodeShapes = [];
    nodeHighlights = [];
    const nodesLayer = createSvgEl('g', { filter: 'url(#cs-ta-shadow)' });
    for (let i = 0; i < NODE_COUNT; i++) {
      const g = /** @type {SVGGElement} */ (createSvgEl('g', {
        opacity: (0.62 + i / (NODE_COUNT - 1) * 0.38).toFixed(2),
      }));
      const shape = /** @type {SVGPathElement} */ (
        createSvgEl('path', {
          // Hand-inked tapered chevron segment pointing along +X
          d: 'M-9,-7.5 L2,-6.5 L11,0 L2,6.5 L-9,7.5 L-4,0 Z',
          fill: 'url(#cs-ta-bronze)',
          stroke: '#140f0d',
          'stroke-width': '2.4',
          'stroke-linejoin': 'round',
        })
      );
      const hi = /** @type {SVGPathElement} */ (
        createSvgEl('path', {
          d: 'M-5,-4.4 L2,-3.6 L7.2,0',
          fill: 'none',
          stroke: '#ebe3cc',
          'stroke-width': '1.25',
          'stroke-linecap': 'round',
          opacity: '0.72',
        })
      );
      g.appendChild(shape);
      g.appendChild(hi);
      nodesLayer.appendChild(g);
      nodeGroups.push(g);
      nodeShapes.push(shape);
      nodeHighlights.push(hi);
    }
    svg.appendChild(nodesLayer);

    // Target lock matte hand-inked reticle ring (visible only when locked on an enemy)
    lockRing = /** @type {SVGCircleElement} */ (
      createSvgEl('circle', {
        r: '22',
        fill: 'none',
        stroke: '#9e2e29',
        'stroke-width': '2.6',
        'stroke-dasharray': '9 6',
        opacity: '0',
        filter: 'url(#cs-ta-shadow)',
      })
    );
    svg.appendChild(lockRing);

    // Node 18: Sharp hand-drawn matte forged arrowhead
    headGroup = /** @type {SVGGElement} */ (createSvgEl('g', { filter: 'url(#cs-ta-shadow)' }));
    headShape = /** @type {SVGPathElement} */ (
      createSvgEl('path', {
        d: 'M-18,-15 L22,0 L-18,15 L-9,0 Z',
        fill: 'url(#cs-ta-bronze)',
        stroke: '#140f0d',
        'stroke-width': '2.9',
        'stroke-linejoin': 'round',
      })
    );
    headCore = /** @type {SVGPathElement} */ (
      createSvgEl('path', {
        d: 'M-9,-7 L14,0 L-9,7 L-4,0 Z',
        fill: '#e6dcc2',
        opacity: '0.46',
      })
    );
    headGroup.appendChild(headShape);
    headGroup.appendChild(headCore);
    svg.appendChild(headGroup);

    document.body.appendChild(svg);
  }

  /**
   * Evaluates quadratic Bézier position and tangent angle at parameter t in [0, 1].
   */
  function evalQuadBezier(p0x, p0y, cx, cy, p2x, p2y, t) {
    const u = 1 - t;
    const x = u * u * p0x + 2 * u * t * cx + t * t * p2x;
    const y = u * u * p0y + 2 * u * t * cy + t * t * p2y;
    const dx = 2 * u * (cx - p0x) + 2 * t * (p2x - cx);
    const dy = 2 * u * (cy - p0y) + 2 * t * (p2y - cy);
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    return { x, y, angleDeg };
  }

  // Keep the constant parts of each transform while the pointer is stationary.
  function updateGeometry() {
    const x0 = curStartX;
    const y0 = curStartY;
    const x2 = curEndX;
    const y2 = curEndY;
    const locked = curLocked;
    const dx = x2 - x0;
    const dy = y2 - y0;
    const archLift = Math.max(90, Math.min(270, Math.hypot(dx, dy) * (locked ? 0.3 : 0.36)));
    const cx = x0 + dx * (locked ? 0.44 : 0.4);
    const cy = Math.min(y0, y2) - archLift;

    endXText = x2.toFixed(1);
    endYText = y2.toFixed(1);
    spinePath.setAttribute('d', `M${x0.toFixed(1)},${y0.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${endXText},${endYText}`);
    for (let i = 0; i < NODE_COUNT; i++) {
      const t = 0.055 + i / (NODE_COUNT - 1) * 0.85;
      const pt = evalQuadBezier(x0, y0, cx, cy, x2, y2, t);
      nodeTransforms[i] = `translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)}) rotate(${pt.angleDeg.toFixed(1)})`;
    }
    const endPt = evalQuadBezier(x0, y0, cx, cy, x2, y2, 0.995);
    headTransform = `translate(${endXText},${endYText}) rotate(${endPt.angleDeg.toFixed(1)})`;
    if (locked) {
      lockRing.setAttribute('cx', endXText);
      lockRing.setAttribute('cy', endYText);
    }
    if (renderedLocked === locked) return;
    renderedLocked = locked;
    spinePath.setAttribute('stroke', locked ? 'rgba(92, 22, 20, 0.36)' : 'rgba(20, 15, 13, 0.3)');
    const fillRef = locked ? 'url(#cs-ta-blood)' : 'url(#cs-ta-bronze)';
    const hiColor = locked ? '#deb5ab' : '#ebe3cc';
    for (let i = 0; i < NODE_COUNT; i++) {
      nodeShapes[i].setAttribute('fill', fillRef);
      nodeHighlights[i].setAttribute('stroke', hiColor);
    }
    headShape.setAttribute('fill', fillRef);
    headCore.setAttribute('fill', locked ? '#deb5ab' : '#e6dcc2');
    if (!locked) lockRing.setAttribute('opacity', '0');
  }

  function renderFrame(nowMs) {
    const reduced = motionQuery?.matches;
    const tSec = nowMs * 0.001;
    const locked = curLocked;
    const pulse = reduced ? 0 : Math.sin(tSec * (locked ? 7.5 : 3.6));
    for (let i = 0; i < NODE_COUNT; i++) {
      const frac = i / (NODE_COUNT - 1);
      const wave = reduced ? 0 : Math.sin(tSec * 5.2 - i * 0.5) * (locked ? 0.06 : 0.03);
      const scale = (0.44 + frac * 0.64) * (locked ? 1.06 : 1.0) + wave;
      nodeGroups[i].setAttribute('transform', `${nodeTransforms[i]} scale(${scale.toFixed(3)})`);
    }

    const headScale = locked ? 1.2 + pulse * 0.07 : 1.05 + pulse * 0.025;
    headGroup.setAttribute('transform', `${headTransform} scale(${headScale.toFixed(3)})`);
    if (locked) {
      lockRing.setAttribute('r', (20 + pulse * 2.5).toFixed(1));
      lockRing.setAttribute('opacity', (0.72 + pulse * 0.16).toFixed(2));
      lockRing.setAttribute('transform', `rotate(${(tSec * 40).toFixed(1)} ${endXText} ${endYText})`);
    }
    if (!reduced) rafId = requestAnimationFrame(loop);
  }

  function loop(nowMs) {
    rafId = 0;
    if (destroyed || !visible || isDragFramePending()) return;
    renderFrame(nowMs);
  }

  function onMotionChange() {
    if (!visible) return;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    renderFrame(performance.now());
  }

  /**
   * Displays or updates the 18-node targeting arrow.
   *
   * @param {number} startX
   * @param {number} startY
   * @param {number} endX
   * @param {number} endY
   * @param {boolean} locked
   */
  function show(startX, startY, endX, endY, locked) {
    if (destroyed) return;
    ensureMounted();
    if (!svg) return;

    const changed = renderedLocked !== Boolean(locked) ||
      curStartX !== startX || curStartY !== startY || curEndX !== endX || curEndY !== endY;
    curStartX = startX;
    curStartY = startY;
    curEndX = endX;
    curEndY = endY;
    curLocked = Boolean(locked);

    if (!visible || !svg.classList.contains('is-visible')) {
      visible = true;
      svg.classList.add('is-visible');
    } else if (!changed && (rafId || motionQuery?.matches)) {
      return;
    }

    if (changed) updateGeometry();
    // Also cover the reverse callback order (drag flush before animation).
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    renderFrame(performance.now());
  }

  function hide() {
    visible = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (svg) {
      svg.classList.remove('is-visible');
    }
  }

  function destroy() {
    destroyed = true;
    motionQuery?.removeEventListener?.('change', onMotionChange);
    hide();
    if (svg && svg.parentNode) {
      svg.parentNode.removeChild(svg);
    }
    svg = null;
    spinePath = null;
    nodeGroups = [];
    nodeShapes = [];
    nodeHighlights = [];
    headGroup = null;
    headShape = null;
    headCore = null;
    lockRing = null;
  }

  return {
    show,
    hide,
    destroy,
  };
}
