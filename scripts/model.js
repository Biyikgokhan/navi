import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const url =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const response = await fetch(url, {
  signal: AbortSignal.timeout(60000),
  redirect: "error",
});
if (!response.ok) throw Error("Model download failed: " + response.status);
const bytes = new Uint8Array(await response.arrayBuffer());
if (
  createHash("sha256").update(bytes).digest("hex") !==
  "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff"
)
  throw Error("Unexpected model digest. File discarded.");
await mkdir(".local", { recursive: true });
await writeFile(".local/face_landmarker.task", bytes);
console.log("Camera model verified and installed locally.");
