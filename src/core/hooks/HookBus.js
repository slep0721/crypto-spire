import { HOOK_PRIORITY } from '../contracts.js';

/** Ordered, copy-on-write listener lists keep nested dispatches deterministic. */
export class HookBus {
  #entries = new Map();
  #byHook = new Map();
  #reported = new WeakSet();

  constructor({ onError = (error, entry) => console.error('[HookBus]', entry.id, error) } = {}) {
    this.onError = onError;
  }

  register({ id, hook, source = 'system', scope = 'run', priority, handler }) {
    if (!id || !hook || typeof handler !== 'function') {
      throw new TypeError('A hook requires id, hook and handler');
    }
    const previous = this.#entries.get(id);
    if (previous) this.#remove(previous);
    const entry = { id, hook, source, scope, handler,
      priority: priority ?? HOOK_PRIORITY[source] ?? HOOK_PRIORITY.system };
    const list = [...(this.#byHook.get(hook) ?? []), entry];
    // Stable sort preserves insertion order for equal priority.
    list.sort((a, b) => a.priority - b.priority);
    this.#byHook.set(hook, list);
    this.#entries.set(id, entry);
    return () => this.#remove(entry);
  }

  #remove(entry) {
    if (this.#entries.get(entry.id) !== entry) return;
    this.#entries.delete(entry.id);
    const remaining = this.#byHook.get(entry.hook).filter(item => item !== entry);
    if (remaining.length) this.#byHook.set(entry.hook, remaining);
    else this.#byHook.delete(entry.hook);
  }

  clearScope(scope) {
    for (const entry of this.#entries.values()) {
      if (entry.scope === scope) this.#remove(entry);
    }
  }

  #report(error, entry) {
    if (this.#reported.has(entry)) return;
    this.#reported.add(entry);
    try { this.onError?.(error, entry); } catch { /* Keep the other listeners running. */ }
  }

  *#listeners(hook) {
    for (const entry of this.#byHook.get(hook) ?? []) {
      // In particular a combat may have ended while an async listener was running.
      if (this.#entries.get(entry.id) === entry) yield entry;
    }
  }

  runValue(hook, initialValue, ctx) {
    let value = initialValue;
    for (const entry of this.#listeners(hook)) {
      try {
        const next = entry.handler(value, ctx);
        if (typeof next?.then === 'function') {
          Promise.resolve(next).catch(error => this.#report(error, entry));
          this.#report(new TypeError('Value hooks must be synchronous'), entry);
        } else if (next !== undefined) value = next;
      } catch (error) { this.#report(error, entry); }
    }
    return value;
  }

  emitSync(hook, ctx) {
    for (const entry of this.#listeners(hook)) {
      try {
        const result = entry.handler(ctx);
        if (typeof result?.then === 'function') {
          Promise.resolve(result).catch(error => this.#report(error, entry));
        }
      } catch (error) { this.#report(error, entry); }
    }
  }

  async emit(hook, ctx) {
    for (const entry of this.#listeners(hook)) {
      try { await entry.handler(ctx); }
      catch (error) { this.#report(error, entry); }
    }
  }

  getStats() {
    const bySource = new Map();
    for (const { source } of this.#entries.values()) bySource.set(source, (bySource.get(source) ?? 0) + 1);
    return {
      activeHooks: this.#entries.size,
      byHook: Object.fromEntries([...this.#byHook].map(([name, list]) => [name, list.length])),
      bySource: Object.fromEntries(bySource),
    };
  }
}

export function createHookBus(options = {}) { return new HookBus(options); }
