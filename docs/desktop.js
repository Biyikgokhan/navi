import { eyes, project, clamp } from "./spatial-math.js";
import { smoothHeadPose } from "./head-motion.js";
import { createTracking } from "./tracking.js";
import { paint } from "./landscape.js";
const $ = (selector) => document.querySelector(selector);
const main = $("main"),
  view = $(".view"),
  twin = view.cloneNode(true);
twin.inert = true;
twin.setAttribute("aria-hidden", "true");
const views = [view, twin],
  buttons = [...document.querySelectorAll(".switch button")];
const origin = { x: 0, y: 0, z: 0.4 },
  pose = { ...origin },
  velocity = { x: 0, y: 0, z: 0 };
let target = { ...origin },
  focus = 0,
  depth = 0.78,
  scene = 0,
  stereo = false,
  demo = false;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let frozen = reduced.matches,
  last = 0,
  frame = 0,
  dirty = true;
const press = (selector, active) =>
  $(selector).setAttribute("aria-pressed", String(active));
function hint() {
  $("#hint").textContent = frozen
    ? "Motion frozen"
    : demo
      ? "Simulated viewpoint · Camera off"
      : camera.active
        ? "Center to recalibrate · Esc to stop"
        : stereo
          ? "Parallel views · Left eye / Right eye"
          : "Move your pointer or use the arrow keys";
}
function setTarget(next) {
  target = next;
  if (!frame && !frozen) frame = requestAnimationFrame(draw);
}
function redraw() {
  dirty = true;
  if (!frame) frame = requestAnimationFrame(draw);
}
const camera = createTracking($("video"), setTarget, (message, active) => {
  const label = $("#status");
  if (label.textContent !== message) label.textContent = message;
  if ($("#camera").classList.contains("on") !== active) {
    $("#camera").classList.toggle("on", active);
    $("#camera span").textContent = active ? "Stop camera" : "Start camera";
    hint();
  }
  if (!active) setTarget({ ...origin });
});
function select(index) {
  focus = index;
  buttons.forEach((button, i) =>
    button.setAttribute("aria-pressed", String(i === focus)),
  );
  for (const pane of views) {
    pane.querySelectorAll(".window").forEach((win, i) => {
      win.classList.toggle("front", i === focus);
      win.querySelector(".bar small").textContent = [
        "Focus",
        "Work",
        "Archive",
      ][(i - focus + 3) % 3];
      win
        .querySelectorAll("button,textarea,input")
        .forEach((el) => (el.inert = i !== focus));
    });
  }
  redraw();
}
buttons.forEach((button, i) => (button.onclick = () => select(i)));
views.forEach((pane) =>
  pane.querySelectorAll(".window").forEach(
    (win, i) =>
      (win.onclick = () => {
        if (i !== focus) select(i);
      }),
  ),
);
function landscape() {
  const names = ["First Light", "Blue Hour", "Still Water"];
  paint($(".art"), scene);
  twin.querySelector(".art").getContext("2d").drawImage($(".art"), 0, 0);
  for (const pane of views) {
    pane.querySelector("h1").textContent = names[scene];
    pane
      .querySelector(".art")
      .setAttribute(
        "aria-label",
        "Mountain lake illustration — " + names[scene],
      );
  }
}
$(".next").onclick = () => {
  scene = (scene + 1) % 3;
  landscape();
};
$("textarea").oninput = (e) =>
  (twin.querySelector("textarea").value = e.target.value);
$("textarea").onscroll = (e) =>
  (twin.querySelector("textarea").scrollTop = e.target.scrollTop);
$("input").oninput = (e) => {
  depth = Number(e.target.value) / 100;
  twin.querySelector("input").value = e.target.value;
  redraw();
};
function render(pane, eye) {
  const canvas = pane.querySelector(".room"),
    w = pane.clientWidth,
    h = pane.clientHeight;
  if (!w || !h) return;
  const ratio = Math.min(1.5, devicePixelRatio);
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
  const scale = w / 0.32,
    halfHeight = h / scale / 2;
  function point(x, y, z) {
    const p = project({ x: x * 0.16, y: y * halfHeight, z: z * depth }, eye);
    return [w / 2 + p.x * scale, h / 2 - p.y * scale];
  }
  // The wall, floor and floating windows share a physical screen plane.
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
  c.strokeStyle = "rgba(50,94,137," + 0.19 * depth + ")";
  c.lineWidth = 1;
  c.stroke();
  const compact = w < 801,
    vertical = h > w * 1.2;
  pane.querySelectorAll(".window").forEach((win, i) => {
    const slot = (i - focus + 3) % 3,
      z = [0.014, -0.068, -0.17][slot] * depth;
    const lateral = vertical ? 0.09 : compact ? 0.4 : 0.365;
    const factor = eye.z / (eye.z - z);
    const x = [0, lateral, -lateral][slot],
      y = (vertical ? [0, 0.185, -0.205] : [0, 0.052, -0.054])[slot];
    const p = project(
      {
        x: (x * 0.32 * (0.4 - z)) / 0.4,
        y: (((-y * h) / scale) * (0.4 - z)) / 0.4,
        z,
      },
      eye,
    );
    const size = factor * (slot && compact ? 0.78 : 1);
    win.style.transform =
      "translate(-50%,-50%) translate(" +
      p.x * scale +
      "px," +
      -p.y * scale +
      "px) scale(" +
      size +
      ")";
    win.style.zIndex = 3 - slot;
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
  if (!frozen) {
    smoothHeadPose(pose, target, velocity, (now - last) / 1000);
    last = now;
  }
  if (dirty || !frozen)
    eyes(pose, stereo).forEach((eye, i) => render(views[i], eye));
  dirty = false;
  if (
    !frozen &&
    (demo ||
      Object.keys(pose).some((k) => Math.abs(pose[k] - target[k]) > 0.00001))
  )
    frame = requestAnimationFrame(draw);
}
function play(active) {
  if (active) {
    if (camera.active) camera.stop();
    freeze(false);
  }
  demo = active ? performance.now() : false;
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
$("#demo").onclick = () => play(!demo);
$("#center").onclick = () => {
  if (demo) play(false);
  if (camera.active) camera.center();
  Object.assign(pose, origin);
  Object.assign(velocity, { x: 0, y: 0, z: 0 });
  setTarget({ ...origin });
  redraw();
};
$("#pause").onclick = () => freeze(!frozen);
$("#stereo").onclick = () => {
  stereo = !stereo;
  if (stereo) main.append(twin);
  else twin.remove();
  document.body.classList.toggle("stereo", stereo);
  press("#stereo", stereo);
  hint();
  redraw();
};
$("#skin").onclick = () =>
  press("#skin", document.body.classList.toggle("glass"));
$("#camera").onclick = () => {
  if (camera.active) return camera.stop();
  if (demo) play(false);
  freeze(false);
  camera.start();
};
$("#help").onclick = () => {
  if (demo) play(false);
  $("dialog").showModal();
};
function manual() {
  return !camera.active && !demo && !frozen && !$("dialog").open;
}
main.addEventListener("pointermove", (e) => {
  if (
    !manual() ||
    e.target.closest("textarea,button,input,label") ||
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
    if (camera.active) camera.stop();
    if (demo) play(false);
    return;
  }
  if (!manual() || e.target.matches("input,textarea")) return;
  const step = {
    ArrowRight: [1, 0],
    ArrowLeft: [-1, 0],
    ArrowUp: [0, 1],
    ArrowDown: [0, -1],
  }[e.key];
  if (step) {
    e.preventDefault();
    setTarget({
      x: clamp(target.x + step[0] * 0.015, -0.1, 0.1),
      y: clamp(target.y + step[1] * 0.015, -0.07, 0.07),
      z: 0.4,
    });
  }
});
addEventListener("resize", redraw);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && demo) play(false);
  redraw();
});
reduced.addEventListener("change", () => freeze(reduced.matches));
select(0);
landscape();
freeze(frozen);
if (!["localhost", "127.0.0.1"].includes(location.hostname)) {
  const link = document.createElement("a");
  link.href = "https://github.com/Biyikgokhan/navi";
  link.textContent = "View on GitHub ↗";
  link.className = "source";
  $("#camera").hidden = true;
  $("#camera").after(link);
  $("#status").textContent = "Camera-free demo";
  $("dialog p:last-of-type").textContent =
    "This demo uses no camera. To try head tracking, follow the local setup instructions on GitHub.";
}
