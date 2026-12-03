# Automated authoring and reuse benchmark

Measured on Linux ARM64 with Chromium 155 and local FFmpeg 6.1.1. This fixed automated workflow creates each original through visible controls, then changes both text slots and its raster logo five times. These are automated execution times, not human creative-task times or an After Effects timing comparison.

Each original has four layers (panel, logo, main text and supporting text), with four transform keyframes per layer. They are separate from the pinned sample designs. Variant five uses longer copy; logos include wide, tall and square images.

| Graphic | Original editing | Five variant edits, total | Median one-variant edit | Original total, including export | Five variants total, including exports |
| --- | ---: | ---: | ---: | ---: | ---: |
| Procedural title | 15.74s | 3.39s | 0.73s | 42.14s | 129.26s |
| Procedural lower third | 14.56s | 3.63s | 0.73s | 38.12s | 138.55s |
| Procedural logo reveal | 20.15s | 5.15s | 0.97s | 46.86s | 162.35s |

Editing excludes separately recorded preview, save, screenshots and export. Totals include those steps and rendering. Five variants require five exports. Runtime/fonts were warm; automation and render-settling overhead are included. No inference about a person's speed follows from the subsecond edit measurements.

The run lasted 559.87 seconds and produced 18 real MP4 downloads and 18 editable `.mfx` downloads: three originals plus fifteen variants. Every video is 1920 × 1080, 30 fps, 150 frames and five seconds.

All fifteen variants retained their original layer order, geometry, style and keyframes, checked by a fingerprint excluding replacement content and image dimensions. Saved projects and output hold frames were checked independently. All eighteen videos and the continuous recording decoded completely. Sampled visual inspection found expected words/logos without clipped copy; this does not claim a person watched every frame.

Raw action logs, per-trial measurements and the interaction recording remain in the retained local audit archive. This public table is transcribed from the completed receipt. See the [verification summary](VERIFICATION.md) for sustained exports and native editor checks.

[View the output comparison](assets/reference-vs-export.mp4): original reference on the left, actual app export on the right. This short comparison is separate from the continuous interaction recording.

Reproduce using an existing Playwright/Chromium installation and a running launcher with `tests/benchmark.cjs`. `tests/verify-demo.py` decodes generated artifacts and makes contact sheets. These tools are not app dependencies.

After Effects timings remain unmeasured. No authorized copy was available; the [workflow comparison](AFTER-EFFECTS-WORKFLOWS.md) uses official documentation. Tutorial length was not substituted for task time.
