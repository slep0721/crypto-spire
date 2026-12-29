const damageSuffix = new Set([
  'des_left_cut', 'des_marked_cut', 'des_block_strike', 'des_draw_finisher',
  'mp_des_relay_strike', 'tdes_ash_cut', 'tdes_ash_follow', 'scale_exhaust', 'aes_debuff_scale',
]);
const blockSuffix = new Set([
  'des_right_wall', 'des_shift_guard', 'tdes_cycle_guard', 'tdes_graveguard',
  'tdes_fresh_guard', 'aes_scan_blk',
]);
const voidCoreStarterIds = new Set([
  'des_strike', 'des_defend',
  'tdes_enc', 'tdes_dec',
  'aes_sub', 'aes_shift',
  'rsa_key', 'rsa_guard',
]);

export function formatNumSpan(val, base) {
  if (val > base) return `<span class="num-up">${val}</span>`;
  if (val < base) return `<span class="num-down">${val}</span>`;
  return String(val);
}

const printedDamage = card => card.damage ?? 0;
const identity = value => value;

function modifyRaw(raw, card, combat, target, hooks) {
  if (!hooks) return raw;
  const ctx = { card, combat, target };
  if (hooks.modifyRawDamage) return hooks.modifyRawDamage(raw, ctx, card.enchantment?.level ?? 1);
  return hooks.applyValue?.('modifyRawDamage', raw, ctx) ?? raw;
}

/** Supply hooks only when the raw calculator hasn't already applied them. */
export function computeCardDamagePreview(card, {
  combat, target = null, calcRawDmg = printedDamage, calcDmg = identity, hooks,
} = {}) {
  const isAoe = Boolean(card.aoe);
  const enemy = isAoe ? null : target;
  const fromBlock = card.special === 'dmg_eq_blk';
  const base = fromBlock ? combat?.block ?? 0 : printedDamage(card);
  const rawBase = fromBlock && calcRawDmg === printedDamage ? base : calcRawDmg(card, enemy);
  const raw = modifyRaw(rawBase, card, combat, enemy, hooks);
  return { value: calcDmg(raw, enemy, card), base, isAoe };
}

function appendKeywords(text, card, info, run) {
  const grants = info?.definition ?? info?.def ?? info;
  const kws = [];
  const voidCoreEth = Boolean(
    card && voidCoreStarterIds.has(card.id) && Array.isArray(run?.relics) && run.relics.includes('rel_void_core')
  );
  if (card.eternal) kws.push('永恆。');
  if (card.ethereal || grants?.grantEthereal || voidCoreEth) kws.push('虛無。');
  if (card.exhaust) kws.push('消耗。');
  if (card.innate || grants?.grantInnate) kws.push('<span title="每場戰鬥必定在起始手牌">固有（起始手牌）</span>');
  if (card.retain || grants?.grantRetain) kws.push('<span title="回合結束時仍留在手牌">保留（留至下回合）</span>');
  if (!kws.length) return text;
  text = text.replace(/(?:(?:<br>|\s)*(?:永恆。|虛無。|消耗。|保留。|固有。))+\s*$/, '').trim();
  return text + `<div class="card-kw-line">${kws.join(' ')}</div>`;
}

export function formatCardDescClean(card, target = null, liveMode = false, deps = {}) {
  const globals = globalThis.window ?? globalThis;
  const run = deps.getRun ? deps.getRun() : typeof G !== 'undefined' ? G : globals.G;
  const combat = run?.combat;
  const info = card.enchantment && (deps.getEnchantmentInfo ?? globals.getEnchantmentInfo)?.(card);
  let text = card.desc ?? '';
  if (liveMode && combat && card.type !== 'status' && card.type !== 'curse') {
    const calcRawDmg = deps.calcCardRawDmg ?? globals.calcCardRawDmg ?? printedDamage;
    const calcDmg = deps.calcDmg ?? globals.calcDmg ?? identity;
    const calcBlk = deps.calcCardBlk ?? globals.calcCardBlk;
    const { special, rsaEffect, upgraded } = card;
    const enemy = card.aoe ? null : target;
    const preview = () => {
      const { value, base } = computeCardDamagePreview(card, {
        combat, target: enemy, calcRawDmg, calcDmg, hooks: deps.hooks,
      });
      return formatNumSpan(value, base);
    };
    const xCount = Math.max(0, combat.energy ?? 0) + (upgraded ? 1 : 0);
    if (rsaEffect === 'edgeDmg') {
      const raw = calcRawDmg(card, enemy);
      const fin = enemy ? calcDmg(modifyRaw(raw, card, combat, enemy, deps.hooks), enemy, card) : 0;
      text += `（目前 ${formatNumSpan(fin, 0)} 傷害）`;
    } else if (rsaEffect === 'knotBlk') {
      const addCipher = card.cipher > 0 ? Math.max(0, Math.floor(card.cipher + (combat.rsaPowers?.moonCipher || 0) + (combat.rsaNextCipherBonus || 0))) : 0;
      const raw = enemy ? Math.floor(((enemy.cipher || 0) + addCipher) * ((card.powerVal || 50) / 100)) : 0;
      const blk = raw + (combat.dexterity || 0);
      const fin = raw > 0 ? Math.max(0, combat.frail > 0 ? Math.floor(blk * 0.75) : blk) : 0;
      text += `（目前 ${formatNumSpan(fin, 0)} 格擋）`;
    } else if (special === 'dmg_eq_blk') {
      text += `（目前 ${preview()} 傷害）`;
    } else if (special === 'tdes_burnout_strike') {
      const exDmg = (combat.exhaustPile?.length ?? 0) * (upgraded ? 3 : 2);
      text += `（目前 ${formatNumSpan(exDmg, 0)} 傷害）`;
    } else if (special === 'tdes_ede_slam') {
      const baseRaw = Math.floor((combat.block ?? 0) * 0.75);
      const simTarget = enemy ? {
        ...enemy,
        vuln: (enemy.vuln || 0) + (enemy.artifact > 0 ? 0 : card.vuln ?? 0),
        weak: (enemy.weak || 0) + (enemy.artifact > (card.vuln > 0 ? 1 : 0) ? 0 : card.weak ?? 0),
      } : null;
      const raw = calcRawDmg === printedDamage ? baseRaw : calcRawDmg(card, simTarget);
      const fin = calcDmg(modifyRaw(raw, card, combat, simTarget, deps.hooks), simTarget, card);
      text += `（目前 ${formatNumSpan(fin, baseRaw)} 傷害）`;
    } else if (special === 'tdes_soul_pyre' || special === 'tdes_corrupt_strike') {
      const raw = calcRawDmg(card, enemy);
      const fin = calcDmg(modifyRaw(raw, card, combat, enemy, deps.hooks), enemy, card);
      text = text.replace(/(\d+)(\s*點?傷害)/, `${formatNumSpan(fin, card.damage)}$2`);
    } else if (card.hits > 0 && card.damage > 0) {
      const num = preview();
      if (damageSuffix.has(special)) {
        text += `（目前 ${num} 傷害）`;
      } else {
        text = text.replace(/(\d+)(\s*點?傷害)/, `${num}$2`);
        if (special === 'des_whirl_x') {
          text += `（目前 ${xCount} 次）`;
        } else if (rsaEffect === 'flood') {
          const step = card.powerVal || (upgraded ? 8 : 10);
          const extra = Math.floor((enemy?.cipher || 0) / step);
          text += `（目前 ${card.hits + extra} 次）`;
        } else if (special === 'aes_barrage') {
          text += `（目前 ${1 + (combat.aesSlots?.length ?? 0)} 次）`;
        } else if (special === 'aes_compile_draw') {
          text += `（目前抽 ${new Set(combat.aesSlots || []).size} 張）`;
        }
      }
    }
    if (special === 'aes_tempest_x') text += `（目前裝載 ${xCount} 枚）`;
    if (card.block > 0) {
      const num = formatNumSpan(calcBlk?.(card) ?? card.block, card.block);
      if (blockSuffix.has(special)) text += `（目前 ${num} 格擋）`;
      else text = text.replace(/(\d+)(\s*點?格擋)/, `${num}$2`);
    }
  }
  text = appendKeywords(text, card, info, run);
  if (info && !info.spent) {
    const detail = info.shortDesc || '';
    const suffix = !detail ? '' : (detail.startsWith('（') ? detail : `：${detail}`);
    text += `<div class="card-ench-line" style="--ench-c:${info.color}">✦ ${info.name}${info.level > 1 ? ' Lv.' + info.level : ''}${suffix}</div>`;
  }
  return text;
}
