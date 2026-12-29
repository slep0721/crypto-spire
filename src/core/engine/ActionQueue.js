/** One queue per combat runtime. A generation owns its pending actions and timer. */
export class ActionQueue {
  #pending = [];
  #nextId = 0;
  #token = 0;
  #processed = 0;
  #lastTypes = [];
  #active = null;
  #flushing = false;
  #wake = null;

  constructor({ onError = (error, action) => console.error('[ActionQueue]', action.type, error),
    fastMode = false, headless = false } = {}) {
    this.onError = onError;
    this.fastMode = fastMode;
    this.headless = headless;
  }

  #add(input, first) {
    const batch = Array.isArray(input) ? input : [input];
    const actions = batch.map(action => {
      if (!action?.type || typeof action.execute !== 'function') {
        throw new TypeError('An action requires a type and execute function');
      }
      const delayMs = Number.isFinite(action.delayMs) ? Math.max(0, action.delayMs) : 0;
      return { ...action, id: String(++this.#nextId), delayMs };
    });
    if (first) this.#pending.unshift(...actions);
    else this.#pending.push(...actions);
    return Array.isArray(input) ? actions : actions[0];
  }

  addToBottom(action) { return this.#add(action, false); }
  addToTop(action) { return this.#add(action, true); }
  getToken() { return this.#token; }

  invalidate() {
    this.#token++;
    this.#pending.length = 0;
    this.#wake?.();
    // An already executing promise may finish later. It must never drain a new combat.
    this.#active = null;
    return this.#token;
  }

  cancel(reason) {
    this.cancelReason = reason;
    return this.invalidate();
  }

  #wait(ms) {
    return new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        this.#wake = null;
        resolve();
      };
      const timer = setTimeout(done, ms);
      this.#wake = done;
    });
  }

  #execute(action) {
    this.#processed++;
    this.#lastTypes.push(action.type);
    if (this.#lastTypes.length > 16) this.#lastTypes.shift();
    return action.execute();
  }

  #report(error, action) {
    try { this.onError?.(error, action); } catch { /* Diagnostics cannot stall playback. */ }
  }

  // Intentionally not async. Re-entrant calls receive the very same promise.
  drain({ token = this.#token, fastMode = this.fastMode, headless = this.headless } = {}) {
    if (this.#active) return this.#active;
    if (this.#flushing || token !== this.#token) return Promise.resolve();
    // Publish the promise before executing even the first synchronous action.
    this.#active = Promise.resolve().then(async () => {
      try {
        while (this.#token === token && this.#pending.length) {
          const action = this.#pending.shift();
          const ms = headless ? 0 : action.delayMs * (fastMode ? 0.45 : 1);
          if (ms > 0) await this.#wait(ms);
          if (token !== this.#token) break;
          try {
            const result = this.#execute(action);
            if (result?.then && result !== this.#active) await result;
          } catch (error) {
            this.#report(error, action);
          }
        }
      } finally {
        if (token === this.#token) this.#active = null;
      }
    });
    return this.#active;
  }

  flushSync() {
    if (this.#flushing) return;
    if (this.#active) throw new Error('Cannot flushSync during async playback');
    this.#flushing = true;
    const token = this.#token;
    try {
      while (this.#token === token && this.#pending.length) {
        const action = this.#pending.shift();
        let result;
        try { result = this.#execute(action); }
        catch (error) {
          this.#report(error, action);
          continue;
        }
        if (typeof result?.then === 'function') {
          Promise.resolve(result).catch(error => this.#report(error, action));
          throw new TypeError('flushSync cannot execute a Promise. Use drain({ headless: true })');
        }
      }
    } finally {
      this.#flushing = false;
    }
  }

  getStats() {
    return {
      queued: this.#pending.length, processed: this.#processed,
      running: Boolean(this.#active || this.#flushing), token: this.#token,
      lastTypes: [...this.#lastTypes],
    };
  }
}

export function createActionQueue(options = {}) { return new ActionQueue(options); }
