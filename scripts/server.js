import { createServer } from "node:http";
import { readFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const files = new Map(
  [
    "index.html",
    "desktop.js",
    "agent.js",
    "model.js",
    "alpine.png",
    "style.css",
    "landscape.js",
    "tracking.js",
    "head-motion.js",
    "spatial-math.js",
    "tracker-worker.js",
  ].map((name) => ["/" + name, "docs/" + name]),
);
files.set("/", "docs/index.html");
const vision = "node_modules/@mediapipe/tasks-vision/";
files.set("/vendor/vision_bundle.mjs", vision + "vision_bundle.mjs");
for (const variant of ["internal", "nosimd_internal", "module_internal"])
  for (const type of ["js", "wasm"]) {
    const name = "vision_wasm_" + variant + "." + type;
    files.set("/vendor/" + name, vision + "wasm/" + name);
  }
files.set("/models/face_landmarker.task", ".local/face_landmarker.task");
const types = {
  png: "image/png",
  js: "text/javascript",
  mjs: "text/javascript",
  css: "text/css",
  html: "text/html",
  wasm: "application/wasm",
};
export function serve(port = 4173) {
  const server = createServer(async (req, res) => {
    const path = req.url.split("?")[0];
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; frame-src https:; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; form-action 'none'; img-src 'self' data:",
    );
    res.setHeader(
      "Permissions-Policy",
      "camera=(self), microphone=(self), geolocation=()",
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    if (
      !["GET", "HEAD"].includes(req.method) ||
      !["localhost", "127.0.0.1"].includes(req.headers.host?.split(":")[0])
    )
      return res.writeHead(403).end();
    try {
      if (path === "/ready") {
        await Promise.all(
          [
            "/vendor/vision_bundle.mjs",
            "/vendor/vision_wasm_internal.wasm",
            "/models/face_landmarker.task",
          ].map((k) => access(files.get(k))),
        );
        return res.writeHead(204).end();
      }
      const file = files.get(path);
      if (!file) return res.writeHead(404).end();
      const data = await readFile(file);
      res.writeHead(200, {
        "Content-Type":
          types[file.split(".").pop()] || "application/octet-stream",
      });
      res.end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  return server.listen(port, "127.0.0.1");
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = serve();
  server.once("listening", () =>
    console.log("Navi • http://127.0.0.1:" + server.address().port),
  );
}
