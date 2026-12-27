# How we turned a private spatial desktop into a small public experiment with Codex

The most useful test for Navi takes five seconds. Move the pointer from left to right. Then open Layers, turn depth all the way down, and repeat. The second pass shows how much of the experience comes from where the windows sit.

## Find the source before editing

Several folders carried the same project name. Some contained adaptations. We used Codex to trace the head tracker back to its callers and compare two independent checkouts. The project notes identified the personal desktop, and both checkouts pointed to the same Git revision. That gave us a baseline without importing the original history.

We started an empty repository and brought over the projection math, the motion filter and the face-processing worker. Reading each module mattered. A math file also contained an unrelated calculator. It stayed behind. So did private services, runtime settings and assets whose redistribution rights were unclear.

## Draw one point first

Take the screen as the plane z = 0. A ray from the eye to a point in the room crosses that plane at the following position.

```js
const k = eye.z / (eye.z - point.z);
const x = eye.x + (point.x - eye.x) * k;
const y = eye.y + (point.y - eye.y) * k;
```

Put the point on the screen and k becomes one. Moving the eye can no longer move that point. We made this a test in [math.test.js](tests/math.test.js). Then we used the same projection for the room grid and each window in [desktop.js](docs/desktop.js).

The original room rendered one view. For the new stereo preview we call the renderer twice, shifting the viewpoint 31.5 mm to either side. A second test checks that horizontal disparity changes sign across the screen plane while vertical coordinates stay aligned. A real viewer is still needed to judge the result.

## Cancel the future, too

The old Center action could start camera access from pointer mode. We separated centering from starting capture. A harder case comes when someone clicks Stop while a browser permission prompt is open.

In [tracking.js](docs/tracking.js), each attempt owns a session object. Every continuation checks that it still belongs to the active session. If a cancelled request hands back a stream, we stop its tracks immediately. We also handle a disconnected track and stalled video.

Codex helped turn this into a browser regression test. Replace getUserMedia with a promise, cancel capture, then resolve the promise with a fake stream. Check that its stop method ran and that the video element stayed empty. This reproduces a timing bug without depending on how fast someone clicks.

## Keep the demo honest

We drew the alpine scene in Canvas with a seeded generator. The public demo needs no model, account or camera. The local edition can use MediaPipe. We ran the real worker on synthetic browser video and exercised teardown paths. That tells us the pipeline runs. It leaves face accuracy, webcam latency and physical stereo comfort for a hardware session.

To experiment, change the depth values in [desktop.js](docs/desktop.js), reload and repeat the five-second test. A point at zero depth should stay glued to the screen.
