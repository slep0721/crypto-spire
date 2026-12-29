/**
 * Storage namespace isolation for Crypto Spire Optimized Edition (密碼學尖塔全面優化版).
 * Intercepts legacy Crypto Spire localStorage & sessionStorage keys and redirects them
 * under a dedicated prefix (`cs_opt:` by default) so root/original saves are never mutated.
 */

/** @type {readonly string[]} */
export const LEGACY_KEY_PREFIXES = Object.freeze(['cs_', 'crypto_spire', 'spire_', 'mp_']);

/**
 * @typedef {Object} RawStorageRefs
 * @property {(this: Storage, key: string) => string | null} getItem
 * @property {(this: Storage, key: string, value: string) => void} setItem
 * @property {(this: Storage, key: string) => void} removeItem
 * @property {(this: Storage, index: number) => string | null} key
 * @property {(storage: Storage) => number} getLength
 */

/**
 * @typedef {Object} StorageAdapter
 * @property {string} prefix
 * @property {(key: string) => string | null} getItem
 * @property {(key: string, value: string) => void} setItem
 * @property {(key: string) => void} removeItem
 * @property {() => boolean} hasLegacyData
 * @property {(overwrite?: boolean) => { copied: number, skipped: number }} importFromLegacy
 * @property {() => void} installGlobalInterceptor
 */

/**
 * @returns {(Window & { __csOptRawStorage?: RawStorageRefs, __csOptStorageShimPrefix?: string, __csOptStorageShimInstalled?: boolean }) | null}
 */
function getSafeWindow() {
  return typeof window !== 'undefined' ? /** @type {any} */ (window) : null;
}

/**
 * @returns {RawStorageRefs | null}
 */
function captureRawStorage() {
  const win = getSafeWindow();
  if (win?.__csOptRawStorage) return win.__csOptRawStorage;
  if (typeof Storage === 'undefined') return null;

  const proto = Storage.prototype;
  const lengthDesc = Object.getOwnPropertyDescriptor(proto, 'length');
  /** @type {RawStorageRefs} */
  const refs = {
    getItem: proto.getItem,
    setItem: proto.setItem,
    removeItem: proto.removeItem,
    key: proto.key,
    getLength: (storage) => {
      if (lengthDesc?.get) return /** @type {number} */ (lengthDesc.get.call(storage));
      return storage.length;
    },
  };
  if (win) win.__csOptRawStorage = refs;
  return refs;
}

/**
 * @param {string} key
 * @param {string} [prefix]
 * @returns {boolean}
 */
export function isLegacyStorageKey(key, prefix = 'cs_opt:') {
  if (!key || typeof key !== 'string') return false;
  if (key.startsWith(prefix)) return false;
  for (let i = 0; i < LEGACY_KEY_PREFIXES.length; i++) {
    if (key.startsWith(LEGACY_KEY_PREFIXES[i])) return true;
  }
  return false;
}

/**
 * @param {string} key
 * @param {string} prefix
 * @returns {string}
 */
function resolveNamespacedKey(key, prefix) {
  if (!key || key.startsWith(prefix)) return key;
  return isLegacyStorageKey(key, prefix) ? `${prefix}${key}` : key;
}

/**
 * @param {'localStorage' | 'sessionStorage'} kind
 * @returns {Storage | null}
 */
function getStorageSafe(kind) {
  const win = getSafeWindow();
  if (!win) return null;
  try {
    return win[kind] ?? null;
  } catch {
    return null;
  }
}

/**
 * @param {Storage} storage
 * @param {RawStorageRefs} raw
 * @returns {string[]}
 */
function listRawKeys(storage, raw) {
  /** @type {string[]} */
  const keys = [];
  let len = 0;
  try {
    len = raw.getLength(storage);
  } catch {
    return keys;
  }
  for (let i = 0; i < len; i++) {
    try {
      const k = raw.key.call(storage, i);
      if (typeof k === 'string') keys.push(k);
    } catch {
      break;
    }
  }
  return keys;
}

/**
 * Create a namespaced storage adapter that isolates all optimized edition saves
 * and intercepts legacy Crypto Spire storage keys safely.
 * @param {string} [prefix='cs_opt:']
 * @returns {StorageAdapter}
 */
export function createStorageAdapter(prefix = 'cs_opt:') {
  /** @type {Map<string, string>} */
  const memoryFallback = new Map();
  const normalizedPrefix = prefix || 'cs_opt:';

  /** @param {string} key */
  const toScopedKey = (key) =>
    key.startsWith(normalizedPrefix) ? key : `${normalizedPrefix}${key}`;

  /** @param {string} key */
  const getItem = (key) => {
    const scoped = toScopedKey(key);
    const ls = getStorageSafe('localStorage');
    const raw = captureRawStorage();
    if (ls && raw) {
      try {
        return raw.getItem.call(ls, scoped);
      } catch {
        // fall through to memory fallback
      }
    }
    return memoryFallback.has(scoped) ? (memoryFallback.get(scoped) ?? null) : null;
  };

  /**
   * @param {string} key
   * @param {string} value
   */
  const setItem = (key, value) => {
    const scoped = toScopedKey(key);
    const strVal = String(value);
    const ls = getStorageSafe('localStorage');
    const raw = captureRawStorage();
    if (ls && raw) {
      try {
        raw.setItem.call(ls, scoped, strVal);
        return;
      } catch {
        // fall through to memory fallback
      }
    }
    memoryFallback.set(scoped, strVal);
  };

  /** @param {string} key */
  const removeItem = (key) => {
    const scoped = toScopedKey(key);
    const ls = getStorageSafe('localStorage');
    const raw = captureRawStorage();
    if (ls && raw) {
      try {
        raw.removeItem.call(ls, scoped);
      } catch {
        // ignore storage errors
      }
    }
    memoryFallback.delete(scoped);
  };

  /** @returns {boolean} */
  const hasLegacyData = () => {
    const ls = getStorageSafe('localStorage');
    const raw = captureRawStorage();
    if (!ls || !raw) return false;
    const keys = listRawKeys(ls, raw);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!isLegacyStorageKey(k, normalizedPrefix)) continue;
      try {
        const val = raw.getItem.call(ls, k);
        if (val !== null && val.length > 0) return true;
      } catch {
        // ignore unreadable key
      }
    }
    return false;
  };

  /**
   * Safely copy legacy unprefixed localStorage keys into the isolated namespace
   * without modifying or deleting any original keys.
   * @param {boolean} [overwrite=false]
   * @returns {{ copied: number, skipped: number }}
   */
  const importFromLegacy = (overwrite = false) => {
    const ls = getStorageSafe('localStorage');
    const raw = captureRawStorage();
    if (!ls || !raw) return { copied: 0, skipped: 0 };

    const keys = listRawKeys(ls, raw);
    let copied = 0;
    let skipped = 0;

    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!isLegacyStorageKey(k, normalizedPrefix)) continue;
      /** @type {string | null} */
      let val = null;
      try {
        val = raw.getItem.call(ls, k);
      } catch {
        skipped++;
        continue;
      }
      if (val === null) {
        skipped++;
        continue;
      }
      const targetKey = `${normalizedPrefix}${k}`;
      if (!overwrite) {
        try {
          const existing = raw.getItem.call(ls, targetKey);
          if (existing !== null) {
            skipped++;
            continue;
          }
        } catch {
          skipped++;
          continue;
        }
      }
      try {
        raw.setItem.call(ls, targetKey, val);
        copied++;
      } catch {
        skipped++;
      }
    }

    return { copied, skipped };
  };

  const installGlobalInterceptor = () => {
    const win = getSafeWindow();
    const raw = captureRawStorage();
    if (!win || !raw || typeof Storage === 'undefined') return;

    // Respect already-installed shim with the same prefix (e.g. from early <head> snippet).
    if (win.__csOptStorageShimInstalled && win.__csOptStorageShimPrefix === normalizedPrefix) {
      return;
    }

    const ls = getStorageSafe('localStorage');
    const ss = getStorageSafe('sessionStorage');
    /** @param {unknown} ctx */
    const isTargetStorage = (ctx) => ctx !== null && (ctx === ls || ctx === ss);

    const proto = Storage.prototype;

    proto.getItem = function getItemIntercepted(key) {
      const k = String(key);
      if (isTargetStorage(this)) {
        return raw.getItem.call(this, resolveNamespacedKey(k, normalizedPrefix));
      }
      return raw.getItem.call(this, k);
    };

    proto.setItem = function setItemIntercepted(key, value) {
      const k = String(key);
      const v = String(value);
      if (isTargetStorage(this)) {
        raw.setItem.call(this, resolveNamespacedKey(k, normalizedPrefix), v);
        return;
      }
      raw.setItem.call(this, k, v);
    };

    proto.removeItem = function removeItemIntercepted(key) {
      const k = String(key);
      if (isTargetStorage(this)) {
        raw.removeItem.call(this, resolveNamespacedKey(k, normalizedPrefix));
        return;
      }
      raw.removeItem.call(this, k);
    };

    win.__csOptStorageShimInstalled = true;
    win.__csOptStorageShimPrefix = normalizedPrefix;
  };

  return {
    prefix: normalizedPrefix,
    getItem,
    setItem,
    removeItem,
    hasLegacyData,
    importFromLegacy,
    installGlobalInterceptor,
  };
}

/**
 * Generates a compact self-contained JS snippet meant to be injected as the
 * earliest inline `<script>` inside `<head>` so legacy game scripts execute
 * under namespace isolation from the very first storage call.
 * @param {string} [prefix='cs_opt:']
 * @returns {string}
 */
export function installEarlyStorageShimSnippet(prefix = 'cs_opt:') {
  const safePrefix = JSON.stringify(prefix || 'cs_opt:');
  const safePrefixes = JSON.stringify(LEGACY_KEY_PREFIXES);
  return `(function(){try{var W=window,P=${safePrefix},L=${safePrefixes};if(W.__csOptStorageShimInstalled&&W.__csOptStorageShimPrefix===P)return;if(typeof Storage==='undefined')return;var S=Storage.prototype,D=Object.getOwnPropertyDescriptor(S,'length');var R=W.__csOptRawStorage||{getItem:S.getItem,setItem:S.setItem,removeItem:S.removeItem,key:S.key,getLength:function(s){return D&&D.get?D.get.call(s):s.length;}};W.__csOptRawStorage=R;var ls=null,ss=null;try{ls=W.localStorage;}catch(e){}try{ss=W.sessionStorage;}catch(e){}function m(k){k=String(k);if(!k||k.indexOf(P)===0)return k;for(var i=0;i<L.length;i++){if(k.indexOf(L[i])===0)return P+k;}return k;}function t(c){return c!==null&&(c===ls||c===ss);}S.getItem=function(k){return R.getItem.call(this,t(this)?m(k):String(k));};S.setItem=function(k,v){R.setItem.call(this,t(this)?m(k):String(k),String(v));};S.removeItem=function(k){R.removeItem.call(this,t(this)?m(k):String(k));};W.__csOptStorageShimInstalled=true;W.__csOptStorageShimPrefix=P;}catch(e){}})();`;
}
