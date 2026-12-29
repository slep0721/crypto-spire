/**
 * Collapsible Matte Wrought-Iron Quality & Benchmark HUD for Crypto Spire Optimized Edition.
 * Collapsed by default to a restrained wrought-iron / bronze pill ("優化引擎") so gameplay
 * controls and monsters stay visually dominant on desktop and mobile viewports.
 */
import { createIconProvider } from '../icons/iconRegistry.js';

/**
 * @typedef {import('../../bridge/contracts.js').QualityMode} QualityMode
 * @typedef {import('../../bridge/contracts.js').RendererDiagnostics} RendererDiagnostics
 * @typedef {import('../../platform/storageIsolation.js').StorageAdapter} StorageAdapter
 * @typedef {(
 *   'des_normal'
 *   | 'tdes_normal'
 *   | 'aes_normal'
 *   | 'rsa_normal'
 *   | 'des_elite'
 *   | 'des_lee_boss'
 *   | 'des_wang_boss'
 * )} BenchmarkPreset
 *
 * @typedef {Object} RendererLike
 * @property {QualityMode} quality
 * @property {() => RendererDiagnostics} getDiagnostics
 *
 * @typedef {Object} CoreDiagnostics
 * @property {number} [activeHooks]
 * @property {number} [queuedActions]
 * @property {number} [processedActions]
 * @property {number} [enchantedDeckCount]
 * @property {number} [masterSeed]
 *
 * @typedef {Object} MountQualityHudOptions
 * @property {() => RendererLike | null} getRenderer
 * @property {StorageAdapter} storage
 * @property {(mode: QualityMode) => void} onQualityChange
 * @property {(preset: BenchmarkPreset) => void} [onBenchmark]
 * @property {() => void} [onOpenEnchantAltar]
 * @property {() => CoreDiagnostics | null} [getCoreDiagnostics]
 */

/** @type {ReadonlyArray<{ mode: QualityMode, label: string }>} */
const QUALITY_OPTIONS = [
  { mode: 'high', label: '高畫質' },
  { mode: 'eco', label: '省電' },
  { mode: 'compat', label: '相容' },
];

/** @type {ReadonlyArray<{ id: BenchmarkPreset, label: string, icon: string }>} */
const BENCHMARK_PRESETS = [
  { id: 'des_normal', label: 'DES 衛士', icon: 'relic.ip' },
  { id: 'tdes_normal', label: '3DES 堡壘', icon: 'relic.ede' },
  { id: 'aes_normal', label: 'AES 矩陣師', icon: 'relic.fips' },
  { id: 'rsa_normal', label: 'RSA 密鑰使', icon: 'relic.postmark' },
  { id: 'des_elite', label: '雙菁英', icon: 'map.elite' },
  { id: 'des_lee_boss', label: 'Lee 真人融合', icon: 'map.boss' },
  { id: 'des_wang_boss', label: '王條悟真人融合', icon: 'map.boss' },
];

const QUALITY_STORAGE_KEY = 'cs_quality_mode_v1';

/**
 * @param {'webgl2' | 'canvas2d' | 'unmounted'} backend
 * @returns {string}
 */
function formatBackendLabel(backend) {
  if (backend === 'webgl2') return 'WebGL2';
  if (backend === 'canvas2d') return 'Canvas 2D';
  return '初始化中';
}

/**
 * @param {number | undefined} seed
 * @returns {string}
 */
function formatSeedHex(seed) {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) return '—';
  return `0x${(seed >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

/**
 * Mount the collapsible diagnostics, quality switch, legacy import, and benchmark HUD.
 * @param {MountQualityHudOptions} opts
 * @returns {{ update: () => void, destroy: () => void }}
 */
export function mountQualityHud(opts) {
  const icons = createIconProvider();

  // Remove any stale instance if remounted
  const existing = document.getElementById('cs-opt-hud');
  if (existing) existing.remove();

  const root = document.createElement('div');
  root.id = 'cs-opt-hud';

  const savedQualityRaw = opts.storage?.getItem?.(QUALITY_STORAGE_KEY);
  /** @type {QualityMode} */
  let activeQuality =
    savedQualityRaw === 'high' || savedQualityRaw === 'eco' || savedQualityRaw === 'compat'
      ? savedQualityRaw
      : (opts.getRenderer?.()?.quality ?? 'high');
  let expanded = false;

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'cs-opt-hud-toggle';
  toggleBtn.setAttribute('aria-expanded', 'false');
  toggleBtn.setAttribute('aria-controls', 'cs-opt-hud-panel');
  toggleBtn.innerHTML = `<span class="cs-opt-hud-dot" aria-hidden="true"></span>${icons.render('topbar.settings', { size: 13 })}<span>優化引擎</span>`;

  const panel = document.createElement('div');
  panel.id = 'cs-opt-hud-panel';
  panel.className = 'cs-opt-hud-panel';
  panel.hidden = true;

  // Header
  const header = document.createElement('div');
  header.className = 'cs-opt-hud-header';
  const title = document.createElement('div');
  title.className = 'cs-opt-hud-title';
  title.innerHTML = `${icons.render('topbar.settings', { size: 14 })}<span>渲染診斷與標竿</span>`;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'cs-opt-hud-close';
  closeBtn.setAttribute('aria-label', '收合面板');
  closeBtn.textContent = '×';
  header.appendChild(title);
  header.appendChild(closeBtn);
  panel.appendChild(header);

  // Diagnostics Grid
  const stats = document.createElement('div');
  stats.className = 'cs-opt-hud-stats';

  /**
   * @param {string} label
   * @param {string} initial
   * @returns {HTMLSpanElement}
   */
  const makeStatCell = (label, initial) => {
    const cell = document.createElement('div');
    cell.className = 'cs-opt-stat-cell';
    const lbl = document.createElement('span');
    lbl.className = 'cs-opt-stat-label';
    lbl.textContent = label;
    const val = document.createElement('span');
    val.className = 'cs-opt-stat-val';
    val.textContent = initial;
    cell.appendChild(lbl);
    cell.appendChild(val);
    stats.appendChild(cell);
    return val;
  };

  const backendVal = makeStatCell('渲染後端', '初始化中');
  const fpsVal = makeStatCell('FPS', '--');
  const particleVal = makeStatCell('粒子數', '0');
  const rigVal = makeStatCell('骨骼數', '0');
  const ctxLossVal = makeStatCell('Context Loss', '0');
  const themeVal = makeStatCell('場景主題', '--');
  const coreVal = makeStatCell('核心系統', '—');
  const seedVal = makeStatCell('種子流', '—');
  panel.appendChild(stats);

  // Quality selector
  const qualityWrap = document.createElement('div');
  const qualityLabel = document.createElement('div');
  qualityLabel.className = 'cs-opt-hud-section-label';
  qualityLabel.textContent = '畫質模式';
  const qualityGroup = document.createElement('div');
  qualityGroup.className = 'cs-opt-quality-group';

  /** @type {Map<QualityMode, HTMLButtonElement>} */
  const qualityButtons = new Map();
  /** @param {QualityMode} mode */
  const syncQualityUi = (mode) => {
    activeQuality = mode;
    qualityButtons.forEach((btn, key) => {
      const isActive = key === mode;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
    document.body.classList.toggle('cs-opt-quality-eco', mode === 'eco');
  };

  for (const item of QUALITY_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cs-opt-btn';
    btn.textContent = item.label;
    btn.dataset.quality = item.mode;
    btn.addEventListener('click', () => {
      syncQualityUi(item.mode);
      opts.storage?.setItem?.(QUALITY_STORAGE_KEY, item.mode);
      if (typeof opts.onQualityChange === 'function') opts.onQualityChange(item.mode);
      update();
    });
    qualityButtons.set(item.mode, btn);
    qualityGroup.appendChild(btn);
  }
  syncQualityUi(activeQuality);
  qualityWrap.appendChild(qualityLabel);
  qualityWrap.appendChild(qualityGroup);
  panel.appendChild(qualityWrap);

  // Legacy import section (shown only when legacy save data is detected)
  const importWrap = document.createElement('div');
  importWrap.hidden = true;
  const importBtn = document.createElement('button');
  importBtn.type = 'button';
  importBtn.className = 'cs-opt-btn cs-opt-btn-import';
  importBtn.textContent = '從原版複製進度';
  const importMsg = document.createElement('div');
  importMsg.className = 'cs-opt-import-msg';
  importMsg.hidden = true;
  importBtn.addEventListener('click', () => {
    const res = opts.storage?.importFromLegacy?.(false) ?? { copied: 0, skipped: 0 };
    importMsg.hidden = false;
    importMsg.textContent = `已安全複製 ${res.copied} 項（略過 ${res.skipped} 項既有資料，原版存檔未變動）`;
  });
  importWrap.appendChild(importBtn);
  importWrap.appendChild(importMsg);
  panel.appendChild(importWrap);

  // Benchmark battles (7 presets)
  const benchWrap = document.createElement('div');
  const benchLabel = document.createElement('div');
  benchLabel.className = 'cs-opt-hud-section-label';
  benchLabel.textContent = '標竿戰鬥';
  const benchGrid = document.createElement('div');
  benchGrid.className = 'cs-opt-bench-grid';

  for (const preset of BENCHMARK_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cs-opt-btn cs-opt-btn-bench';
    btn.dataset.benchmark = preset.id;
    btn.innerHTML = `${icons.render(preset.icon, { size: 13 })}<span>${preset.label}</span>`;
    btn.addEventListener('click', () => {
      try {
        if (typeof opts.onBenchmark === 'function') {
          opts.onBenchmark(preset.id);
        }
      } catch (err) {
        console.warn('[QualityHUD] benchmark callback failed:', preset.id, err);
      }
      setExpanded(false);
    });
    benchGrid.appendChild(btn);
  }
  benchWrap.appendChild(benchLabel);
  benchWrap.appendChild(benchGrid);
  panel.appendChild(benchWrap);

  /** @param {boolean} next */
  const setExpanded = (next) => {
    expanded = next;
    panel.hidden = !expanded;
    toggleBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    if (expanded) update();
  };

  toggleBtn.addEventListener('click', () => setExpanded(!expanded));
  closeBtn.addEventListener('click', () => setExpanded(false));

  root.appendChild(toggleBtn);
  root.appendChild(panel);
  document.body.appendChild(root);

  const update = () => {
    const renderer = opts.getRenderer?.();
    if (renderer) {
      const diag = renderer.getDiagnostics();
      toggleBtn.classList.toggle('is-fallback', diag.backend !== 'webgl2');
      if (diag.quality !== activeQuality) syncQualityUi(diag.quality);
      if (!expanded) return;
      backendVal.textContent = formatBackendLabel(diag.backend);
      fpsVal.textContent = diag.fps > 0 ? String(Math.round(diag.fps)) : '--';
      particleVal.textContent = String(diag.activeParticles);
      rigVal.textContent = String(diag.activeRigs);
      ctxLossVal.textContent = String(diag.contextLostCount);
      themeVal.textContent = diag.theme;
    } else {
      backendVal.textContent = '未掛載';
      fpsVal.textContent = '--';
      toggleBtn.classList.add('is-fallback');
    }

    try {
      importWrap.hidden = !opts.storage?.hasLegacyData?.();
    } catch {
      importWrap.hidden = true;
    }

    try {
      const core = typeof opts.getCoreDiagnostics === 'function' ? opts.getCoreDiagnostics() : null;
      if (core) {
        const hooks = Number.isFinite(core.activeHooks) ? core.activeHooks : 0;
        const processed = Number.isFinite(core.processedActions) ? core.processedActions : 0;
        coreVal.textContent = `${hooks} Hook / ${processed} 佇列`;
        seedVal.textContent = formatSeedHex(core.masterSeed);
      } else {
        coreVal.textContent = '—';
        seedVal.textContent = '—';
      }
    } catch {
      coreVal.textContent = '—';
      seedVal.textContent = '—';
    }
  };

  update();

  const destroy = () => {
    root.remove();
  };

  return { update, destroy };
}
