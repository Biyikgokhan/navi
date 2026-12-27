import { project, clamp } from "./spatial-math.js";
import { smoothHeadPose } from "./head-motion.js";
import { createTracking } from "./tracking.js";
import { paint } from "./landscape.js";
import {
  initial,
  constrain,
  visible,
  selected,
  sorted,
  zoneFor,
  headMove,
  restore,
  applyOperations,
} from "./model.js";
import { protocols, connection, ask, parseCommand } from "./agent.js";
const $ = (s) => document.querySelector(s),
  view = $(".view"),
  canvas = $(".room"),
  mountain = $(".mountain");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const origin = { x: 0, y: 0, z: 0.4 },
  pose = { ...origin },
  velocity = { x: 0, y: 0, z: 0 };
const fresh = () => initial(innerHeight > innerWidth * 1.2);
const storageKey = "navi-layout-2";
let state = fresh();
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) state = restore(saved);
} catch {}
let target = { ...origin },
  frame = 0,
  last = 0,
  demo = 0,
  scene = 0,
  frozen = reduced.matches;
let overview = false,
  gesture = null,
  hold = null,
  face = null,
  noticeTimer,
  revision = 0;
const history = [],
  elements = new Map(),
  names = {
    gallery: "Gallery",
    notes: "Notes",
    layers: "Layers",
    browser: "Browser",
  };
const title = (id) => names[id] || "Note " + id.slice(5);
const press = (s, value) => $(s).setAttribute("aria-pressed", String(!!value));
const button = (label, fn, description) => {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = fn;
  if (description) {
    b.title = description;
    b.setAttribute("aria-label", description);
  }
  return b;
};
function hint() {
  $("#hint").textContent = hold
    ? "Lean to move · H to drop · Esc to cancel"
    : state.opened
      ? "Mountain view · Choose a window to return"
      : overview
        ? "Select a window to return"
        : demo
          ? "Simulated viewpoint · Camera off"
          : camera.active
            ? "Center to calibrate · H to move a window"
            : frozen
              ? "Motion frozen"
              : "Drag a title bar · Scroll on it to change depth";
}
function notify(message) {
  clearTimeout(noticeTimer);
  $("#hint").classList.add("notice");
  $("#hint").textContent = message;
  noticeTimer = setTimeout(() => {
    $("#hint").classList.remove("notice");
    noticeTimer = 0;
    hint();
  }, 3500);
}
function redraw() {
  if (!frame) frame = requestAnimationFrame(draw);
}
function setTarget(next) {
  target = next;
  redraw();
}
function snapshot() {
  history.push({ layout: structuredClone(state), texts: new Map() });
  if (history.length > 40) history.shift();
  revision++;
  $("#undo").disabled = false;
}
function finishHead(cancel = false) {
  if (!hold) return;
  if (cancel) {
    Object.assign(selected(state), hold.window);
    history.pop();
  }
  hold = null;
  sync();
  if (face) setTarget(face);
}
function toggleHead() {
  if (hold) return finishHead();
  if (!face || !camera.active || performance.now() - face.time > 600)
    return notify("Start camera and face the screen first");
  if (!visible(selected(state)) || state.opened || overview)
    return notify("Select a visible window first");
  snapshot();
  hold = { window: { ...selected(state) }, base: face };
  sync();
}
const camera = createTracking(
  $("video"),
  (next) => {
    face = { ...next, time: performance.now() };
    if (hold) {
      Object.assign(selected(state), headMove(hold.window, hold.base, next));
      updateDepth();
      redraw();
    } else if (!gesture) setTarget(next);
  },
  (message, active) => {
    if ($("#status").textContent !== message)
      $("#status").textContent = message;
    $("#camera").classList.toggle("on", active);
    $("#camera span").textContent = active ? "Stop camera" : "Start camera";
    if (!active) {
      face = null;
      finishHead();
      setTarget({ ...origin });
    }
    if (message === "Looking for a face") {
      face = null;
      if (hold) {
        finishHead();
        notify("Face lost · window dropped");
      }
    }
    if (!noticeTimer && message !== "Head tracking on") hint();
  },
);
function select(id) {
  if (hold) finishHead();
  if (overview) overview = false;
  const w = state.windows.find((w) => w.id === id);
  if (!w) return;
  if (!visible(w) || state.opened) snapshot();
  state.opened = false;
  w.closed = w.minimized = false;
  state.active = id;
  revision++;
  sync();
}
function run(ops) {
  if (hold) finishHead();
  const edits = [];
  const next = applyOperations(state, ops, edits);
  if (
    ops.some((a) => ["focus", "open", "new_note"].includes(a.action)) &&
    !ops.some((a) => a.action === "room_open")
  )
    next.opened = false;
  snapshot();
  overview = false;
  state = next;
  sync();
  const texts = history.at(-1).texts;
  for (const { id, action, value } of edits) {
    const input = elements.get(id).querySelector("textarea");
    if (!texts.has(id)) texts.set(id, { before: input.value });
    input.value = (action === "append" ? input.value + value : value).slice(
      0,
      15000,
    );
    texts.get(id).after = input.value;
  }
}
function act(action, value, target) {
  run([{ action, value, target }]);
}
function undo() {
  if (hold) return finishHead(true);
  if (!history.length) return;
  const previous = history.pop();
  state = previous.layout;
  for (const [id, text] of previous.texts) {
    const input = elements.get(id)?.querySelector("textarea");
    if (input && input.value === text.after) input.value = text.before;
  }
  revision++;
  overview = false;
  sync();
}
function updateDepth() {
  const w = selected(state);
  $("#selection").textContent = title(w.id) + " · Z " + w.z;
  $("#depth").value = w.z;
  $("#layer").value = zoneFor(w.z);
  for (const item of state.windows) {
    const el = elements.get(item.id);
    if (!el) continue;
    el.querySelector(".bar small").textContent = "Z " + item.z;
  }
  const signature = sorted(state)
    .map((e) => e.id)
    .join(",");
  const list = $("#order");
  if (list.dataset.order !== signature) {
    list.dataset.order = signature;
    list.replaceChildren(
      ...sorted(state).map((entry) => button("", () => select(entry.id))),
    );
  }
  sorted(state).forEach((entry, i) => {
    const b = list.children[i];
    const label = title(entry.id) + "   " + entry.z;
    if (b.textContent !== label) b.textContent = label;
    b.setAttribute("aria-pressed", String(entry.id === state.active));
  });
}
function mount(w) {
  const id = w.id;
  let el = $('[data-id="' + id + '"]');
  if (!el) {
    el = document.createElement("section");
    el.className = "window notes";
    el.dataset.id = id;
    el.innerHTML =
      '<h2>Field notes</h2><textarea spellcheck="false"></textarea><small>Clears on reload</small>';
    el.querySelector("textarea").setAttribute("aria-label", title(id));
    view.append(el);
  }
  const bar = document.createElement("div");
  bar.className = "bar";
  const name = document.createElement("span");
  name.textContent = title(id);
  bar.append(
    name,
    document.createElement("small"),
    button("−", () => act("minimize", null, id), "Minimize " + title(id)),
    button("×", () => act("close", null, id), "Close " + title(id)),
  );
  const grip = document.createElement("span");
  grip.className = "grip";
  grip.title = "Resize";
  el.prepend(bar);
  el.append(grip);
  elements.set(id, el);
  el.addEventListener("pointerdown", (e) => {
    if (overview) {
      e.preventDefault();
      select(id);
      return;
    }
    if (!e.target.closest("#order") && state.active !== id) select(id);
  });
  el.addEventListener("focusin", (e) => {
    if (!e.target.closest("#order") && state.active !== id && !overview)
      select(id);
  });
  bar.addEventListener(
    "wheel",
    (e) => {
      if (overview || gesture || hold) return;
      e.preventDefault();
      act(
        "depth",
        state.windows.find((v) => v.id === id).z - Math.sign(e.deltaY) * 40,
        id,
      );
    },
    { passive: false },
  );
  for (const handle of [bar, grip])
    handle.onpointerdown = (e) => {
      if (e.button !== 0 || e.target.closest("button") || overview || gesture)
        return;
      e.preventDefault();
      select(id);
      snapshot();
      const current = selected(state),
        start = { ...current },
        size = handle === grip;
      const k = Number(el.dataset.scale) || 1;
      const dxFactor = 1800 / innerWidth / k,
        dyFactor = 900 / innerHeight / k;
      gesture = { id };
      handle.setPointerCapture(e.pointerId);
      handle.onpointermove = (ev) => {
        if (!gesture || e.pointerId !== ev.pointerId) return;
        const dx = ev.clientX - e.clientX,
          dy = ev.clientY - e.clientY;
        if (size) {
          current.w = clamp(start.w + dx / k, 260, 1000);
          current.h = clamp(start.h + dy / k, 190, 700);
          current.x = start.x + ((current.w - start.w) * 900) / innerWidth;
          current.y = start.y + ((current.h - start.h) * 450) / innerHeight;
        } else {
          current.x = start.x + dx * dxFactor;
          current.y = start.y + dy * dyFactor;
        }
        constrain(current);
        redraw();
      };
      handle.onlostpointercapture = () => {
        gesture = null;
        handle.onpointermove = null;
        sync();
      };
    };
}
function sync() {
  for (const [id, el] of elements)
    if (!state.windows.some((w) => w.id === id)) el.hidden = true;
  for (const w of state.windows) {
    if (!elements.has(w.id)) mount(w);
    const el = elements.get(w.id);
    el.hidden = !visible(w);
    el.classList.toggle("selected", state.active === w.id);
    el.inert = state.opened;
    if (w.closed && w.id === "browser") $("iframe").removeAttribute("src");
  }
  document.body.classList.toggle("opened", state.opened);
  document.body.classList.toggle("overview", overview);
  $("#open").textContent = state.opened ? "Restore room" : "Open view";
  press("#open", state.opened);
  $("#roomDepth").value = state.depth * 100;
  $("#inspector").hidden =
    overview || state.opened || !visible(selected(state));
  $("#undo").disabled = !history.length;
  $("#head").textContent = hold ? "Drop" : "Head move";
  press("#head", hold);
  press("#overview", overview);
  const dock = $(".switch");
  const ids = state.windows.map((w) => w.id).join();
  if (dock.dataset.ids !== ids) {
    dock.dataset.ids = ids;
    dock.replaceChildren(
      ...state.windows.map((w) => button(title(w.id), () => select(w.id))),
      button(
        "+",
        () => {
          try {
            act("new_note");
          } catch (e) {
            notify(e.message);
          }
        },
        "New note",
      ),
    );
  }
  state.windows.forEach((w, i) => {
    const b = dock.children[i];
    b.setAttribute("aria-pressed", String(w.id === state.active && visible(w)));
    b.classList.toggle("inactive", !visible(w));
  });
  updateDepth();
  hint();
  redraw();
}
function render(eye) {
  const w = view.clientWidth,
    h = view.clientHeight,
    scale = w / 0.32,
    ratio = Math.min(1.5, devicePixelRatio);
  if (!w || !h) return;
  if (
    canvas.width !== Math.round(w * ratio) ||
    canvas.height !== Math.round(h * ratio)
  ) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const c = canvas.getContext("2d");
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.clearRect(0, 0, w, h);
  function point(x, y, z) {
    const p = project(
      { x: x * 0.16, y: (y * h) / scale / 2, z: z * state.depth },
      eye,
    );
    return [w / 2 + p.x * scale, h / 2 - p.y * scale];
  }
  mountain.style.transform =
    "translate(" + -eye.x * scale * 0.09 + "px," + eye.y * scale * 0.09 + "px)";
  const [l, t] = point(-0.66, 0.72, -0.3),
    [r, b] = point(0.66, -0.72, -0.3);
  const sky = c.createLinearGradient(0, 0, 0, h);
  const glass = document.body.classList.contains("glass");
  sky.addColorStop(0, glass ? "#d7f4fae0" : "#e1efff");
  sky.addColorStop(0.5, glass ? "#f8ffffcc" : "#f7fbff");
  sky.addColorStop(1, glass ? "#c3e4e4df" : "#c9dcea");
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  c.clearRect(l, t, r - l, b - t);
  c.fillStyle = "#edf7ff30";
  c.fillRect(l, t, r - l, b - t);
  c.strokeStyle = "#57739960";
  c.strokeRect(l, t, r - l, b - t);
  c.beginPath();
  for (let i = 0; i <= 7; i++) {
    const z = (-0.3 * i) / 7;
    c.moveTo(...point(-1, -1, z));
    for (const [x, y] of [
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ])
      c.lineTo(...point(x, y, z));
  }
  for (let i = -1; i <= 1; i += 0.25)
    for (const side of [-1, 1]) {
      c.moveTo(...point(i, side, 0));
      c.lineTo(...point(i, side, -0.3));
      c.moveTo(...point(side, i, 0));
      c.lineTo(...point(side, i, -0.3));
    }
  c.strokeStyle = "#36598527";
  c.lineWidth = 1;
  c.stroke();
  const stack = sorted(state),
    cols = w < 650 ? 2 : Math.min(3, stack.length),
    rows = Math.ceil(stack.length / cols);
  const top = h < 590 ? 58 : 85,
    bottom = h < 590 ? 82 : 166,
    space = Math.max(140, h - top - bottom);
  stack.forEach((win, i) => {
    const el = elements.get(win.id),
      z = win.z * 0.00032;
    const p = project(
      { x: (win.x / 1800) * 0.32, y: ((-win.y / 900) * h) / scale, z },
      eye,
    );
    const width = Math.min(w - 32, win.w),
      height = Math.min(
        space,
        win.h,
        win.id === "gallery" ? 44 + width * 0.56 : Infinity,
      );
    let k = Math.min(eye.z / (eye.z - z), (w - 16) / width, space / height);
    let x = w / 2 + p.x * scale,
      y = top + space / 2 - p.y * scale;
    if (overview) {
      k = Math.min(0.82, (w / cols - 16) / width, (space / rows - 12) / height);
      x = (((i % cols) + 0.5) * w) / cols;
      y = top + ((Math.floor(i / cols) + 0.5) * space) / rows;
    } else {
      x = clamp(
        x,
        Math.min(100, (width * k) / 2),
        w - Math.min(100, (width * k) / 2),
      );
      y = clamp(
        y,
        top + (height * k) / 2 - 12,
        h - bottom + (height * k) / 2 - 60,
      );
    }
    el.style.width = width + "px";
    el.style.height = height + "px";
    el.dataset.scale = k;
    el.style.transform =
      "translate(-50%,-50%) translate(" +
      x +
      "px," +
      y +
      "px) scale(" +
      k +
      ")";
    el.style.zIndex = stack.length - i;
  });
}
function draw(now) {
  frame = 0;
  if (document.hidden) return;
  if (demo) {
    const t = (now - demo) * 0.001;
    target = {
      x: 0.088 * Math.sin(1.1 * t),
      y: 0.038 * Math.sin(2.2 * t),
      z: 0.4 + 0.095 * Math.sin(0.82 * t),
    };
  }
  if (!frozen && !gesture && !hold)
    smoothHeadPose(pose, target, velocity, (now - last) / 1000);
  last = now;
  render(overview ? origin : pose);
  if (
    !frozen &&
    !gesture &&
    !hold &&
    (demo ||
      Object.keys(pose).some((k) => Math.abs(pose[k] - target[k]) > 0.00001))
  )
    redraw();
}
function play(active) {
  if (active) {
    if (camera.active) camera.stop();
    freeze(false);
  }
  demo = active ? performance.now() : 0;
  press("#demo", active);
  $("#demo span").textContent = active ? "Stop demo" : "Play demo";
  hint();
  setTarget({ ...origin });
}
function freeze(active) {
  if (active) {
    if (demo) play(false);
    if (camera.active) camera.stop();
  }
  frozen = active;
  press("#pause", active);
  $("#pause").textContent = active ? "Resume" : "Freeze";
  hint();
  redraw();
}
function center() {
  if (demo) play(false);
  finishHead();
  if (camera.active) {
    face = null;
    camera.center();
  }
  Object.assign(pose, origin);
  Object.assign(velocity, { x: 0, y: 0, z: 0 });
  setTarget({ ...origin });
}
function landscape() {
  paint($(".art"), scene);
  $("h1").textContent = ["First Light", "Blue Hour", "Still Water"][scene];
}
$(".next").onclick = () => {
  scene = (scene + 1) % 3;
  landscape();
};
$("#demo").onclick = () => play(!demo);
$("#pause").onclick = () => freeze(!frozen);
$("#center").onclick = center;
$("#head").onclick = toggleHead;
$("#undo").onclick = undo;
$("#front").onclick = () => act("front");
$("#back").onclick = () => act("back");
$("#layer").onchange = (e) => act("layer", e.target.value);
$("#open").onclick = () => act(state.opened ? "room_close" : "room_open");
$("#overview").onclick = () => {
  finishHead();
  state.opened = false;
  overview = !overview;
  sync();
};
for (const input of [$("#depth"), $("#roomDepth")]) {
  let editing = false;
  input.oninput = () => {
    if (!editing) {
      finishHead();
      snapshot();
      editing = true;
    }
    if (input.id === "depth") selected(state).z = Number(input.value);
    else state.depth = input.value / 100;
    updateDepth();
    redraw();
  };
  input.onchange = input.onblur = () => (editing = false);
}
$("#navigate").onsubmit = (e) => {
  e.preventDefault();
  const address = $("#navigate input");
  let url;
  try {
    url = new URL(address.value);
  } catch {}
  if (url?.protocol !== "https:" || url.username || url.password)
    return notify("Enter a public HTTPS address");
  $("iframe").src = url.href;
  $("#external").href = url.href;
  $("#external").hidden = false;
};
function start() {
  if (demo) play(false);
  freeze(false);
  camera.start();
}
$("#camera").onclick = () => {
  if (camera.active) return camera.stop();
  if (["localhost", "127.0.0.1"].includes(location.hostname)) start();
  else $("#cameraInfo").showModal();
};
$("#allow").onclick = () => {
  $("#cameraInfo").close();
  start();
};
view.addEventListener("pointermove", (e) => {
  if (
    frozen ||
    gesture ||
    hold ||
    demo ||
    camera.active ||
    overview ||
    $("dialog[open]") ||
    e.target.closest(".window") ||
    (e.pointerType === "touch" && !e.buttons)
  )
    return;
  setTarget({
    x: (e.clientX / innerWidth - 0.5) * 0.16,
    y: (0.5 - e.clientY / innerHeight) * 0.1,
    z: 0.4,
  });
});
addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (hold) finishHead(true);
    if (camera.active) camera.stop();
    if (demo) play(false);
    if (overview) {
      overview = false;
      sync();
    }
    return;
  }
  if ($("dialog[open]") || e.target.matches("input,textarea,select") || gesture)
    return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    undo();
    return;
  }
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key.toLowerCase() === "h") return toggleHead();
  if (hold || state.opened || overview || !visible(selected(state))) return;
  const w = selected(state);
  const step = {
    ArrowRight: ["move_x", w.x + 30],
    ArrowLeft: ["move_x", w.x - 30],
    ArrowUp: ["move_y", w.y - 25],
    ArrowDown: ["move_y", w.y + 25],
    PageUp: ["depth", w.z + 40],
    PageDown: ["depth", w.z - 40],
  }[e.key];
  if (step) {
    e.preventDefault();
    act(...step);
  }
});
addEventListener("resize", () => {
  if (
    !revision &&
    !gesture &&
    !hold &&
    !overview &&
    !state.opened &&
    !state.windows.some((w) => w.id.startsWith("note-"))
  ) {
    try {
      if (!localStorage.getItem(storageKey)) {
        state = fresh();
        sync();
      }
    } catch {}
  }
  redraw();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && demo) play(false);
  redraw();
});
reduced.addEventListener("change", () => freeze(reduced.matches));
sync();
landscape();
freeze(frozen);

// Agent settings are memory-only. Changing a provider clears staged credentials.
let config = null,
  pending = null,
  speech = null;
const assistant = $("#assistant"),
  preferences = $("#preferences");
function disconnect() {
  pending?.abort();
  pending = null;
  config = null;
  $("#key").value = "";
  $("#provider").value = "builtin";
  $("#config").hidden = true;
  $("#configStatus").textContent = "Built-in commands active";
}
function showSettings() {
  preferences.showModal();
  $("#configStatus").textContent = "";
  $("#provider").value = config?.kind || "builtin";
  $("#config").hidden = !config;
  $("#endpoint").value = config?.address || "";
  $("#model").value = config?.model || "";
  $("#modelField").hidden = config?.kind === "custom";
}
$("#provider").onchange = (e) => {
  const kind = e.target.value;
  $("#key").value = "";
  $("#model").value = "";
  $("#config").hidden = kind === "builtin";
  $("#endpoint").value = protocols[kind] || "";
  $("#modelField").hidden = kind === "custom";
};
$("#endpoint").oninput = () => ($("#key").value = "");
$("#connect").onclick = () => {
  try {
    const kind = $("#provider").value;
    if (kind === "builtin") disconnect();
    else {
      const address = $("#endpoint").value.trim();
      const key =
        $("#key").value ||
        (config?.address === address && config.kind === kind ? config.key : "");
      config = connection(kind, address, $("#model").value, key);
    }
    preferences.close();
    notify("Settings applied");
  } catch (e) {
    $("#configStatus").textContent = e.message;
  }
};
preferences.onclose = () => ($("#key").value = "");
$("#disconnect").onclick = disconnect;
$("#settings").onclick = showSettings;
$("#configure").onclick = () => {
  assistant.close();
  showSettings();
};
$("#skin").onclick = () => {
  press("#skin", document.body.classList.toggle("glass"));
  redraw();
};
$("#save").onclick = () => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    $("#saved").textContent = "Layout saved on this device.";
  } catch {
    $("#saved").textContent = "Browser storage is unavailable.";
  }
};
$("#reset").onclick = () => {
  finishHead();
  snapshot();
  state = fresh();
  overview = false;
  try {
    localStorage.removeItem(storageKey);
  } catch {}
  sync();
  preferences.close();
};
$("#help").onclick = () => {
  if (demo) play(false);
  $("#guide").showModal();
};
document
  .querySelectorAll("[data-dismiss]")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
$("#agent").onclick = () => {
  finishHead();
  $("#providerName").textContent = config
    ? "Connected destination · " + new URL(config.address).host
    : "Built-in · Turkish and English · No network";
  $("#instantLabel").hidden = !!config;
  assistant.showModal();
  $("#command").focus();
};
assistant.onclose = () => {
  speech?.abort();
  pending?.abort();
  pending = null;
  $("#ask button").disabled = false;
};
$("#ask").onsubmit = async (e) => {
  e.preventDefault();
  if (pending) return;
  speech?.abort();
  const command = $("#command").value.trim();
  if (!command) return;
  const controller = (pending = new AbortController()),
    version = revision;
  $("#ask button").disabled = true;
  $("#answer").textContent = "Working…";
  try {
    const answer = config
      ? await ask(config, command, state, controller.signal)
      : { actions: parseCommand(command) };
    if (controller.signal.aborted || version !== revision) return;
    if (answer.actions.length) run(answer.actions);
    $("#command").value = "";
    $("#answer").textContent = answer.reply || "Done";
    if (answer.actions.length && !answer.reply) assistant.close();
  } catch (error) {
    if (!controller.signal.aborted)
      $("#answer").textContent =
        error instanceof SyntaxError ? "Invalid agent response" : error.message;
  } finally {
    if (pending === controller) {
      pending = null;
      $("#ask button").disabled = false;
    }
  }
};
$("#speak").onclick = () => {
  if (speech) return speech.abort();
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    $("#answer").textContent = "Dictation unavailable. Type a command instead.";
    return;
  }
  const recognition = (speech = new Speech());
  recognition.lang = $("#language").value;
  recognition.onresult = (e) => {
    if (!assistant.open) return;
    $("#command").value = e.results[0][0].transcript;
    if (!config && $("#instant").checked) $("#ask").requestSubmit();
  };
  recognition.onerror = (e) => {
    if (e.error !== "aborted")
      $("#answer").textContent =
        "Dictation unavailable. Type a command instead.";
  };
  recognition.onend = () => {
    speech = null;
    $("#speak").textContent = "Dictate";
  };
  try {
    recognition.start();
    $("#speak").textContent = "Stop";
  } catch {
    recognition.onend();
  }
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) speech?.abort();
});
addEventListener("pagehide", () => {
  speech?.abort();
  disconnect();
});
