let model;
const cdn =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/";
const hosted = !["localhost", "127.0.0.1"].includes(self.location.hostname);
async function verified(url, digest, type) {
  const r = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
  });
  if (!r.ok) throw Error("Download failed");
  const bytes = await r.arrayBuffer();
  const actual = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
  if (actual !== digest) throw Error("Unexpected camera asset digest");
  return type
    ? URL.createObjectURL(new Blob([bytes], { type }))
    : new Uint8Array(bytes);
}
async function setup() {
  const bundle = hosted
    ? await verified(
        cdn + "vision_bundle.mjs",
        "3252b10e0fd26c4095e4b6ee545c1c898120b3a3813388ecd4876abe6f1399a9",
        "text/javascript",
      )
    : "/vendor/vision_bundle.mjs";
  const { FaceLandmarker, FilesetResolver } = await import(bundle);
  let files, source;
  if (hosted) {
    const simd = await FilesetResolver.isSimdSupported();
    const prefix =
      cdn + "wasm/vision_wasm_" + (simd ? "" : "nosimd_") + "internal";
    const [wasmLoaderPath, wasmBinaryPath, modelAssetBuffer] =
      await Promise.all([
        verified(
          prefix + ".js",
          simd
            ? "4a97e2520ba506c680ecd6ba6acfb146888afa0e2746d57f205352bc6ebb82eb"
            : "927def7b465c51b86e4b3060f93646aca4e27121f4b8fc0483786e407ea9cf1f",
          "text/javascript",
        ),
        verified(
          prefix + ".wasm",
          simd
            ? "f00ec4731faa23b3e714d00e88d4d10e2df5c0a427d3a2b4ae6e3526fdd14ef7"
            : "3821ea9b1f7fb8c549ef2a064ef5c85750bf375c545a49fd6eea0df44a95f1f4",
          "application/wasm",
        ),
        verified(
          "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
          "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
        ),
      ]);
    files = { wasmLoaderPath, wasmBinaryPath };
    source = { modelAssetBuffer };
  } else {
    files = await FilesetResolver.forVisionTasks(
      new URL("/vendor", self.location.href).href,
    );
    source = {
      modelAssetPath: new URL(
        "/models/face_landmarker.task",
        self.location.href,
      ).href,
    };
  }
  const options = {
    baseOptions: { ...source, delegate: "GPU" },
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
