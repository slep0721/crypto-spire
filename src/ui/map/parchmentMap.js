import { legacyParty, legacyRun } from '../../bridge/RenderBridge.js';
import { hasBossMapEmblem, renderBossMapEmblem } from './bossMapIcons.js';

const wax = ['#922f28', '#375775', '#ae792b', '#42634c'];
const symbols = {
  enemy: ['enemy', 'monster'], elite: ['elite'], event: ['event', 'unknown', 'question'],
  shop: ['shop', 'merchant'], rest: ['rest', 'campfire'], treasure: ['treasure', 'chest'], boss: ['boss'],
};

function installPaper() {
  if (document.getElementById('cs-opt-parchment-style')) return;
  const style = document.createElement('style');
  style.id = 'cs-opt-parchment-style';
  style.textContent = `
    .parchment-wrap.cs-opt-paper {
      background:
        var(--cs-opt-paper-noise, none),
        radial-gradient(ellipse at 16% 28%, #87552a20, transparent 28%),
        radial-gradient(ellipse at 82% 77%, #79491f26, transparent 33%),
        linear-gradient(91deg, transparent 48%, #6543210c 49.8%, #fff4d32c 50%, transparent 52%),
        radial-gradient(ellipse at 48% 44%, #e4d6b6 12%, #d5c39f 71%, #bba27c);
      border-color:#8c7452;
      box-shadow:inset 0 0 34px #492b1670, inset 0 0 9px #3b2218a6;
      clip-path:polygon(0 1%,9% .5%,13% 1.1%,16% .4%,29% .8%,41% 0,56% .7%,76% .1%,92% 1%,100% 0,
        99.6% 10%,100% 17%,99.1% 23%,99.8% 24%,100% 43%,99.4% 59%,100% 62%,99.5% 77%,100% 88%,99.4% 100%,
        84% 99.4%,71% 100%,60% 99.5%,56% 100%,41% 99.3%,30% 100%,13% 99.6%,0 100%,
        .6% 86%,.1% 74%,1% 71%,.2% 70%,0 54%,.6% 46%,0 37%,.5% 19%,0 15%);
    }
    .cs-opt-paper .map-act2-banner, .cs-opt-paper .map-boss-caption {
      background:#d9c8a5; color:#492d20 !important; border:1px solid #775b3e !important;
      text-shadow:none; box-shadow:0 1px 0 #fff0c9aa; font-family:var(--sts-serif);
    }
    .cs-opt-paper .map-floor-tag {color:#63452f; font-variant-numeric:tabular-nums}
    .cs-opt-paper .map-svg > path {
      fill:none; stroke:#533924; stroke-linecap:round; stroke-width:2.4;
      stroke-dasharray:5 7 3 6 6 6; opacity:.78;
    }
    .cs-opt-paper .map-svg > path:nth-child(3n) {stroke-dashoffset:6; stroke-width:2}
    .cs-opt-paper .map-svg > path.walked {stroke:#211a15; stroke-width:4.4; stroke-dasharray:9 5 6 5; opacity:1}
    .cs-opt-paper .map-canvas .map-node {
      background:radial-gradient(closest-side,#decdaa 70%,#d9c7a2cf 84%,transparent);
      color:#33251a; border-color:transparent; box-shadow:none; animation:none; filter:none;
    }
    .cs-opt-paper .map-node.visited {opacity:.84}
    .cs-opt-paper .map-node.reachable {opacity:1}
    .cs-opt-paper .map-node.reachable::before {
      content:""; position:absolute; inset:-16%; pointer-events:none;
      background:center/100% 100% no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cg fill='none' stroke='%238f3022' stroke-linecap='round'%3E%3Cpath stroke-width='2.9' d='M45 7C25 -1 1 15 5 37S35 65 51 51Q65 37 55 18Q49 6 30 5'/%3E%3Cpath stroke-width='1.2' d='M10 49C-8 22 25 -6 49 10S54 62 24 57L16 54'/%3E%3C/g%3E%3C/svg%3E");
    }
    .cs-opt-paper .map-node.wing-reachable::before {filter:hue-rotate(190deg)}
    .cs-opt-paper .map-node.mp-voted-mine::before {outline:2px dashed #704516; border-radius:50%}
    .cs-opt-paper .map-node.reachable:is(:hover,:focus-visible)::before {transform:rotate(12deg); transition:transform .2s}
    @media (prefers-reduced-motion:no-preference) {
      .cs-opt-paper .map-node.reachable:not(:hover):not(:focus-visible)::before {
        animation:cs-opt-ink-waver 2.6s steps(4,end) infinite alternate;
      }
      @keyframes cs-opt-ink-waver {from {transform:rotate(-2deg)} to {transform:rotate(3deg) scale(1.035)}}
    }
    .cs-opt-paper .map-visited-mark {
      inset:-6%; width:auto; height:auto; border:none; box-shadow:none; background:none;
      transform:rotate(-8deg); pointer-events:none; color:transparent; font-size:0;
    }
    .cs-opt-paper .map-visited-mark::before, .cs-opt-paper .map-visited-mark::after {
      position:absolute; content:""; height:9%; width:111%; background:#322014c9;
      clip-path:polygon(0 20%,18% 0,82% 24%,100% 5%,93% 86%,28% 96%,5% 72%); transform:rotate(47deg);
    }
    .cs-opt-paper .map-visited-mark::after {transform:rotate(-36deg); height:7%}
    .cs-opt-paper .map-wing-badge {background:#365868; box-shadow:none; border-color:#f1dfba}
    .cs-opt-paper .map-canvas .map-node .map-wing-badge svg {width:86%; height:86%; filter:none}
    .cs-opt-paper .map-wing-hint {background:#334853; border-color:#82959b; color:#fff2d6; box-shadow:0 2px 4px #3d281c55}
    .cs-opt-paper .map-node .cs-opt-map-symbol, .legend-medallion .cs-opt-map-symbol {
      filter:none; color:#33251a; pointer-events:none;
    }
    .cs-opt-paper .map-node.boss-node {
      background:radial-gradient(closest-side,#e7d8b6 62%,#d7c39d9e 82%,transparent);
    }
    .cs-opt-paper .map-node.boss-node .map-boss-icons {
      display:inline-flex; align-items:center; justify-content:center; gap:4px;
    }
    .cs-opt-paper .map-node.boss-node .map-boss-icons .cs-opt-boss-emblem {
      width:68px; height:68px; flex:0 0 auto; pointer-events:none;
      filter:drop-shadow(0 2px 3px #3a231466) drop-shadow(0 0 5px #f4e6c7aa);
      transition:transform .16s ease, filter .16s ease;
    }
    .cs-opt-paper .map-node.boss-node.double-boss-node .map-boss-icons .cs-opt-boss-emblem {
      width:46px; height:46px;
    }
    .cs-opt-paper .map-node.boss-node:is(:hover,:focus-visible) .map-boss-icons .cs-opt-boss-emblem {
      transform:scale(1.07);
      filter:drop-shadow(0 3px 5px #2e190e88) drop-shadow(0 0 8px #f2d594cc);
    }
    .cs-opt-paper .map-node.boss-node .map-boss-icons.cs-opt-boss-protected-frame {
      padding:3px; border-radius:50%;
      border:2px solid #4e3422aa;
      box-shadow:inset 0 0 6px #2a190e55, 0 2px 4px #3b241655;
    }
    [data-map-legend] .legend-medallion:has(.cs-opt-map-symbol) {background:#ddcba5; border-color:#9c8059}
    .mp-vote-pins .cs-opt-wax-pin {
      padding:0; height:auto; aspect-ratio:1;
      border:2px solid #431f1899; border-radius:46% 56% 43% 54% / 55% 43% 52% 44%;
      background:radial-gradient(ellipse at 35% 27%,#fff4c641,transparent 60%),var(--wax);
      box-shadow:inset 1px 1px 1px #ffe9ab80, inset -1px -2px 1px #230e0aad,0 2px 2px #331d1377;
    }
    .mp-vote-pins .cs-opt-wax-pin svg {filter:grayscale(1) sepia(.6); mix-blend-mode:luminosity; opacity:.8; transform:scale(.78)}
    .mp-vote-pins .cs-opt-wax-pin.is-me {outline:2px solid #fff0bb}
    .mp-vote-pins .cs-opt-wax-pin.is-host::after {
      content:""; width:12px; height:8px; background:#bb862f;
      clip-path:polygon(0 12%,28% 50%,50% 0,73% 50%,100% 12%,88% 100%,12% 100%);
    }
  `;
  document.head.appendChild(style);
}

// The relay rebuilds the chips independently of the map. Keep identity, tooltips,
// duplicate-hero numbers and the local player's badge on the original elements.
export function enhanceMapVotePins() {
  const players = legacyParty()?.players ?? [];
  document.querySelectorAll('#main-map-canvas .mp-vote-chip').forEach(chip => {
    const seat = players.findIndex(p => p.playerId === chip.dataset.playerId);
    chip.classList.add('cs-opt-wax-pin');
    chip.style.setProperty('--wax', wax[Math.max(0, seat) % wax.length]);
  });
}

function inkRoads(svg) {
  const map = legacyRun()?.map;
  // v1.6 emits exactly one line per edge, in map order. Reuse both endpoints
  // verbatim so the hand-drawn bends never shift the original node jitter.
  svg.querySelectorAll(':scope > line').forEach((line, i) => {
    const edge = map?.edges?.[i];
    const [x, y, u, v] = ['x1', 'y1', 'x2', 'y2'].map(k => Number(line.getAttribute(k)));
    const drift = ((i * 13) % 17) - 8;
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', `M${x} ${y} Q${(x + u) / 2 + drift} ${(y + v) / 2 - drift / 2} ${u} ${v}`);
    if (edge && map.nodes[edge.from]?.visited && map.nodes[edge.to]?.visited) path.classList.add('walked');
    line.replaceWith(path);
  });
}

function inkBossNode(node) {
  const slot = node.querySelector('.map-boss-icons') || node;
  // Preserve bespoke photo portraits (Wang / Lee) and the dimensional rift asset.
  if (
    slot.querySelector('.map-wang-glitched, .map-rift-icon')
    || Array.from(slot.querySelectorAll('svg')).some(svg => svg.querySelector('image'))
  ) {
    slot.classList.add('cs-opt-boss-protected-frame');
    return;
  }

  const run = legacyRun();
  const isDouble = node.classList.contains('double-boss-node');
  const bossId = run?.map?.isHiddenAct ? 'en_final_boss' : (run?.act1BossId || 'en_boss');
  const secondBossId = isDouble && run?.act1Boss2Id ? run.act1Boss2Id : null;

  slot.dataset.bossId = bossId;
  if (secondBossId) slot.dataset.boss2Id = secondBossId;
  else delete slot.dataset.boss2Id;

  const firstHtml = hasBossMapEmblem(bossId)
    ? renderBossMapEmblem(bossId, { size: isDouble ? 46 : 68 })
    : null;
  const secondHtml = secondBossId && hasBossMapEmblem(secondBossId)
    ? renderBossMapEmblem(secondBossId, { size: 46 })
    : null;

  if (firstHtml && (!secondBossId || secondHtml)) {
    slot.innerHTML = secondHtml ? `${firstHtml}${secondHtml}` : firstHtml;
    return;
  }

  // Fallback for partial/unknown boss pairs: replace only the matching SVG slot(s).
  const existingSvgs = Array.from(slot.querySelectorAll(':scope > svg'));
  if (firstHtml && existingSvgs[0] && !existingSvgs[0].querySelector('image')) {
    existingSvgs[0].outerHTML = firstHtml;
  }
  if (secondHtml && existingSvgs[1] && !existingSvgs[1].querySelector('image')) {
    existingSvgs[1].outerHTML = secondHtml;
  }
}

function inkSymbol(node, icons) {
  // Never overwrite actual map Boss nodes with the generic crown-skull legend icon.
  if (node.classList.contains('boss-node')) {
    inkBossNode(node);
    return;
  }
  const type = Object.keys(symbols).find(t => node.classList.contains('mn-' + t));
  const key = symbols[type]?.map(t => 'map.' + t).find(id => icons.has(id));
  if (!key) return;
  const slot = node.querySelector('.map-boss-icons') || node;
  // Special portraits and the rift are bespoke assets. Only replace the icon
  // itself, leaving captions, the button and the multiplayer pin tree intact.
  slot.querySelectorAll(':scope > .map-emoji-ico, :scope > svg:not(.cs-opt-map-symbol)').forEach(old => {
    if (old.querySelector('image')) return;
    const html = icons.render(key, { className: 'cs-opt-map-symbol', size: 32 });
    if (html) old.outerHTML = html;
  });
}

export function enhanceParchmentMap(icons) {
  installPaper();
  document.querySelectorAll('.map-canvas > .map-svg').forEach(svg => {
    const canvas = svg.parentElement;
    canvas.closest('.parchment-wrap')?.classList.add('cs-opt-paper');
    inkRoads(svg);
  });
  enhanceMapVotePins();
  if (typeof icons?.has !== 'function' || typeof icons.render !== 'function') return;
  document.querySelectorAll('.map-canvas .map-node, [data-map-legend] .legend-medallion').forEach(node => {
    inkSymbol(node, icons);
    if (node.classList.contains('wing-reachable')) node.title = node.title.replace('🪽 ', '');
  });
  document.querySelectorAll('.map-wing-badge, .map-wing-hint').forEach(el => {
    if (el.firstChild?.nodeType !== Node.TEXT_NODE || !el.firstChild.data.startsWith('🪽')) return;
    const key = ['map.wing', icons.mapRelicKey?.('rel_wing_boots'), 'ui.relic'].find(id => id && icons.has(id));
    if (!key) return;
    el.firstChild.textContent = el.firstChild.textContent.slice('🪽'.length);
    el.insertAdjacentHTML('afterbegin', icons.render(key, { size: 15 }));
  });
}
