import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calibrate,
  fromFace,
  project,
  eyes,
  frustum,
  validFace,
} from "../docs/spatial-math.js";
import { HeadMotionFilter, smoothHeadPose } from "../docs/head-motion.js";
const origin = { x: 0, y: 0, z: 0.4 };
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8);
test("screen plane is fixed for both eyes and changing distance", () => {
  for (const z of [0.18, 0.4, 0.85])
    for (const eye of eyes({ x: 0.07, y: -0.03, z }, true)) {
      const p = project({ x: -0.14, y: 0.02, z: 0 }, eye);
      close(p.x, -0.14);
      close(p.y, 0.02);
      const f = frustum(eye, 0.32, 0.2);
      close((f.left * z) / 0.005 + eye.x, -0.16);
      close((f.top * z) / 0.005 + eye.y, 0.1);
    }
});
test("parallel stereo has opposite disparity in front and behind", () => {
  assert.equal(eyes(origin, false).length, 1);
  const [a, b] = eyes(origin, true);
  close(b.x - a.x, 0.063);
  for (const z of [-0.1, 0.02]) {
    const p = { x: 0.025, y: 0.06, z },
      l = project(p, a),
      r = project(p, b);
    close(l.y, r.y);
    assert.equal(Math.sign(l.x - r.x), Math.sign(z));
  }
});
test("reject invalid landmarks before calibration", () => {
  assert.equal(validFace({ u: 0, v: NaN, span: 50 }), false);
  assert.throws(() => calibrate([], 0.4), RangeError);
  assert.throws(() => calibrate([{ u: 0, v: 0, span: 0 }], 0.4), RangeError);
});
test("calibration tracks distance and clamps large movements", () => {
  const face = { u: 500, v: 300, span: 120 },
    base = calibrate([face], 0.4);
  const neutral = fromFace(face, base);
  close(neutral.x, 0);
  close(neutral.y, 0);
  close(neutral.z, 0.4);
  const p = fromFace({ ...face, u: 9000, span: 240 }, base);
  close(p.z, 0.2);
  close(p.x, -0.18);
});
test("detector rejects a single jump and accepts confirmation", () => {
  const f = new HeadMotionFilter();
  f.reset(origin, 1);
  const jump = { ...origin, x: 0.11 };
  assert.deepEqual(f.update(jump, 50), origin);
  assert.ok(f.update(jump, 100).x > 0);
  const prev = f.update(jump, 150);
  assert.deepEqual(f.update(origin, 100), prev);
  assert.deepEqual(f.update({ ...origin, x: NaN }, 200), prev);
});
test("smoothing is time based at 30 and 120 Hz", () => {
  function at(hz) {
    const p = { ...origin },
      v = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < hz / 3; i++)
      smoothHeadPose(p, { ...origin, x: 0.08 }, v, 1 / hz);
    return p.x;
  }
  close(at(30), at(120));
  assert.ok(at(30) < 0.08);
});
