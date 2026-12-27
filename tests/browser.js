import { chromium } from "playwright";
import assert from "node:assert/strict";
import { once } from "node:events";
import { serve } from "../scripts/server.js";
const server = serve(0);
await once(server, "listening");
const url = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || undefined,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (!r.url().startsWith(url)) errors.push(r.url());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = async (name) => button(name).click();
  const status = (text) => page.getByText(text, { exact: true }).waitFor();
  await page.goto(url);
  console.log(
    await page.title(),
    await page.getByRole("button").allTextContents(),
  );
  await page.keyboard.press("Tab");
  assert.equal(
    await button("Start camera").evaluate(
      (el) => el === document.activeElement,
    ),
    true,
  );
  assert.equal((await fetch(url + "/.git/config")).status, 404);
  assert.equal((await fetch(url + "/package.json")).status, 404);
  await page.route("**/ready", (route) => route.fulfill({ status: 204 }));
  await page.evaluate(() => {
    window.calls = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      window.calls++;
      throw new DOMException("test", "NotAllowedError");
    };
  });
  await click("Center");
  await click("Play demo");
  const transform = () =>
    page
      .locator(".layers")
      .first()
      .evaluate((n) => n.style.transform);
  const before = await transform();
  await page.waitForTimeout(300);
  assert.notEqual(await transform(), before);
  await click("Stop demo");
  await click("Center");
  await click("Freeze");
  const bounds = async (id) => page.locator("." + id).boundingBox();
  const windowZ = async (id) =>
    page.locator("[data-id=" + id + "] .bar small").textContent();
  const layout = async () =>
    Promise.all(
      ["gallery", "notes", "layers"].map(async (id) => [
        await bounds(id),
        await windowZ(id),
      ]),
    );
  await page.waitForTimeout(100);
  const saved = await layout();
  await click("Notes");
  assert.deepEqual(await layout(), saved);
  await click("Front");
  await page.waitForTimeout(100);
  assert.equal(await windowZ("notes"), "Z 120");
  assert.deepEqual(await bounds("gallery"), saved[0][0]);
  await click("Undo");
  await page.waitForTimeout(100);
  assert.deepEqual(await layout(), saved);
  await click("Gallery");
  const move = async (selector, dx, dy) => {
    const box = await page.locator(selector).boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(130);
  };
  await move(".gallery .bar", -62, 53);
  const a = await bounds("gallery");
  assert.ok(
    Math.abs(a.x - saved[0][0].x + 62) < 2 &&
      Math.abs(a.y - saved[0][0].y - 53) < 2,
  );
  assert.deepEqual(await bounds("notes"), saved[1][0]);
  await move(".gallery .grip", 45, 24);
  assert.ok((await bounds("gallery")).width > a.width + 40);
  await page.getByRole("slider", { name: "Window depth" }).fill("-490");
  assert.equal(await windowZ("gallery"), "Z -490");
  await page
    .getByRole("combobox", { name: "Layer", exact: true })
    .selectOption("focus");
  assert.equal(await windowZ("gallery"), "Z 100");
  await click("Minimize Gallery");
  assert.equal(await bounds("gallery"), null);
  await click("Gallery");
  await click("Overview");
  await click("Overview");
  await click("Notes");
  await click("Front");
  await page
    .getByRole("textbox", { name: "Temporary notes" })
    .fill("Private scratchpad");
  await click("New note");
  await click("Close Note 1");
  await click("Gallery");
  await click("Front");
  await click("Next landscape");
  await status("Blue Hour");
  await click("Settings");
  await click("Glass");
  await click("Save layout");
  await click("Close");
  const storage = await page.evaluate(() => JSON.stringify(localStorage));
  assert.ok(!storage.includes("Private scratchpad"));
  const command = async (t) => {
    await click("Agent");
    await page.locator("#command").fill(t);
    await click("Send");
  };
  await command("Masaüstüne açıl");
  await button("Restore room").waitFor();
  await command("odayı geri getir");
  await button("Open view").waitFor();
  await command("notları öne getir");
  assert.equal(await windowZ("notes"), "Z 220");
  await command("not al: Kar manzarası");
  assert.equal(
    await page.locator("[data-id=note-1] textarea").inputValue(),
    "Kar manzarası",
  );
  await click("Undo");
  assert.ok(await page.locator("[data-id=note-1]").isHidden());
  await page.evaluate(() => {
    window.SpeechRecognition = class {
      start() {
        this.onresult({ results: [[{ transcript: "masaüstüne açıl" }]] });
        this.onend();
      }
      abort() {}
    };
  });
  await click("Agent");
  await page.locator("#instant").check();
  await click("Dictate");
  await click("Restore room");
  await click("Resume");
  console.log(
    "PASS independent select, XY drag, resize, Z, undo, layers, windows, layout privacy and commands",
  );
  await click("How to use Navi");
  await click("Close");
  assert.equal(await page.evaluate(() => window.calls), 0);
  await click("Start camera");
  await status("Permission denied");
  await page.evaluate(
    () =>
      (navigator.mediaDevices.getUserMedia = () =>
        new Promise((resolve) => {
          window.grant = () =>
            resolve({
              getTracks: () => [{ stop: () => (window.released = true) }],
            });
        })),
  );
  await click("Start camera");
  await status("Waiting for permission");
  await click("Stop camera");
  await page.evaluate(() => window.grant());
  await page.waitForFunction(() => window.released);
  assert.ok(
    await page.evaluate(() => !document.querySelector("video").srcObject),
  );
  console.log(
    "PASS desktop, keyboard, no implicit capture, denial, late grant, controls",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await status("Motion frozen");
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [844, 390],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll("footer button,header button")].every(
            (b) => {
              const r = b.getBoundingClientRect();
              return (
                r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
              );
            },
          ),
      ),
      "controls outside " + width,
    );
  }
  await click("Resume");
  await page.keyboard.press("ArrowRight");
  console.log("PASS reduced motion and four viewport sizes");
  await page.unroute("**/ready");
  await page.reload();
  if ((await fetch(url + "/ready")).ok) {
    await page.evaluate(() => {
      const original = navigator.mediaDevices.getUserMedia.bind(
        navigator.mediaDevices,
      );
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        if (constraints.audio !== false) throw Error("audio requested");
        const s = await original(constraints);
        window.track = s.getVideoTracks()[0];
        return s;
      };
    });
    const off = async () =>
      page.waitForFunction(
        () =>
          window.track?.readyState === "ended" &&
          !document.querySelector("video").srcObject,
      );
    for (const action of [
      "stop",
      "hide",
      "ended",
      "escape",
      "freeze",
      "pagehide",
    ]) {
      await click("Start camera");
      await page.waitForFunction(() => window.track?.readyState === "live");
      if (action === "stop") {
        await page.waitForFunction(
          () =>
            [
              "Looking for a face",
              "Tracking unavailable",
              "Model timed out",
              "Tracking stalled",
            ].includes(document.querySelector("#status").textContent),
          null,
          { timeout: 60000 },
        );
        assert.equal(
          await page.locator("#status").textContent(),
          "Looking for a face",
        );
        await click("Stop camera");
      } else if (action === "hide")
        await page.evaluate(() => {
          Object.defineProperty(document, "hidden", {
            configurable: true,
            value: true,
          });
          document.dispatchEvent(new Event("visibilitychange"));
          delete document.hidden;
        });
      else if (action === "ended")
        await page.evaluate(() =>
          window.track.dispatchEvent(new Event("ended")),
        );
      else if (action === "escape") await page.keyboard.press("Escape");
      else if (action === "freeze") {
        await click("Freeze");
        await click("Resume");
      } else
        await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
      await off();
    }
    console.log(
      "PASS local MediaPipe inference on synthetic video and six camera teardown paths",
    );
  } else {
    await click("Start camera");
    await status("Run npm ci and npm run setup:camera first");
    console.log(
      "PASS missing model fallback. SKIP inference and capture lifecycle (run npm run setup:camera).",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
