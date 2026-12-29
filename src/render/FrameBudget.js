// Keep CSS layout, hit tests and the text/card layers at native resolution.
// Only the scenery is allowed to change resolution under sustained load.
// The foreground follows device pixels even when the room is at its floor.
export function foregroundRatio({ width, height, dpr }) {
  return Math.min(dpr || 1, 3, Math.sqrt(8294400 / Math.max(1, width * height)),
    4096 / Math.max(1, width, height));
}

export function stagePixelRatios({ width, height, dpr }, quality) {
  const high = quality === 'high';
  const pixels = high ? 3840000 : 1296000;
  const area = Math.max(1, width * height);
  const ceiling = Math.min(dpr || 1, high ? 2 : 1.35, Math.sqrt(pixels / area),
    4096 / Math.max(1, width, height));
  // Bound the loss on small screens and don't undo the large-screen limits.
  const floor = Math.min(ceiling, Math.sqrt(1440000 / area),
    Math.max(.55, Math.sqrt(310000 / area)));
  return { floor, ceiling };
}

export class FrameBudget {
  constructor() {
    this.scale = this.ceiling = this.floor = 1;
    this.reset();
  }

  resize(layout, quality) {
    const { floor, ceiling } = stagePixelRatios(layout, quality);
    this.floor = floor;
    this.ceiling = ceiling;
    this.scale = Math.max(this.scale, floor / ceiling);
    return this.pixelRatio;
  }

  get pixelRatio() { return this.ceiling * this.scale; }

  reset() {
    this.count = this.elapsed = this.longest = this.late = this.stable = 0;
    this.recoveryDelay = 4000;
    this.probing = false;
  }

  sample(ms) {
    if (ms <= 0 || ms > 250) {
      this.reset();
      return false;
    }
    this.elapsed += ms;
    this.longest = Math.max(ms, this.longest);
    if (ms > 25) this.late++;
    this.count++;
    if (this.elapsed < 600 || this.count < 5) return false;

    // Exclude a single spike (card creation, texture upload, etc.) per window.
    const average = (this.elapsed - this.longest) / (this.count - 1);
    // A high-refresh GPU can average above 60 yet repeatedly miss a frame
    // during a hover. Leave some headroom for those uneven bursts.
    const uneven = this.late >= 3 && this.late >= this.count * .08;
    const elapsed = this.elapsed;
    this.count = this.elapsed = this.longest = this.late = 0;
    const before = this.scale;
    if (average > 17.5 || uneven) {
      if (this.probing) this.recoveryDelay = Math.min(32000, this.recoveryDelay * 2);
      this.probing = false;
      this.stable = 0;
      const factor = Math.max(.65, Math.min(.9, Math.sqrt(15 / average)));
      this.scale = Math.max(this.floor / this.ceiling, this.scale * factor);
    } else if (average < 17.1 && this.scale < 1) {
      this.stable += elapsed;
      // A high-refresh display provides evidence of spare rendering capacity.
      const quick = average < 12 && this.recoveryDelay === 4000;
      if (this.stable >= (quick ? 1200 : this.recoveryDelay)) {
        this.stable = 0;
        this.scale = Math.min(1, this.scale * (quick ? 1.25 : 1.12));
        this.probing = true;
      }
    } else {
      this.stable = 0;
    }
    return before !== this.scale;
  }
}
