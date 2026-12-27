# Navi

A spatial desktop for a regular screen. Arrange windows in depth, look around them with a webcam, or open the room onto a snowy mountain.

**[Try Navi](https://biyikgokhan.github.io/navi/)** · [Watch 10 seconds](media/navi.mp4) · [Building with Codex](BUILDING.md)

[![Navi's gallery, notes and depth controls](media/first-light.png)](https://biyikgokhan.github.io/navi/)

## Start with the room

Drag any title bar. Scroll over it to change that window's depth. Select another window and the others stay put. Try **Open view** to clear the walls and see the original alpine panorama. **Restore room** brings the layout back.

| Control | What it does |
| --- | --- |
| Back, Front, Z slider | Change only the selected window's depth. Higher Z is closer. |
| Focus, Work, Archive | Jump to Z +100, −220 or −520. |
| Corner grip, arrow keys, Page Up / Down | Resize, move, or adjust depth. |
| Overview | Find overlapping windows without replacing your layout. |
| Dock, + | Select or reopen a window, or add a note. Up to 12 windows. |
| Undo, Ctrl/⌘ Z | Undo a layout change or a batch of agent actions. |
| Settings | Choose Glass, save layout on this device, reset, or connect an agent. |
| Play demo, Freeze | Simulate a moving viewpoint, or stop motion and camera capture. |

Notes and addresses are temporary. Saving stores geometry and window state in this browser. Browser opens HTTPS sites in a sandboxed frame. Sites that block embedding can be opened in a new tab. No remote browser account is required.

## Look around or pick up a window

The camera is off on arrival. Move over the background, swipe, or try **Play demo** without permissions. Reduced-motion preferences start Navi frozen.

1. Choose **Start camera** and look at the screen. The first usable face sets the origin. **Center** recalibrates.
2. Move slightly left and right. A single head-coupled view projects the room and windows from your estimated position. There is no split screen or headset requirement.
3. Select a window, then press **H** or choose **Head move**. Move sideways or vertically to place it. Lean in to bring it forward. Press **H** or **Drop** to release.
4. Escape cancels a held move and stops capture. Stop camera, Freeze, Play demo and leaving the tab also release the camera.

The hosted demo downloads a pinned MediaPipe runtime from jsDelivr and a model from Google only when you opt into tracking. Both hosts receive ordinary download requests. Navi checks file digests before use. Video and landmark processing stay in a browser worker. The model estimates distance from eye separation using a nominal 63 mm span and a 40 cm starting distance. These defaults are approximate.

## Talk to Navi

Open **Agent**. Built-in commands work without a key or an AI service. Try `masaüstüne açıl`, `odayı geri getir`, `notları öne getir`, `not al: dağ manzarası`, `gallery left` or `depth -300`.

**Dictate** uses the browser's speech service. It may transmit audio to its provider. Choose Turkish or English in Settings. Review the transcript and press Send, or opt into immediate execution for built-in commands. External agent requests always require Send.

### Bring your own agent

In **Settings → Agent connection**, choose a protocol, enter the full endpoint and model if applicable, then **Apply settings**. A local model must already be running.

| Adapter | Example endpoint |
| --- | --- |
| Local OpenAI-compatible server | `http://127.0.0.1:1234/v1/chat/completions` |
| Ollama | `http://127.0.0.1:11434/api/chat` |
| OpenAI-compatible API | A trusted HTTPS chat completions endpoint |
| Custom JSON | Your own HTTPS or loopback POST handler |

Use a trusted endpoint that permits browser requests from the exact Navi origin. If a browser blocks a hosted page from reaching your local agent, run Navi locally. No API key is bundled. Prefer a local gateway for long-lived keys. An optional bearer key lives in tab memory, goes directly to your endpoint, and is cleared on disconnect or reload.

The custom adapter sends `{command, desktop}` with window IDs, geometry, visibility, room state and selection. It excludes note contents, website addresses, frames and face coordinates. Anything you type into the command field is part of the request. Chat adapters also include a short instruction describing the action format.

Example response to bring Notes forward and move it left

```json
{
  "actions": [
    {"action":"front","target":"notes"},
    {"action":"move_x","target":"notes","value":-440}
  ],
  "reply":"Notes moved left."
}
```

See [the action model](docs/model.js) and [adapters](docs/agent.js). Up to 20 bounded actions run together. They can change layout and write or append plain text to notes. They cannot execute scripts, navigate to URLs, activate devices or change credentials. Use Undo to reverse a batch.

## Run locally

Use Node.js 22 or later. The basic desktop has no installation step.

```sh
git clone https://github.com/Biyikgokhan/navi.git
cd navi
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). The server listens on loopback only. For optional local tracking, run these commands in a second terminal from the project root.

```sh
npm ci --omit=dev --ignore-scripts
npm run setup:camera
```

The installer retrieves the runtime from npm and the pinned model from Google. The local server serves them from disk. [Third-party components](THIRD_PARTY.md)

## Test

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm run setup:camera
npm test
npm run test:browser
```

Set `CHROME_CHANNEL=chrome` to use installed Chrome. The browser suite uses synthetic video, mock speech recognition, simulated moving landmarks and a loopback agent. Without the downloaded model it skips real model inference. Webcam comfort, live speech recognition, physical touchscreens and third-party AI services need separate verification.

## License

[MIT](LICENSE) · Gökhan Bıyık. This public edition omits private agent infrastructure, accounts, deployment credentials and remote desktop services.
