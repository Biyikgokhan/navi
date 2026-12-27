import { calibrate, fromFace, validFace } from "./spatial-math.js";
import { HeadMotionFilter } from "./head-motion.js";

// Every async callback belongs to one session. A late grant must never
// attach a cancelled stream or touch the next session's worker.
export function createTracking(video, onPose, onStatus) {
  let current = null;
  const report = (message) => onStatus(message, !!current);
  const release = (stream) =>
    stream?.getTracks().forEach((track) => track.stop());
  function stop(message = "Camera off") {
    const session = current;
    current = null;
    if (session) {
      clearTimeout(session.timer);
      clearTimeout(session.deadline);
      session.worker?.terminate();
      release(session.stream);
      video.srcObject = null;
    }
    report(message);
  }
  function center() {
    if (!current) return;
    current.base = null;
    current.filter.reset();
    report("Look straight ahead");
  }
  async function start() {
    if (current || document.hidden) return;
    const s = (current = { filter: new HeadMotionFilter() });
    const active = () => current === s;
    const fail = (message) => {
      if (active()) stop(message);
    };
    function deadline(ms, message) {
      clearTimeout(s.deadline);
      s.deadline = setTimeout(() => fail(message), ms);
    }
    report("Preparing camera");
    try {
      if (
        !window.isSecureContext ||
        !navigator.mediaDevices?.getUserMedia ||
        !window.createImageBitmap ||
        !window.Worker
      )
        return fail("Camera unavailable here");
      deadline(12000, "Camera setup timed out");
      if (
        ["localhost", "127.0.0.1"].includes(location.hostname) &&
        !(await fetch("/ready")).ok
      )
        return fail("Run npm ci and npm run setup:camera first");
      if (!active()) return;
      report("Waiting for permission");
      deadline(45000, "Permission timed out");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 640 },
          height: { ideal: 360 },
          frameRate: { ideal: 20, max: 24 },
        },
      });
      if (!active()) return release(stream);
      s.stream = stream;
      const track = stream.getVideoTracks()[0];
      if (!track || track.readyState === "ended")
        return fail("Camera disconnected");
      track.addEventListener("ended", () => fail("Camera disconnected"));
      video.srcObject = stream;
      deadline(12000, "Video timed out");
      await video.play();
      if (!active()) return;
      report("Loading face model");
      const worker = (s.worker = new Worker(
        new URL("./tracker-worker.js", import.meta.url),
      ));
      deadline(90000, "Model timed out");
      worker.onerror = () => fail("Tracking unavailable");
      worker.onmessageerror = worker.onerror;
      worker.onmessage = ({ data }) => {
        if (!active()) return;
        if (data.type === "error") return fail("Tracking unavailable");
        if (data.type === "ready") {
          report("Look straight ahead");
        } else if (data.type === "result") {
          if (
            validFace(data.face) &&
            performance.now() - data.timestamp < 650
          ) {
            if (!s.base) s.base = calibrate([data.face], 0.4);
            onPose(
              s.filter.update(fromFace(data.face, s.base), performance.now()),
            );
            report("Head tracking on");
          } else report("Looking for a face");
        } else return;
        deadline(10000, "Tracking stalled");
        s.timer = setTimeout(
          capture,
          Math.max(0, 50 - (data.processingMs || 0)),
        );
      };
      worker.postMessage({ type: "init" });
      async function capture() {
        if (!active()) return;
        if (video.readyState < 2 || s.last === video.currentTime) {
          s.timer = setTimeout(capture, 30);
          return;
        }
        s.last = video.currentTime;
        const timestamp = performance.now();
        const scale = Math.min(
          1,
          640 / Math.max(video.videoWidth, video.videoHeight),
        );
        const width = Math.round(video.videoWidth * scale),
          height = Math.round(video.videoHeight * scale);
        let bitmap;
        try {
          bitmap = await createImageBitmap(video, {
            resizeWidth: width,
            resizeHeight: height,
          });
          if (!active()) return bitmap.close();
          worker.postMessage(
            { type: "frame", bitmap, width, height, timestamp },
            [bitmap],
          );
        } catch {
          bitmap?.close();
          fail("Frame unavailable");
        }
      }
    } catch (error) {
      fail(
        {
          NotAllowedError: "Permission denied",
          NotFoundError: "No camera found",
          NotReadableError: "Camera busy",
        }[error.name] || "Camera unavailable",
      );
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && current) stop();
  });
  window.addEventListener("pagehide", () => {
    if (current) stop();
  });
  return {
    start,
    stop,
    center,
    get active() {
      return !!current;
    },
  };
}
