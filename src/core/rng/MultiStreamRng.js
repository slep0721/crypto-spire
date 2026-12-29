import { RNG_STREAM_NAMES } from '../contracts.js';

/** Hash string seeds as UTF-8 FNV-1a. Numeric seeds retain their low 32 bits. */
export function normalizeSeed(seed) {
  if (typeof seed === 'number') return (seed >>> 0) || 1;
  let hash = 0x811c9dc5;
  const str = String(seed);
  if (typeof TextEncoder !== 'undefined') {
    for (const byte of new TextEncoder().encode(str)) {
      hash = Math.imul(hash ^ byte, 0x01000193);
    }
  } else {
    for (let i = 0; i < str.length; i++) {
      let cp = str.codePointAt(i);
      if (cp > 0xffff) i++;
      if (cp < 0x80) {
        hash = Math.imul(hash ^ cp, 0x01000193);
      } else if (cp < 0x800) {
        hash = Math.imul(hash ^ (0xc0 | (cp >> 6)), 0x01000193);
        hash = Math.imul(hash ^ (0x80 | (cp & 0x3f)), 0x01000193);
      } else if (cp < 0x10000) {
        hash = Math.imul(hash ^ (0xe0 | (cp >> 12)), 0x01000193);
        hash = Math.imul(hash ^ (0x80 | ((cp >> 6) & 0x3f)), 0x01000193);
        hash = Math.imul(hash ^ (0x80 | (cp & 0x3f)), 0x01000193);
      } else {
        hash = Math.imul(hash ^ (0xf0 | (cp >> 18)), 0x01000193);
        hash = Math.imul(hash ^ (0x80 | ((cp >> 12) & 0x3f)), 0x01000193);
        hash = Math.imul(hash ^ (0x80 | ((cp >> 6) & 0x3f)), 0x01000193);
        hash = Math.imul(hash ^ (0x80 | (cp & 0x3f)), 0x01000193);
      }
    }
  }
  return (hash >>> 0) || 1;
}

function splitmix32(seed) {
  let x = (seed + 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  return (x ^ (x >>> 15)) >>> 0;
}

function deriveSeed(master, domain) {
  return splitmix32(master ^ normalizeSeed(domain));
}

export class SeededStream {
  #state;
  #calls = 0;

  constructor(seed) {
    this.#state = normalizeSeed(seed);
  }

  next() {
    this.#calls++;
    let x = this.#state = (this.#state + 0x6d2b79f5) >>> 0;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 0x100000000;
  }

  nextInt(min, max) {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max < min) {
      throw new RangeError('Expected integer bounds with min <= max');
    }
    return min + Math.floor(this.next() * (max - min + 1));
  }

  pick(array) {
    return array.length ? array[this.nextInt(0, array.length - 1)] : undefined;
  }

  shuffle(array) {
    const copy = array.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = this.nextInt(0, i);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  chance(prob) {
    return this.next() < prob;
  }

  asFn() {
    return () => this.next();
  }

  getState() {
    return { state: this.#state, calls: this.#calls };
  }

  setState({ state, calls }) {
    if ((state >>> 0) !== state || !Number.isSafeInteger(calls) || calls < 0) {
      throw new RangeError('Invalid RNG state or call count');
    }
    // Zero is a valid intermediate Mulberry32 state, even with non-zero seeds.
    this.#state = state;
    this.#calls = calls;
    return this;
  }
}

export class MultiStreamRng {
  #streams = new Map();

  constructor(masterSeed) {
    this.masterSeed = normalizeSeed(masterSeed);
    RNG_STREAM_NAMES.forEach((name, index) => {
      const seed = deriveSeed(this.masterSeed, `stream:${index}:${name}`);
      this.#streams.set(name, new SeededStream(seed));
    });
  }

  stream(name) {
    const stream = this.#streams.get(name);
    if (!stream) throw new RangeError(`Unknown RNG stream: ${name}`);
    return stream;
  }

  fn(name) {
    return this.stream(name).asFn();
  }

  fork(tag) {
    return new SeededStream(deriveSeed(this.masterSeed, `fork:${tag}`));
  }

  serialize() {
    const streams = Object.fromEntries(RNG_STREAM_NAMES.map(name => [name, this.stream(name).getState()]));
    return { masterSeed: this.masterSeed, streams };
  }

  static restore(serialized) {
    const { masterSeed, streams } = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
    const rng = new MultiStreamRng(masterSeed);
    for (const name of RNG_STREAM_NAMES) rng.stream(name).setState(streams[name]);
    return rng;
  }

  getCallCounts() {
    return Object.fromEntries(RNG_STREAM_NAMES.map(name => [name, this.stream(name).getState().calls]));
  }
}

export function createMultiStreamRng(masterSeed) {
  return new MultiStreamRng(masterSeed);
}
