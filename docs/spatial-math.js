export const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
// Metres, screen-fixed coordinates. +z points towards the viewer.
export function frustum(eye, width, height, near = 0.005) {
  const z = Math.max(0.12, eye.z);
  return {
    left: (near * (-width / 2 - eye.x)) / z,
    right: (near * (width / 2 - eye.x)) / z,
    top: (near * (height / 2 - eye.y)) / z,
    bottom: (near * (-height / 2 - eye.y)) / z,
  };
}
export function project(point, eye) {
  const k = eye.z / (eye.z - point.z);
  return { x: eye.x + (point.x - eye.x) * k, y: eye.y + (point.y - eye.y) * k };
}
export function calibrate(samples, distance) {
  if (
    !samples.length ||
    !samples.every(validFace) ||
    !Number.isFinite(distance) ||
    distance <= 0
  )
    throw new RangeError("Invalid calibration");
  const mean = (key) =>
    samples.reduce((sum, s) => sum + s[key], 0) / samples.length;
  return {
    cx: mean("u"),
    cy: mean("v"),
    span: mean("span"),
    focal: (mean("span") * distance) / 0.063,
    distance,
  };
}
export function fromFace(face, base, reverse = false) {
  const z = clamp(
    (base.distance * base.span) / Math.max(face.span, 1),
    0.18,
    0.85,
  );
  return {
    x: clamp(
      (((face.u - base.cx) * z) / base.focal) * (reverse ? 1 : -1),
      -0.18,
      0.18,
    ),
    y: clamp((-(face.v - base.cy) * z) / base.focal, -0.18, 0.18),
    z,
  };
}
export class OneEuro {
  constructor(minCutoff = 2.2, beta = 10) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.reset();
  }
  reset() {
    this.value = null;
    this.raw = null;
    this.derivative = 0;
    this.time = null;
  }
  filter(value, time) {
    if (this.time === null) {
      this.value = this.raw = value;
      this.time = time;
      return value;
    }
    const dt = clamp((time - this.time) / 1000, 0.001, 0.2);
    this.time = time;
    const alpha = (f) => 1 / (1 + 1 / (2 * Math.PI * f * dt));
    this.derivative += alpha(1) * ((value - this.raw) / dt - this.derivative);
    this.raw = value;
    this.value +=
      alpha(this.minCutoff + this.beta * Math.abs(this.derivative)) *
      (value - this.value);
    return this.value;
  }
}

export function validFace(face) {
  return (
    !!face &&
    [face.u, face.v, face.span].every(Number.isFinite) &&
    face.span >= 1
  );
}
export function eyes(pose, stereo) {
  return stereo
    ? [-0.0315, 0.0315].map((offset) => ({ ...pose, x: pose.x + offset }))
    : [pose];
}
