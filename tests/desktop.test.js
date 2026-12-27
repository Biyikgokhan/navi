import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  applyOperations,
  headMove,
  sorted,
  restore,
} from "../docs/model.js";
import { ask, connection, parseCommand, protocols } from "../docs/agent.js";
test("selecting is not sorting, and only the requested window moves", () => {
  const s = initial(),
    next = applyOperations(s, [{ action: "focus", target: "notes" }]);
  assert.deepEqual(next.windows, s.windows);
  const edited = applyOperations(next, [
    { action: "front" },
    { action: "move_x", value: 0 },
    { action: "move_y", value: -100 },
  ]);
  assert.equal(sorted(edited)[0].id, "notes");
  assert.deepEqual(edited.windows[0], s.windows[0]);
  assert.deepEqual(edited.windows[2], s.windows[2]);
  assert.equal(edited.windows[1].y, -100);
});
test("head displacement moves selected window on three axes from a fixed baseline", () => {
  const w = initial().windows[1],
    base = { x: 0, y: 0, z: 0.4 };
  assert.deepEqual(headMove(w, base, base), w);
  const next = headMove(w, base, { x: -0.05, y: 0.04, z: 0.34 });
  assert.equal(next.x, w.x - 280);
  assert.equal(next.y, w.y - 144);
  assert.equal(next.z, w.z + 168);
  assert.equal(headMove(w, base, { x: 0, y: 0, z: 0.18 }).z, 220);
});
test("explicit layers, clamp and sort at a tie", () => {
  let s = initial();
  for (const id of ["notes", "gallery"])
    s = applyOperations(s, [
      { action: "depth", target: id, value: 1000 },
      { action: "front", target: id },
    ]);
  assert.equal(sorted(s)[0].id, "gallery");
  assert.equal(s.windows[0].z, 220);
  assert.equal(
    applyOperations(s, [{ action: "layer", value: "archive" }]).windows[0].z,
    -520,
  );
});
test("a failed batch never changes state or executes arbitrary actions", () => {
  const s = initial();
  for (const invalid of [
    { action: "camera" },
    { action: "move_x", value: NaN },
    { action: "exec" },
    { action: "depth", value: "1" },
    { action: "open", target: "absent" },
  ]) {
    assert.throws(() => applyOperations(s, [{ action: "close" }, invalid]));
    assert.deepEqual(s, initial());
  }
});
test("restore whitelists geometry, not text or settings", () => {
  const s = initial();
  s.windows[1].text = "hidden";
  s.key = "hidden";
  assert.equal(
    JSON.stringify(restore(JSON.stringify(s))).includes("hidden"),
    false,
  );
  s.windows[2].id = "invalid";
  assert.throws(() => restore(JSON.stringify(s)));
});
test("built-in Turkish and English commands", () => {
  for (const t of [
    "Masaüstüne açıl!",
    "Manzaraya açıl",
    "Navi açıl",
    "Open view",
  ])
    assert.equal(parseCommand(t)[0].action, "room_open");
  assert.equal(parseCommand("odayı geri getir")[0].action, "room_close");
  assert.equal(parseCommand("notları öne getir")[0].target, "notes");
  assert.equal(parseCommand("gallery left")[0].value, -440);
});
test("agent connectors block insecure remote endpoints and URL credentials", () => {
  for (const u of [
    "http://example.org/",
    "https://user@example.org/",
    "https://example.org/?x=1",
    "file:///tmp",
  ])
    assert.throws(() => connection("custom", u, "", ""));
  assert.equal(connection("custom", protocols.custom, "", "").kind, "custom");
});
test("connector formats expose only intended context", async (t) => {
  let request;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    request = options;
    const content = JSON.stringify({ actions: [{ action: "front" }] });
    return Response.json({
      message: { content },
      choices: [{ message: { content } }],
      actions: [{ action: "front" }],
    });
  });
  for (const kind of Object.keys(protocols)) {
    const state = initial();
    state.windows[0].text = "not-for-agent";
    state.windows[0].url = "not-for-agent";
    const result = await ask(
      connection(kind, protocols[kind], "example", ""),
      "raise",
      state,
      new AbortController().signal,
    );
    assert.equal(result.actions[0].action, "front");
    assert.ok(!request.body.includes("not-for-agent"));
    assert.equal(request.redirect, "error");
    assert.equal(request.credentials, "omit");
  }
});
