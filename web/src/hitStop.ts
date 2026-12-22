/**
 * Holds figures and effects still for a beat when a blow lands, then runs them slightly fast until the
 * time is repaid. The engine's clock never waits, so the next action still finds everyone back in place.
 */
export class HitStop {
  private held = 0;
  private owed = 0;

  /** Blows that land together share the longest hold. */
  hit(seconds: number) {
    this.held = Math.max(this.held, seconds);
  }

  /** Time the figures should move by, for a frame of `dt` seconds. */
  advance(dt: number): number {
    const still = Math.min(this.held, dt);
    this.held -= still;
    this.owed += still;
    const moving = dt - still;
    const repaid = Math.min(this.owed, moving * 0.35);
    this.owed -= repaid;
    return moving + repaid;
  }

  clear() {
    this.held = 0;
    this.owed = 0;
  }
}
