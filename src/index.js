import { createStorageAdapter } from './platform/storageIsolation.js';
import { createIconProvider } from './ui/icons/iconRegistry.js';
import { enhanceParchmentMap } from './ui/map/parchmentMap.js';
import { mountQualityHud } from './ui/materials/qualityHud.js';
import { createPainterlyCardArtProvider } from './ui/cards/painterlyArt.js';
import { createCardPhysicsController } from './ui/cards/cardPhysics.js';
import { createTargetingArrow } from './ui/cards/targetingArrow.js';
import { createPhase0Renderer } from './render/Renderer.js';
import { LayoutBridge } from './bridge/LayoutBridge.js';
import { RenderBridge, legacyRun, legacyScreen } from './bridge/RenderBridge.js';
import { installLegacyHooks, startPhase0Benchmark } from './bridge/legacyHooks.js';
import { createHookBus } from './core/hooks/HookBus.js';
import { createActionQueue } from './core/engine/ActionQueue.js';
import { createEnchantmentSystem } from './core/enchantments/EnchantmentSystem.js';
import { MultiStreamRng, createMultiStreamRng } from './core/rng/MultiStreamRng.js';
import * as damagePreview from './core/cards/damagePreview.js';
import { installCoreRuntimeBridge } from './core/hooks/legacyPowerRelicHooks.js';
import { installOptContentPack } from './core/content/optContentPack.js';

const QUALITY_KEY = 'cs_quality_mode_v1';
const isQuality = value => value === 'high' || value === 'eco' || value === 'compat';

function createDirectStorageAdapter() {
  const safeStore = () => {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; }
    catch { return null; }
  };
  return {
    prefix: '',
    getItem(key) {
      try { return safeStore()?.getItem(key) ?? null; }
      catch { return null; }
    },
    setItem(key, value) {
      try { safeStore()?.setItem(key, String(value)); }
      catch { /* Ignore storage quota / private mode failures. */ }
    },
    removeItem(key) {
      try { safeStore()?.removeItem(key); }
      catch { /* Ignore storage errors. */ }
    },
    hasLegacyData() { return false; },
    importFromLegacy() { return { copied: 0, skipped: 0 }; },
    installGlobalInterceptor() {},
  };
}

function bootstrap() {
  const storage = createDirectStorageAdapter();
  const hookBus = createHookBus();
  const actionQueue = createActionQueue();
  const enchantSystem = createEnchantmentSystem({ hookBus });

  const scene = typeof document !== 'undefined' && typeof document.querySelector === 'function'
    ? document.querySelector('#scr-combat .dungeon-scene')
    : null;
  const hasBrowserDom = Boolean(
    scene &&
    typeof scene.prepend === 'function' &&
    document.head &&
    typeof document.head.appendChild === 'function' &&
    document.body &&
    typeof document.body.appendChild === 'function'
  );

  if (!hasBrowserDom) {
    const coreBridge = installCoreRuntimeBridge({
      hookBus,
      actionQueue,
      enchantSystem,
      rngManager: { MultiStreamRng, createMultiStreamRng },
      damagePreview,
    });
    installOptContentPack({
      hookBus,
      enchantSystem,
      getActiveAttackCard: coreBridge.getActiveAttackCard,
    });
    window.CSOpt = {
      storage,
      enchantments: enchantSystem,
      hooks: hookBus,
      actionQueue,
      getRng: coreBridge.getRng,
      getCoreDiagnostics: coreBridge.getDiagnostics,
      getDiagnostics: () => ({ backend: 'unmounted', quality: 'compat', fps: 0, activeParticles: 0, activeRigs: 0, activeDecals: 0, contextLostCount: 0, theme: 'corridor' }),
    };
    return;
  }

  const requested = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('quality') : null;
  const saved = storage.getItem(QUALITY_KEY);
  const initial = isQuality(requested) ? requested : isQuality(saved) ? saved : 'high';
  document.body.dataset.quality = initial;
  const icons = createIconProvider();
  const artProvider = createPainterlyCardArtProvider();
  const cardPhysics = createCardPhysicsController();
  const targetingArrow = createTargetingArrow(() =>
    typeof activeDrag !== 'undefined' && !!activeDrag?.needsTarget && !!activeDrag.rafId);
  const layout = new LayoutBridge();
  const renderer = createPhase0Renderer(initial);
  const bridge = new RenderBridge(renderer, layout);
  const host = document.createElement('div');
  host.id = 'cs-opt-stage-host';
  host.setAttribute('aria-hidden', 'true');
  host.hidden = true;
  // Keep legacy hit areas, captions and intro overlays intact. The renderer
  // composites these same portraits and ally sprites into its own scene.
  const layers = document.createElement('style');
  layers.textContent = `
    .cs-opt-bar-icon { width:1.1em; height:1.1em; pointer-events:none }
    #sts-relic-bar .relic-icon > .cs-opt-relic { width:88%; height:88%; pointer-events:none }
  `;
  document.head.appendChild(layers);
  scene.prepend(host);
  let mounted = false;

  function fallback(error) {
    mounted = false;
    renderer.destroy();
    host.hidden = true;
    document.body.classList.remove('cs-opt-stage-active');
    console.warn('[Phase 0] 已恢復原版戰鬥畫面', error);
  }

  /** @param {import('./bridge/contracts.js').LayoutState} [measured] */
  function syncStage(measured) {
    const screen = legacyScreen();
    const theme = typeof getActiveSceneTheme === 'function' ? getActiveSceneTheme() : 'corridor';
    const active = mounted && screen === 'scr-combat' && !!legacyRun()?.combat && theme !== 'void';
    host.hidden = !active;
    document.body.classList.toggle('cs-opt-stage-active', active);
    if (!mounted) return;
    try {
      // LayoutBridge already publishes the measured state. A combat commit
      // consumes it and resizes the backing store once.
      if (active && !measured) layout.measure();
      bridge.syncFromLegacy(screen, { stageActive: active });
    } catch (error) { fallback(error); }
  }

  installLegacyHooks({ bridge, layout, icons, artProvider, cardPhysics, targetingArrow, syncStage });
  const coreBridge = installCoreRuntimeBridge({
    hookBus,
    actionQueue,
    enchantSystem,
    rngManager: { MultiStreamRng, createMultiStreamRng },
    damagePreview,
    // The core calls this immediately after the hooked renderCombat().
    onRenderSync: () => hud?.update?.(),
  });
  installOptContentPack({
    hookBus,
    enchantSystem,
    getActiveAttackCard: coreBridge.getActiveAttackCard,
  });

  layout.subscribe(syncStage);
  const enableDebugHud =
    typeof location !== 'undefined' && new URLSearchParams(location.search).get('debugHud') === '1';
  let hud = null;
  /** @param {import('./bridge/contracts.js').QualityMode} mode */
  const setQuality = mode => {
    if (!isQuality(mode)) return;
    renderer.setQuality(mode);
    document.body.dataset.quality = mode;
    document.body.classList.toggle('cs-opt-quality-eco', mode === 'eco');
    storage.setItem(QUALITY_KEY, mode);
    const fan = document.getElementById('hand-fan');
    if (fan && legacyScreen() === 'scr-combat') cardPhysics.syncHand(fan);
    hud?.update?.();
    window.syncQualityModeUI?.(mode);
  };
  document.body.classList.toggle('cs-opt-quality-eco', initial === 'eco');
  if (enableDebugHud) {
    hud = mountQualityHud({
      getRenderer: () => renderer, storage, onQualityChange: setQuality,
      getCoreDiagnostics: () => coreBridge.getDiagnostics(),
      onBenchmark: preset => {
        startPhase0Benchmark(preset).catch(error => {
          console.warn('[Phase 0]', error);
          window.showFsToast?.('標竿戰鬥啟動失敗');
        });
      },
    });
  }
  window.CSOpt = {
    renderer, bridge, layout, storage, icons, artProvider, startPhase0Benchmark, setQuality,
    enchantments: enchantSystem, hooks: hookBus, actionQueue,
    getRng: coreBridge.getRng,
    getCoreDiagnostics: coreBridge.getDiagnostics,
    enhanceParchmentMap: () => enhanceParchmentMap(icons),
    getDiagnostics: () => renderer.getDiagnostics(),
  };
  window.syncQualityModeUI?.(initial);
  // The debug HUD polls diagnostics only when explicitly enabled (?debugHud=1).
  if (hud) {
    window.setInterval(() => { if (!document.hidden) hud.update(); }, 750);
  }
  Promise.resolve().then(() => renderer.mount(host)).then(() => {
    mounted = true;
    syncStage();
    hud?.update?.();
  }).catch(fallback);
}

if (!window.CSOpt) bootstrap();
