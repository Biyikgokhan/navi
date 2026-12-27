import { chromium } from "playwright";
import { once } from "node:events";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { serve } from "../scripts/server.js";
const app = serve(0);
await once(app, "listening");
const url = "http://127.0.0.1:" + app.address().port;
let received;
const agent = createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", url);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  let data = "";
  for await (const chunk of req) data += chunk;
  received = JSON.parse(data);
  res.setHeader("Content-Type", "application/json");
  res.end(
    JSON.stringify({
      actions: [
        { action: "move_x", target: "notes", value: 200 },
        { action: "depth", target: "notes", value: 137 },
      ],
    }),
  );
}).listen(0, "127.0.0.1");
await once(agent, "listening");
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
  page.setDefaultTimeout(6500);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto(url);
  await page.locator("textarea").first().fill("Private scratchpad");
  await click("Settings");
  await page.selectOption("#provider", "custom");
  await page.fill(
    "#endpoint",
    "http://127.0.0.1:" + agent.address().port + "/navi",
  );
  await click("Apply settings");
  await click("Agent");
  await page.fill("#command", "move notes");
  await click("Send");
  await page.waitForSelector("#assistant", { state: "hidden" });
  assert.equal(received.command, "move notes");
  assert.ok(!JSON.stringify(received).includes("Private scratchpad"));
  assert.equal(await page.locator(".notes .bar small").textContent(), "Z 137");
  await click("Undo");
  assert.equal(await page.locator(".notes .bar small").textContent(), "Z -110");
  console.log(
    "PASS real loopback JSON adapter, no note content, one-step undo",
  );
  await page.route("**/ready", (r) => r.fulfill({ status: 204 }));
  await page.route("**/tracker-worker.js", (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body: `
 let moving=false;
 const channel=new BroadcastChannel('navi-test');
 channel.onmessage=()=>moving=true;
 self.onmessage=({data:d})=>{
 if(d.type==='init')return postMessage({type:'ready'});
 d.bitmap.close();
 postMessage({type:'result',timestamp:d.timestamp,face:moving?{u:592,v:455,span:127}:{u:500,v:400,span:110}});
 };
 `,
    }),
  );
  await click("Gallery");
  await click("Start camera");
  await page.getByText("Head tracking on", { exact: true }).waitFor();
  const a = await page.locator(".gallery").boundingBox();
  await click("Head move");
  await page.evaluate(() =>
    new BroadcastChannel("navi-test").postMessage("move"),
  );
  await page.waitForFunction(
    () => Number(document.querySelector("#depth").value) > 125,
  );
  const b = await page.locator(".gallery").boundingBox();
  assert.ok(b.x < a.x - 25 && b.y > a.y + 5);
  await click("Drop");
  await page.keyboard.press("Escape");
  assert.ok(Number(await page.inputValue("#depth")) > 125);
  await click("Undo");
  assert.equal(await page.inputValue("#depth"), "60");
  console.log(
    "PASS simulated moving face through calibration, filtering, head move and drop",
  );
} finally {
  await browser.close();
  app.close();
  agent.close();
}
