// Keep the legacy fan as the source of layout and hit targets. Only write the
// endpoints when the selection changes. The compositor handles interruptions.
const STYLE_ID = 'cs-opt-card-physics-style';

function ensurePhysicsStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.hand-fan.cs-opt-physics-active .sts-card {
  transition: transform 175ms cubic-bezier(.2,.72,.22,1), opacity 120ms ease;
  will-change: transform;
}
.hand-fan.cs-opt-physics-active .sts-card.cs-opt-hovered {
  transition: transform 155ms cubic-bezier(.18,.7,.24,1), opacity 120ms ease;
}
/* Catch the narrow gaps that open as adjacent cards slide aside. The
   cards themselves still own every click and drag within their outlines. */
.hand-fan.cs-opt-physics-active:not(.is-dragging):has(> .cs-opt-hovered)::before {
  content: '';
  position: absolute;
  inset: 0 5%;
  pointer-events: auto;
}
/* Keep the pointer inside the original footprint while the card lifts. */
.hand-fan.cs-opt-physics-active:not(.is-dragging) .sts-card.cs-opt-hovered::after,
.hand-fan:not(.cs-opt-physics-active):not(.is-dragging) .sts-card:hover:not(.unplayable)::after {
  content: '';
  position: absolute;
  inset: 0 -4px -54px;
  z-index: -1;
}
.card-pick-row .sts-card-static:hover::after {
  content: '';
  position: absolute;
  inset: 0 0 -9px;
  z-index: -1;
}
@media (prefers-reduced-motion: reduce) {
  .hand-fan .sts-card, .card-pick-row .sts-card-static {
    transition: none !important;
  }
}
`;
  document.head.appendChild(style);
}

/**
 * Checks whether reduced motion or compat fallback mode is active.
 */
function isReducedOrCompatMode(motionQuery) {
  if (typeof document === 'undefined' || motionQuery?.matches) return true;
  const root = document.documentElement;
  if (root && (root.dataset.quality === 'compat' || root.classList.contains('compat-mode'))) {
    return true;
  }
  if (document.body && (document.body.dataset.quality === 'compat' || document.body.classList.contains('compat-mode'))) {
    return true;
  }
  return false;
}

/**
 * Parses legacy `layoutHandFan()` inline transform:
 * `translate3d(0px, Ypx, 0px) rotate(Adeg) scale(S)`
 * Clamps parsed baseline values so our own hover/3D transform can NEVER feed back
 * into an exponential scale loop.
 *
 * @param {string} transformStr
 */
function parseLegacyBaseTransform(transformStr) {
  let dropY = 0;
  let rotZ = 0;
  let scale = 1;
  if (!transformStr) return { dropY, rotZ, scale };

  const tMatch = transformStr.match(/translate3d\(\s*[-0-9.]+px,\s*([-0-9.]+)px/);
  if (tMatch) dropY = clamp(parseFloat(tMatch[1]) || 0, -40, 140);

  const rMatch = transformStr.match(/rotate\(\s*([-0-9.]+)deg\)/);
  if (rMatch) rotZ = clamp(parseFloat(rMatch[1]) || 0, -35, 35);

  const sMatch = transformStr.match(/scale\(\s*([-0-9.]+)\)/);
  if (sMatch) scale = clamp(parseFloat(sMatch[1]) || 1, 0.55, 1.05);

  return { dropY, rotZ, scale };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function createCardPhysicsController() {
  ensurePhysicsStyles();
  const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  motionQuery?.addEventListener?.('change', onMotionChange);

  let boundFan = null;
  let handCards = [];
  let hoveredCard = null;
  let layoutKey;
  let reduced = false;
  let destroyed = false;
  const cardStates = new Map();

  function onMotionChange() {
    if (boundFan) syncHand(boundFan);
  }

  function setHover(next) {
    if (boundFan && boundFan.dataset.layout !== layoutKey) syncHand(boundFan);
    if (hoveredCard === next) return;
    hoveredCard?.classList.remove('cs-opt-hovered');
    hoveredCard = next;
    hoveredCard?.classList.add('cs-opt-hovered');
    applySelection();
  }

  function onFanPointerMove(ev) {
    if (ev.pointerType === 'touch' || ev.target === boundFan || boundFan.classList.contains('is-dragging')) return;
    const target = ev.target instanceof Element ? ev.target.closest('.sts-card') : null;
    setHover(target instanceof HTMLElement && boundFan.contains(target) &&
      !target.classList.contains('unplayable') && !target.classList.contains('dragging-source')
      ? target : null);
  }

  function onFanPointerLeave() {
    setHover(null);
  }

  function bindFanEvents(fanEl) {
    if (boundFan === fanEl) return;
    if (boundFan) {
      boundFan.removeEventListener('pointermove', onFanPointerMove);
      boundFan.removeEventListener('pointerleave', onFanPointerLeave);
      boundFan.classList.remove('cs-opt-physics-active');
    }
    boundFan = fanEl;
    if (boundFan) {
      boundFan.addEventListener('pointermove', onFanPointerMove, { passive: true });
      boundFan.addEventListener('pointerleave', onFanPointerLeave, { passive: true });
    }
  }

  function restoreCard(el, state) {
    if (el.style.transform === state.lastWritten) {
      el.style.transform = state.base;
      el.style.zIndex = state.z;
    }
  }

  function applySelection() {
    if (!boundFan || reduced) return;
    const index = boundFan.classList.contains('is-dragging') ? -1 : handCards.indexOf(hoveredCard);
    for (let i = 0; i < handCards.length; i++) {
      const el = handCards[i];
      const st = cardStates.get(el);
      const diff = index >= 0 && Math.abs(i - index) <= 2 ? i - index : null;
      if (st.pose === diff) continue;
      st.pose = diff;
      if (diff === null) {
        restoreCard(el, st);
      } else {
        const near = Math.abs(diff) === 1;
        const x = near ? 24 * diff : 11 * Math.sign(diff);
        const y = diff ? st.dropY : -48;
        const angle = diff ? st.rotZ + (near ? 1.2 : .5) * Math.sign(diff) : 0;
        const scale = diff ? st.scale : Math.max(1.16, st.scale * 1.18);
        el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0px) rotate(${angle.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        el.style.zIndex = diff ? st.z : '95';
      }
      st.lastWritten = el.style.transform;
    }
  }

  function syncHand(fanEl) {
    if (destroyed || !fanEl) return;
    bindFanEvents(fanEl);
    layoutKey = fanEl.dataset.layout;
    reduced = isReducedOrCompatMode(motionQuery);
    fanEl.classList.toggle('cs-opt-physics-active', !reduced);
    handCards = Array.from(fanEl.children).filter(
      node => node instanceof HTMLElement && node.classList.contains('sts-card')
    );
    if (hoveredCard && (!handCards.includes(hoveredCard) || hoveredCard.classList.contains('unplayable'))) {
      hoveredCard.classList.remove('cs-opt-hovered');
      hoveredCard = null;
    }
    for (const [el, state] of cardStates) {
      if (reduced || !handCards.includes(el)) {
        restoreCard(el, state);
        cardStates.delete(el);
      }
    }
    if (reduced) return;
    for (const el of handCards) {
      // Layout may change while a card is raised. Read only inline endpoints,
      // never the intermediate transform or the scaled bounding rectangle.
      const base = el.style.transform;
      const previous = cardStates.get(el);
      if (previous?.lastWritten === base) continue;
      const z = previous && el.style.zIndex === '95' ? previous.z : el.style.zIndex;
      cardStates.set(el, { ...parseLegacyBaseTransform(base), base, z,
        lastWritten: base, pose: null });
    }
    applySelection();
  }

  function setDragging(el) {
    if (el) setHover(null);
  }

  function destroy() {
    destroyed = true;
    motionQuery?.removeEventListener?.('change', onMotionChange);
    bindFanEvents(null);
    setHover(null);
    for (const [el, state] of cardStates) restoreCard(el, state);
    cardStates.clear();
    handCards = [];
  }
  return { syncHand, setDragging, destroy };
}
