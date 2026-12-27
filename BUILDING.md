# What a lost interaction taught us about rebuilding Navi with Codex

The first public demo looked like a spatial desktop. Selecting a window brought it to the center and sent the others to the sides. That made for a tidy screenshot. It also erased the arrangement someone had just made.

The owner's feedback gave us a simple regression test. Drag a window, select another one, then compare every window's position and depth. Nothing should move.

## Find the original behavior

We used Codex to compare two checkouts of the personal desktop and follow the tracking and window operations to their callers. Both checkouts had the same revision. The original treated selection, dragging and depth as separate operations. It also had an alpine opening behind the room.

We kept the public visual design, brought back the original Z range and layer presets, and restored the mountain artwork. The private browser and agent services stayed out of the repository.

## Keep the eye and the window separate

Take the screen as the plane z = 0. A ray from the eye to a point in the room intersects it here.

```js
const k = eye.z / (eye.z - point.z);
const x = eye.x + (point.x - eye.x) * k;
const y = eye.y + (point.y - eye.y) * k;
```

Put a point on the screen and k becomes one. Moving the eye cannot move that point. Behind the screen, the same movement exposes a different part of the room. We tested this property in [math.test.js](tests/math.test.js).

We originally interpreted stereo as a request for two images. The intended effect was head-coupled motion parallax. The revised renderer uses one estimated viewpoint. In **Head move**, we hold that viewpoint steady and apply the change in head position to one window. **Drop** returns motion to the camera. Two distinct modes prevent the eye and the window from chasing each other.

## Make cancellation testable

Center used to be able to request camera permission. Now it only resets the view or recalibrates. A second case is harder to catch by hand. Stop capture while the browser prompt is open, then grant permission late.

In [tracking.js](docs/tracking.js) every continuation checks its session. We replaced the permission request with a promise in [the browser test](tests/browser.js), cancelled capture and resolved the promise with a fake stream. Its stop method must run and the video element must stay empty.

## Give the agent the same controls

Navi sends the agent only the submitted command and the geometry needed to move windows. A response describes operations, which [the model](docs/model.js) validates and applies to a copy. An unsupported action rejects the batch. Undo restores the previous arrangement.

We tested a real HTTP round trip against a local test agent and checked that private note text stayed out of the request. We separately tested the real face model on synthetic video and fed simulated landmarks through calibration and movement. These tests answer different questions. A human session is still needed to tune the feel of tracking.

Try the regression test yourself. Put Notes behind Gallery, pick Layers, and open the mountain view. Restore the room. Your placement should survive all three actions.
