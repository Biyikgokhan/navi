# Navi

A spatial desktop for a regular screen. Move sideways and watch the notes slip behind the gallery. Try the same motion with a pointer, the arrow keys or an optional webcam.

**[Open the camera-free demo](https://biyikgokhan.github.io/navi/)** · [Watch 10 seconds](media/navi.mp4) · [How we built it with Codex](BUILDING.md)

[![Navi showing an illustrated mountain lake, a notes window and a depth control in a perspective grid](media/first-light.png)](https://biyikgokhan.github.io/navi/)

## Try it

1. Pick **Play demo** for a simulated viewpoint. Stop it to take control.
2. Move your pointer, drag across the room on touch, or use the arrow keys. Choose **Notes** and type something. Notes disappear when you reload.
3. Choose **Layers**, set depth to Flat, then Deep. Switch back to **Gallery** and compare how the windows move. Use the arrow inside Gallery to switch landscapes.
4. **Stereo** draws a left and a right view side by side. **Glass** changes the skin. **Freeze** stops motion and capture. Reduced-motion preferences start the room frozen.

The public demo runs as static files and never requests a camera. The desktop is a browser experiment with three small windows. This edition leaves out the original private services, agent tools and remote browser.

## Run locally

Use Node.js 22 or later. The basic desktop needs no package download.

```sh
git clone https://github.com/Biyikgokhan/navi.git
cd navi
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). The server listens on loopback only. Use Ctrl+C to stop it.

### Optional head tracking

From the same directory, install the vision runtime and download the pinned model, then start the server. If the server is already running, just run the first two commands in a second terminal.

```sh
npm ci --omit=dev --ignore-scripts
npm run setup:camera
npm start
```

The installer contacts npm and Google. It checks the model digest before writing it to `.local/`. The model and WebAssembly binaries stay out of Git. See [third-party components](THIRD_PARTY.md).

Use a recent Chromium browser. Choose **Start camera**, allow video, then look straight ahead. The first usable face sets the origin. **Center** recalibrates without requesting permission. If permission is denied, the room stays usable. On slow hardware the first model load can take a few seconds.

- Video frames go to a local worker. The application requests no audio and saves no frames, landmarks or notes.
- **Stop camera**, Escape, Freeze, playing the demo, leaving the tab or navigating away ends the session. Returning requires a new explicit start.
- A browser permission prompt can outlive cancellation. If a late grant arrives, Navi immediately stops that stream.

## What creates the depth?

The default view uses **head-coupled perspective** when tracking is on. One estimated viewpoint controls a screen-fixed projection. Pointer and demo inputs feed the same renderer. Windows are flat planes at different depths. The landscape itself is a single procedural illustration.

**Stereo** uses two parallel viewpoints separated by a nominal 63 mm. The left image is for the left eye. Use a compatible parallel side-by-side viewer to separate them. The toolbar stays outside the stereo pair and the right copy is display-only. This is an experimental preview. It assumes a 32 cm virtual screen width per view and a 40 cm initial distance. It has no optical calibration, lens correction or headset integration.

## Check the implementation

```sh
npm test
npm ci --ignore-scripts
npx playwright install chromium
npm run setup:camera
npm run test:browser
```

The Node tests cover projection, binocular disparity, calibration and smoothing. The Playwright suite uses fake video devices, injected lifecycle events and a real local model when installed. Without the model it checks the setup message and skips inference. Set `CHROME_CHANNEL=chrome` to use an installed Chrome browser.

The release was checked with headless Chrome and synthetic input. Physical webcam tracking, face accuracy, stereo viewing comfort and real mobile devices remain unverified.

## License

[MIT](LICENSE) for Navi by Gökhan Bıyık. Optional dependencies and the separately downloaded model retain their own terms.
