import { clamp } from "./spatial-math.js";

// Navi 1.0 coordinates and depth presets. Selection is independent of Z.
export const zones = { focus: 100, work: -220, archive: -520 };
export const zoneFor = (z) =>
  z >= -60 ? "focus" : z >= -370 ? "work" : "archive";
export function initial(portrait = false) {
  const window = (id, x, y, z, w, h, minimized = false) => ({
    id,
    x,
    y,
    z,
    w,
    h,
    minimized,
    closed: false,
  });
  return {
    active: "gallery",
    opened: false,
    depth: 1,
    windows: [
      window("gallery", 0, portrait ? -15 : -12, 60, 566, 364),
      window(
        "notes",
        portrait ? 140 : 700,
        portrait ? 234 : 38,
        -110,
        335,
        344,
      ),
      window(
        "layers",
        portrait ? -140 : -796,
        portrait ? -248 : -55,
        -300,
        348,
        350,
      ),
      window("browser", 0, 0, 100, 690, 436, true),
    ],
  };
}
export const visible = (w) => !w.closed && !w.minimized;
export const sorted = (state) =>
  state.windows
    .filter(visible)
    .sort((a, b) => b.z - a.z || (b.rank || 0) - (a.rank || 0));
export const selected = (state) =>
  state.windows.find((w) => w.id === state.active);
const ranges = {
  x: [-900, 900],
  y: [-420, 420],
  z: [-700, 220],
  w: [260, 1000],
  h: [190, 700],
};
function bounded(v, a, b) {
  if (!Number.isFinite(v)) throw Error("Expected a number");
  return Math.round(clamp(v, a, b));
}
export function constrain(w) {
  for (const [key, [a, b]] of Object.entries(ranges))
    w[key] = bounded(w[key], a, b);
  return w;
}
export function restore(value) {
  const raw = JSON.parse(value);
  if (
    !Array.isArray(raw?.windows) ||
    raw.windows.length > 12 ||
    raw.windows.length < 4
  )
    throw Error("Invalid layout");
  const state = initial();
  const ids = new Set();
  state.windows = raw.windows.map((w, i) => {
    if (
      (i < 4
        ? w.id !== state.windows[i].id
        : !/^note-[1-9][0-9]?$/.test(w.id)) ||
      ids.has(w.id)
    )
      throw Error("Invalid window");
    ids.add(w.id);
    const { id, x, y, z, w: width, h, rank = 0, closed, minimized } = w;
    return constrain({
      id,
      x,
      y,
      z,
      w: width,
      h,
      rank: bounded(rank, -1e9, 1e9),
      closed: !!closed,
      minimized: !!minimized,
    });
  });
  state.active = ids.has(raw.active) ? raw.active : "gallery";
  state.depth = Number.isFinite(raw.depth) ? clamp(raw.depth, 0.5, 1.8) : 1;
  return state;
}
// Apply a complete command batch atomically, with no code or URL execution.
export function applyOperations(state, ops, edits = []) {
  if (!Array.isArray(ops) || !ops.length || ops.length > 20)
    throw Error("Expected 1–20 desktop actions");
  const next = structuredClone(state);
  for (const { action, target, value } of ops) {
    if (action === "room_open" || action === "room_close") {
      next.opened = action === "room_open";
      continue;
    }
    if (action === "room_depth") {
      if (!Number.isFinite(value)) throw Error("Invalid depth");
      next.depth = clamp(value, 0.5, 1.8);
      continue;
    }
    if (action === "new_note") {
      let w = next.windows.find((w) => w.closed && w.id.startsWith("note-"));
      if (!w) {
        if (next.windows.length >= 12) throw Error("Up to 12 windows");
        w = {
          ...initial().windows[1],
          id: "note-" + (next.windows.length - 3),
          x: 0,
          y: 0,
          z: 100,
        };
        next.windows.push(w);
      }
      next.active = w.id;
      w.minimized = w.closed = false;
      continue;
    }
    const w = next.windows.find((w) => w.id === (target ?? next.active));
    if (!w) throw Error("Unknown window");
    next.active = w.id;
    const stack = sorted(next);
    switch (action) {
      case "open":
      case "focus":
        w.minimized = w.closed = false;
        break;
      case "minimize":
        w.minimized = true;
        break;
      case "close":
        w.closed = true;
        break;
      case "front":
        w.z = Math.max(w.z, ...stack.map((v) => v.z)) + 60;
        w.rank = Math.max(0, ...stack.map((v) => v.rank || 0)) + 1;
        break;
      case "back":
        w.z -= 180;
        w.rank = Math.min(0, ...stack.map((v) => v.rank || 0)) - 1;
        break;
      case "depth":
        w.z = value;
        break;
      case "move_x":
        w.x = value;
        break;
      case "move_y":
        w.y = value;
        break;

      case "append":
      case "write":
        if (
          !(w.id === "notes" || w.id.startsWith("note-")) ||
          typeof value !== "string" ||
          value.length > 15000
        )
          throw Error("Choose a note and provide plain text");
        edits.push({ id: w.id, action, value });
        w.closed = w.minimized = false;
        break;
      case "resize":
        if (!Number.isFinite(value)) throw Error("Invalid size");
        w.w *= clamp(value, 0.5, 2);
        w.h *= clamp(value, 0.5, 2);
        break;
      case "layer":
        if (!Object.hasOwn(zones, value)) throw Error("Unknown layer");
        w.z = zones[value];
        break;
      default:
        throw Error("Unsupported desktop operation");
    }
    constrain(w);
    if (!visible(w)) next.active = sorted(next)[0]?.id ?? w.id;
  }
  return next;
}
export function headMove(start, base, now) {
  return constrain({
    ...start,
    x: start.x + (now.x - base.x) * 5600,
    y: start.y - (now.y - base.y) * 3600,
    z: start.z + (base.z - now.z) * 2800,
  });
}
