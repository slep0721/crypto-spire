export const SERVICE_NAME = 'crypto-spire-mp';
export const PROTOCOL_VERSION = 1;

export const MAX_PLAYERS = 4;
export const MAX_NAME_LEN = 16;
export const ROOM_CODE_LEN = 4;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const VALID_HERO_IDS = new Set(['DES', '3DES', 'AES', 'RSA']);
export const VALID_ACT1_VARIANTS = new Set(['random', 'corridor', 'human_city', 'archive']);

export const MAX_MESSAGE_BYTES = 64 * 1024;
export const MAX_SNAPSHOT_BYTES = 128 * 1024;
export const MAX_EMOTE_TEXT_LEN = 40;

export const HOST_GRACE_MS = 45 * 1000;
export const EMPTY_ROOM_TTL_MS = 10 * 60 * 1000;
export const IDLE_ROOM_TTL_MS = 6 * 60 * 60 * 1000;
export const MAX_ROOM_AGE_MS = 24 * 60 * 60 * 1000;

export const CORS_HEADERS = Object.freeze({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store'
});

export function normalizeRoomCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidRoomCode(code) {
  if (typeof code !== 'string' || code.length !== ROOM_CODE_LEN) return false;
  for (let i = 0; i < code.length; i++) {
    if (!ROOM_CODE_ALPHABET.includes(code[i])) return false;
  }
  return true;
}

export function generateRoomCode(randFn = Math.random) {
  let out = '';
  for (let i = 0; i < ROOM_CODE_LEN; i++) {
    out += ROOM_CODE_ALPHABET[Math.floor(randFn() * ROOM_CODE_ALPHABET.length)];
  }
  return out;
}

export function randomHex(byteLen = 12) {
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(byteLen);
    globalThis.crypto.getRandomValues(arr);
    let out = '';
    for (let i = 0; i < arr.length; i++) {
      out += arr[i].toString(16).padStart(2, '0');
    }
    return out;
  }
  let out = '';
  for (let i = 0; i < byteLen; i++) {
    out += Math.floor(Math.random() * 256).toString(16).padStart(2, '0');
  }
  return out;
}

export function sanitizeName(raw, fallback = '挑戰者') {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!cleaned) return fallback;
  return Array.from(cleaned).slice(0, MAX_NAME_LEN).join('');
}

export function sanitizeHeroId(raw) {
  const id = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return VALID_HERO_IDS.has(id) ? id : 'DES';
}

export function sanitizeSettings(raw, current = {}) {
  const ascRaw = Number(raw?.ascension);
  const ascension = Number.isFinite(ascRaw)
    ? Math.max(0, Math.min(5, Math.floor(ascRaw)))
    : (current.ascension ?? 0);
  const dreadMode = typeof raw?.dreadMode === 'boolean'
    ? raw.dreadMode
    : !!current.dreadMode;
  const endingMode = typeof raw?.endingMode === 'boolean'
    ? raw.endingMode
    : !!current.endingMode;
  const act1Raw = typeof raw?.act1Variant === 'string' ? raw.act1Variant.trim() : '';
  const act1Variant = VALID_ACT1_VARIANTS.has(act1Raw)
    ? act1Raw
    : (current.act1Variant || 'random');
  return { ascension, dreadMode, endingMode, act1Variant };
}

export function defaultPlayerState(heroId = 'DES') {
  const hpByHero = { DES: 80, '3DES': 78, AES: 76, RSA: 78 };
  const maxHp = hpByHero[heroId] || 80;
  return {
    screen: '',
    nodeId: '',
    hp: maxHp,
    maxHp,
    block: 0,
    energy: 3,
    maxEnergy: 3,
    gold: 99,
    deckSize: 10,
    alive: true,
    turnReady: false,
    statusSummary: []
  };
}

// Keep four complete HUDs small enough for a ROOM_UPDATE, even with long IDs.
const HUD_LIMITS = { relicIds: 64, handIds: 20, deckIds: 160 };
const RUN_COUNTERS = ['damageDealt', 'blockGained', 'supportCount', 'cardsPlayed', 'downedCount', 'kills'];
function inspectorState(raw, prev) {
  const out = {};
  for (const [key, limit] of Object.entries(HUD_LIMITS)) {
    const ids = raw?.[key];
    const pattern = key === 'relicIds' ? /^[a-z0-9_-]{1,40}$/i : /^[a-z0-9_-]{1,40}\+?$/i;
    if (Array.isArray(ids) && ids.length <= limit && ids.every(id => typeof id === 'string' && pattern.test(id))) {
      out[key] = ids.slice();
    } else if (prev[key]) out[key] = prev[key];
  }
  // Cost overrides are positional and must not survive a changed hand.
  if (Array.isArray(raw?.handCosts) && raw.handCosts.length === out.handIds?.length &&
      raw.handCosts.every(n => Number.isInteger(n) && n >= -1 && n <= 99)) {
    out.handCosts = raw.handCosts.slice();
  } else if (out.handIds === prev.handIds && prev.handCosts) out.handCosts = prev.handCosts;
  for (const key of ['drawCount', 'discardCount', 'exhaustCount']) {
    const n = raw?.[key];
    if (Number.isInteger(n) && n >= 0 && n <= 999) out[key] = n;
    else if (prev[key] !== undefined) out[key] = prev[key];
  }
  const stats = raw?.runStats;
  if (stats && !Array.isArray(stats) && RUN_COUNTERS.every(k => Number.isInteger(stats[k]) && stats[k] >= 0 && stats[k] <= 1e9)) {
    out.runStats = Object.fromEntries(RUN_COUNTERS.map(k => [k, stats[k]]));
  } else if (prev.runStats) out.runStats = prev.runStats;
  return out;
}

export function sanitizePlayerState(raw, prev = {}) {
  const num = (v, fb, min = -99999, max = 999999) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fb;
    return Math.max(min, Math.min(max, Math.round(n)));
  };
  const location = (value, previous, pattern) =>
    typeof value === 'string' && pattern.test(value) ? value : (previous ?? '');
  const next = {
    ...inspectorState(raw, prev),
    screen: location(raw?.screen, prev.screen, /^[a-z0-9_-]{0,32}$/i),
    nodeId: location(raw?.nodeId, prev.nodeId, /^[a-z0-9_-]{0,40}$/i),
    hp: num(raw?.hp, prev.hp ?? 0, 0, 999999),
    maxHp: num(raw?.maxHp, prev.maxHp ?? 80, 1, 999999),
    block: num(raw?.block, prev.block ?? 0, 0, 999999),
    energy: num(raw?.energy, prev.energy ?? 3, 0, 99),
    maxEnergy: num(raw?.maxEnergy, prev.maxEnergy ?? 3, 0, 99),
    gold: num(raw?.gold, prev.gold ?? 0, 0, 999999),
    deckSize: num(raw?.deckSize, prev.deckSize ?? 10, 0, 999),
    alive: typeof raw?.alive === 'boolean' ? raw.alive : (prev.alive !== false),
    turnReady: typeof raw?.turnReady === 'boolean' ? raw.turnReady : !!prev.turnReady,
    statusSummary: Array.isArray(raw?.statusSummary)
      ? raw.statusSummary.slice(0, 16).map(item => ({
          id: typeof item?.id === 'string' ? item.id.slice(0, 32) : '',
          val: num(item?.val, 0, -9999, 9999)
        })).filter(item => item.id)
      : (Array.isArray(prev.statusSummary) ? prev.statusSummary : [])
  };
  if (typeof raw?.heroNote === 'string') {
    next.heroNote = raw.heroNote.slice(0, 40);
  } else if (prev.heroNote) {
    next.heroNote = prev.heroNote;
  }
  return next;
}

export function utf8ByteLength(str) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).byteLength;
  }
  return Buffer.byteLength(str, 'utf8');
}
