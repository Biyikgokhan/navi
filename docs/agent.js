// An external agent receives geometry and the submitted instruction only.
// Its output is interpreted by the same bounded operation model as manual edits.
export const protocols = {
  chat: "https://api.openai.com/v1/chat/completions",
  ollama: "http://127.0.0.1:11434/api/chat",
  local: "http://127.0.0.1:1234/v1/chat/completions",
  custom: "http://127.0.0.1:8787/navi",
};
export function connection(kind, address, model, key) {
  if (!Object.hasOwn(protocols, kind)) throw Error("Choose a connector");
  const url = new URL(address);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname))
    )
  )
    throw Error(
      "Use HTTPS or a loopback address, without URL credentials or query parameters",
    );
  if (kind !== "custom" && !model.trim()) throw Error("Enter a model name");
  return { kind, address: url.href, model: model.trim(), key: key.trim() };
}
const instruction =
  'Control Navi. Reply with JSON only: {"actions":[{"action":"front","target":"notes"}],"reply":"Done"}. Up to 20 operations. Allowed actions: open, focus, front, back, minimize, close, new_note, room_open, room_close, move_x (value -900..900), move_y (-420..420, positive down), depth (-700..220, positive nearer), resize (factor 0.5..2), layer (value focus, work, archive), room_depth (0.5..1.8), write or append (target a note, value is plain text). Use target window id or omit for selected. Use an empty actions array for conversational answers.';
export async function ask(config, command, state, signal) {
  const { kind, address, model, key } = config;
  const desktop = {
    active: state.active,
    opened: state.opened,
    depth: state.depth,
    windows: state.windows.map(({ id, x, y, z, w, h, minimized, closed }) => ({
      id,
      x,
      y,
      z,
      w,
      h,
      minimized,
      closed,
    })),
  };
  const context = { command, desktop };
  const body =
    kind === "custom"
      ? context
      : {
          model,
          stream: false,
          messages: [
            { role: "system", content: instruction },
            { role: "user", content: JSON.stringify(context) },
          ],
          ...(kind === "ollama" ? { format: "json" } : {}),
        };
  let response;
  try {
    response = await fetch(address, {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: "Bearer " + key } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw Error("No connection. Check the endpoint, browser access and CORS.");
  }
  if (!response.ok) throw Error("Agent returned HTTP " + response.status);
  const result = await response.json();
  const content =
    kind === "ollama"
      ? result.message?.content
      : result.choices?.[0]?.message?.content;
  let answer;
  try {
    answer =
      kind === "custom"
        ? result
        : JSON.parse(content.replace(/^\s*```(?:json)?|\s*```\s*$/gi, ""));
  } catch {
    throw Error("Expected a JSON response with desktop actions");
  }
  if (!Array.isArray(answer?.actions)) throw Error("No action list returned");
  return {
    actions: answer.actions,
    reply: typeof answer.reply === "string" ? answer.reply.slice(0, 900) : "",
  };
}
export function parseCommand(text) {
  const note = text
    .trim()
    .match(/^(?:not al|not yaz|take a note|write note)\s*[: ]\s*(.+)$/i);
  if (note)
    return [
      { action: "new_note" },
      { action: "write", value: note[1] },
      { action: "front" },
    ];
  const t = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("ı", "i")
    .trim()
    .replace(/[.!?]+$/, "");
  const target = /notlar|notes?\b|notu|not\b/.test(t)
    ? "notes"
    : /gallery|galeri/.test(t)
      ? "gallery"
      : /browser|tarayici/.test(t)
        ? "browser"
        : /layers|katman/.test(t)
          ? "layers"
          : undefined;
  const op = (action, value) => [{ action, target, value }];
  if (
    /^(?:navi )?(?:(?:masaustune|masaustu|oda|manzaraya) )?acil$|open (the )?(view|landscape|room)|show mountains/.test(
      t,
    )
  )
    return op("room_open");
  if (
    /odayi geri getir|odaya don|oda(yı|yi)? kapat|restore room|close (the )?(view|room)|^kapan$/.test(
      t,
    )
  )
    return op("room_close");
  if (/yeni not|new note/.test(t)) return op("new_note");
  if (/one (al|getir|cek)|front|^one$/.test(t)) return op("front");
  if (/arkaya|geriye|back/.test(t)) return op("back");
  if (/minimize|kucult/.test(t)) return op("minimize");
  if (/close|kapat/.test(t)) return op("close");
  if (/open|focus|\bac$|goster|sec$/.test(t)) return op("open");
  if (/sola|left/.test(t)) return op("move_x", -440);
  if (/saga|right/.test(t)) return op("move_x", 440);
  if (/yukari|move up/.test(t)) return op("move_y", -210);
  if (/asagi|move down/.test(t)) return op("move_y", 210);
  if (/ortala|center window/.test(t))
    return [...op("move_x", 0), ...op("move_y", 0)];
  const z = t.match(/(?:derinlik|depth|z)\s*(-?\d+)/);
  if (z) return op("depth", Number(z[1]));
  throw Error(
    "Try “masaüstüne açıl”, “notları öne getir”, “gallery left” or “depth -200”.",
  );
}
