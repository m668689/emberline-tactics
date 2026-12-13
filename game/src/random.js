// Emberline Tactics — deterministic seeded random numbers (mulberry32).
// Every roll in the game (damage variance, hit rolls, AI tie-breaks) draws
// from one stream created at reset, so a fixed ?seed= always replays the
// same game, the same autopilot and the same screenshots.

export function createRng(seed) {
  let a = seed >>> 0;
  return {
    /** Next float in [0, 1). */
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** Next integer in [min, max], inclusive. */
    nextInt(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    /** Pick one element of `items`, uniformly. */
    pick(items) {
      return items[Math.floor(this.next() * items.length)];
    },
    /**
     * Save and restore the stream position, so a dry-run decision (the
     * enemy-intent preview) can call the real AI helpers without consuming
     * rolls the real battle still needs.
     */
    snapshot() {
      return a;
    },
    restore(saved) {
      a = saved >>> 0;
    },
  };
}
