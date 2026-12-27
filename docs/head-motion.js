import { OneEuro, clamp } from "./spatial-math.js";
const axes = ["x", "y", "z"];
const quiet = { x: 0.0015, y: 0.0015, z: 0.0035 };
const jump = { x: 0.045, y: 0.045, z: 0.09 };

// Moving hysteresis follows deliberate motion anywhere in the room, while
// sub-millimetre landmark noise does not keep nudging a stationary viewpoint.
export class HeadMotionFilter {
  constructor() {
    this.filters = axes.map(
      (_, i) => new OneEuro(i === 2 ? 0.65 : 0.85, i === 2 ? 4 : 6),
    );
    this.reset();
  }
  reset(pose = null, time = null) {
    this.anchor = pose ? { ...pose } : null;
    this.value = pose ? { ...pose } : null;
    this.lastRaw = pose ? { ...pose } : null;
    this.candidate = null;
    this.time = time;
    this.filters.forEach((f, i) => {
      f.reset();
      if (pose && time !== null) f.filter(pose[axes[i]], time);
    });
  }
  update(raw, now) {
    if (!axes.every((k) => Number.isFinite(raw[k])) || !Number.isFinite(now))
      return this.value ? { ...this.value } : null;
    if (!this.value) {
      this.reset(raw, now);
      return { ...raw };
    }
    if (this.time !== null && now <= this.time) return { ...this.value };
    const gap = this.time === null ? 100 : now - this.time;
    // One inconsistent detector result must not jerk the room. A second nearby
    // result confirms a genuine fast move; slow movement needs no confirmation.
    const suspect = axes.some(
      (k) => Math.abs(raw[k] - this.lastRaw[k]) > jump[k],
    );
    if (
      suspect &&
      (!this.candidate ||
        axes.some((k) => Math.abs(raw[k] - this.candidate[k]) > jump[k] * 0.5))
    ) {
      this.candidate = { ...raw };
      return { ...this.value };
    }
    this.candidate = null;
    this.lastRaw = { ...raw };
    if (gap > 350) {
      this.filters.forEach((f, i) => {
        f.reset();
        f.filter(this.value[axes[i]], now - 100);
      });
      this.anchor = { ...this.value };
    }
    const distanceScale = clamp(raw.z / 0.4, 0.75, 1.8);
    axes.forEach((k, i) => {
      const delta = raw[k] - this.anchor[k],
        radius = quiet[k] * distanceScale;
      if (Math.abs(delta) > radius)
        this.anchor[k] = raw[k] - Math.sign(delta) * radius;
      this.value[k] = this.filters[i].filter(this.anchor[k], now);
    });
    this.time = now;
    return { ...this.value };
  }
}

// Exact critically damped integration fills the gaps between camera samples
// without frame-rate-dependent easing or spring overshoot.
export function smoothHeadPose(pose, target, velocity, dt) {
  const omega = 18,
    t = Math.max(0, Math.min(dt, 0.1)),
    decay = Math.exp(-omega * t);
  for (const k of axes) {
    const delta = target[k] - pose[k];
    if (delta * velocity[k] < 0) velocity[k] = 0;
    const offset = pose[k] - target[k],
      term = velocity[k] + omega * offset;
    const next = target[k] + (offset + term * t) * decay;
    velocity[k] = (velocity[k] - omega * term * t) * decay;
    if (delta * (next - target[k]) > 0) {
      pose[k] = target[k];
      velocity[k] = 0;
    } else pose[k] = next;
  }
  return pose;
}
