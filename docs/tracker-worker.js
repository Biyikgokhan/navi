let model;
async function setup() {
  const { FaceLandmarker, FilesetResolver } = await import(
    "/vendor/vision_bundle.mjs"
  );
  const files = await FilesetResolver.forVisionTasks(
    new URL("/vendor", self.location.href).href,
  );
  const options = {
    baseOptions: {
      modelAssetPath: new URL(
        "/models/face_landmarker.task",
        self.location.href,
      ).href,
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numFaces: 1,
    minFaceDetectionConfidence: 0.4,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputFaceBlendshapes: false,
    outputFacialTransformationMatrixes: true,
  };
  try {
    model = await FaceLandmarker.createFromOptions(files, options);
  } catch {
    options.baseOptions.delegate = "CPU";
    model = await FaceLandmarker.createFromOptions(files, options);
  }
  self.postMessage({
    type: "ready",
    pipeline: "head-lite",
    backend: options.baseOptions.delegate,
  });
}
self.onmessage = async ({ data }) => {
  if (data.type === "init") {
    try {
      await setup();
    } catch (e) {
      self.postMessage({ type: "error", message: String(e.message || e) });
    }
    return;
  }
  if (data.type !== "frame") return;
  try {
    const started = performance.now(),
      { width, height } = data;
    const result = model.detectForVideo(data.bitmap, data.timestamp),
      p = result.faceLandmarks?.[0];
    let face = null;
    if (p) {
      const a = { x: (p[33].x + p[133].x) / 2, y: (p[33].y + p[133].y) / 2 },
        b = { x: (p[362].x + p[263].x) / 2, y: (p[362].y + p[263].y) / 2 };
      const mat = result.facialTransformationMatrixes?.[0]?.data;
      const correction = mat
        ? Math.hypot(mat[0], mat[1]) / Math.hypot(mat[0], mat[1], mat[2])
        : 1;
      if (correction > 0.72)
        face = {
          u: (a.x + b.x) * 0.5 * 1920,
          v: ((a.y + b.y) * 0.5 * 1920 * height) / width,
          span:
            Math.hypot(
              (a.x - b.x) * 1920,
              ((a.y - b.y) * 1920 * height) / width,
            ) / Math.max(0.65, correction),
        };
    }
    self.postMessage({
      type: "result",
      face,
      timestamp: data.timestamp,
      processingMs: performance.now() - started,
      pipeline: "head-lite",
    });
    return;
  } catch (e) {
    self.postMessage({ type: "error", message: String(e.message || e) });
  } finally {
    data.bitmap.close();
  }
};
