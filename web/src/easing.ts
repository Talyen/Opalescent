/** Moves a value toward its goal at the same speed on every display, whatever its refresh rate. */
export const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
