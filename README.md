# Magic Effects by Magic Hour

Create an animated title once. Anyone can change the words and logo, then export the next version.

Magic Effects is a free, MIT-licensed local app for editable titles, lower thirds and logo reveals. A Go launcher embeds the interface, lottie-web renderer, fonts and templates. It opens in your installed browser at a private loopback address. Using it requires no account, internet connection or paid service.

![Magic Effects editor with editable text and logo controls](docs/assets/editor.png)

## Build and run

With Go 1.22 or newer installed, clone this repository and run:

```sh
GOPROXY=off GOSUMDB=off CGO_ENABLED=0 go build -trimpath -o magic-effects .
./magic-effects
```

On Windows, use `go build -trimpath -o magic-effects.exe .`, then run `magic-effects.exe`. There are no external Go modules, npm dependencies or runtime downloads. Keep the launcher running while using the app; press Ctrl+C to close its server. `-no-open` prints the URL without opening a browser; `-port 8090` selects a port. The server listens only on `127.0.0.1`.

## Portable launchers

Download a package from the [v0.1.0 release](https://github.com/magichourhq/magic-effects/releases/tag/v0.1.0), extract it, then run the executable in its `dist/` directory. An installed modern desktop browser is required. Executables are unsigned.

| Computer | Package | Runtime verification |
| --- | --- | --- |
| Linux ARM64 | [Linux ARM64 ZIP](https://github.com/magichourhq/magic-effects/releases/download/v0.1.0/magic-effects-0.1.0-linux-arm64.zip) | Installed and exercised |
| Linux Intel/AMD 64-bit | [Linux x64 ZIP](https://github.com/magichourhq/magic-effects/releases/download/v0.1.0/magic-effects-0.1.0-linux-amd64.zip) | Cross-compiled only |
| Mac with Apple silicon | [macOS ARM64 ZIP](https://github.com/magichourhq/magic-effects/releases/download/v0.1.0/magic-effects-0.1.0-darwin-arm64.zip) | Cross-compiled only |
| Mac with Intel processor | [macOS x64 ZIP](https://github.com/magichourhq/magic-effects/releases/download/v0.1.0/magic-effects-0.1.0-darwin-amd64.zip) | Cross-compiled only |
| Windows Intel/AMD 64-bit | [Windows x64 ZIP](https://github.com/magichourhq/magic-effects/releases/download/v0.1.0/magic-effects-0.1.0-windows-amd64.zip) | Cross-compiled only |

Compare package hashes with the release's `SHA256SUMS`. A source checkout does not include prebuilt `dist/` binaries. `sh scripts/build.sh` builds all five launchers. See [offline installation](docs/OFFLINE-INSTALL.md) for details.

## Make a version

1. Choose **Kinetic title**, **Lower third** or **Logo reveal**.
2. In **Content**, change the text slots and choose a PNG, JPEG or WebP logo. Its aspect ratio is preserved.
3. Press Space to preview. Choose landscape, square or portrait from the canvas size menu.
4. Choose **Export**. PNG produces a ZIP of numbered frames. MP4 uses a solid background; PNG and ProRes 4444 MOV support transparency.
5. **Save** keeps an editable `.mfx` file. **Open** restores its text, embedded logo, layers and motion.

PNG export is built in. MP4 and MOV use an existing local FFmpeg installation with `libx264` and `prores_ks`, respectively. FFmpeg is optional and is not bundled or downloaded.

To author a template, start from scratch and add text, shapes and images in **Layers**. Add transform keyframes and easing in **Animate**, or enable Auto-key. Name text/image slots to expose them in Content, then save the template. Undo/redo, layer ordering, visibility, locking, duplication and draggable keyframes are included. Duration changes stretch the animation; Undo restores its timing. Unlock a layer before editing its content.

## Output and limits

The samples use 1920 × 1080, 30 fps, five seconds and no audio. Import extracted PNG frames as a 30 fps image sequence, or use MP4/MOV. PNG ZIPs include a dimensions/rate/count manifest. See the [export specification](docs/EXPORT-SPEC.md) and [template format](docs/TEMPLATE-FORMAT.md).

This bounded motion-title app has no footage-compositing timeline and does not read or write After Effects `.aep` projects. Editable imports use `.mfx`, not generic Lottie JSON or dotLottie archives.

MFX Sans regular/bold are supported. Other font names produce a visible fallback. Text wraps and shrinks to its box; export stops if it cannot fit at the minimum size. Missing glyphs are not detected. Some scripts and emoji are absent, and complex-script layout is unverified. Inspect your output before use.

## Verification and demo

The initial build/test window exceeded twelve full hours. Current application source passed 1,218 unique exports with 182,700 decoded frames. Long titles, missing-font fallback, resizing, save/reopen, undo and duration changes were exercised. Shotcut checks included alpha compositing. Only Linux ARM64 has installation/runtime proof; other targets were cross-compiled.

One operating-system out-of-memory interruption was preserved and the interrupted case passed on retry. The history is not described as uninterrupted or error-free. See the [verification summary](docs/VERIFICATION.md) and [automated authoring/reuse timings](docs/BENCHMARK.md).

[Watch the output comparison: original reference on the left, actual app export on the right](docs/assets/reference-vs-export.mp4). This compares output; it is not an editing-interaction recording.

## Source and licenses

`public/engine.js` contains the authoring model and renderer integration. `public/app.js`, `public/index.html` and `public/style.css` provide the interface. `main.go` is the local launcher/export service. Editable samples and their generator are in `public/templates/`. Development harnesses in `tests/` can use an existing Playwright installation; users do not need that tooling.

App code and lottie-web are MIT. DejaVu fonts retain their permissive notices. Original reference animations and sample artwork are CC0, with separate font rights. See [license coverage and hashes](LICENSE-MANIFEST.json), [third-party notices](LICENSES/) and the [reference manifest](references/manifest.json).

The [base decision](docs/BASE-DECISION.md) records Friction and Glaxnimate inspection. The [After Effects comparison](docs/AFTER-EFFECTS-WORKFLOWS.md) uses official documentation; no hands-on AE timing or speedup is claimed.
