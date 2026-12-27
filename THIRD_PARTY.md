# Third-party components

Navi's MIT license covers the project code and its original procedural artwork. The repository contains no third-party JavaScript bundles, WebAssembly files, face model, fonts or stock images.

| Component | Use | Source and terms |
| --- | --- | --- |
| MediaPipe Tasks Vision | Optional local face landmarks | [Package](https://www.npmjs.com/package/@mediapipe/tasks-vision) · [Apache-2.0](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE) |
| Face Landmarker float16, version 1 | Downloaded separately by the user for local inference | [Model information](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker#models) · [Google-hosted file](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) |
| Playwright and playwright-core | Development and browser tests | [Apache-2.0](https://github.com/microsoft/playwright/blob/main/LICENSE) |
| Prettier | Development formatting | [MIT](https://github.com/prettier/prettier/blob/main/LICENSE) |
| fsevents | Optional macOS dependency of Playwright | [MIT](https://github.com/fsevents/fsevents/blob/master/LICENSE) |

The model is outside the Navi license. Review the provider's terms before using or redistributing it. The setup script accepts only SHA-256 `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`. Dependency versions and package integrity values are recorded in package-lock.json. Preserve upstream notices when distributing installed dependencies.
