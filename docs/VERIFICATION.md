# Verification summary

The initial build/test window ran on **December 2, 2026, from 00:38:31.754150 to 12:38:37.280 PST**, lasting **43,205.525850 seconds** and exceeding twelve full hours. The recorded UTC interval is `2026-12-02T08:38:31.754150Z` through `2026-12-02T20:38:37.280Z`.

This summary is derived from completed local validation, export, editor and installation receipts. Raw operating receipts, per-case logs and original verification media are retained in the local audit archive and omitted from the public repository. The [editor screenshot](assets/editor.png) and [comparison video](assets/reference-vs-export.mp4) are actual captured application output, not mockups.

## Export coverage

Current application source passed **1,218 unique exports / 182,700 decoded frames**: 1,017 completed cases in the first current-source run and 201 in its completion run. Earlier source passed a separate **502 exports / 75,300 frames**, excluded from the current-source total.

Sustained cases exercised three template classes, landscape/square/portrait layouts, five easing modes, varied copy and five logo aspect ratios. Checks included saved-document identity after reopening, undo/redo, sampled preview positions, missing-font fallback, overflow rejection, logo geometry and actual full exports. PNG frames and encoded videos were decoded independently. Isolated browser contexts were recycled; this was not one twelve-hour browser-page session or a human benchmark.

One operating-system out-of-memory interruption occurred during case 1753. Its interrupted attempt and browser-closed error remain in the retained audit history. Testing resumed on identical application and harness bytes, recycling contexts every five cases instead of 25. Case 1753 passed on retry. The operating-system record establishes the interruption but does not isolate its root cause. The entire history is not described as uninterrupted or error-free.

## Workflow checks

| Area | Completed checks |
| --- | --- |
| Authoring, layout and persistence | 15 behavior/layout/import checks, including text/logo replacement, long titles, missing-font fallback, resizing and save/reopen. |
| UI regressions | 14 focused-field save, rename and edited-document replacement confirmation/cancellation checks. |
| Duration | 17 checks, including real one-second and thirty-second exports, proportional retiming and exact undo restoration. |
| Reuse | Three originals authored through visible controls, each followed by five text/logo variants: 18 MP4 and 18 editable project downloads. |
| Native editor | Shotcut opened the three sample exports and three long-copy fifth variants. A ProRes 4444 export was composited over cyan. Source clips and the composite decoded all 150 frames; sampled native previews were inspected. |
| Offline install | Installed Linux ARM64 launcher ran from a path containing spaces, without FFmpeg and with external requests blocked. Its portrait PNG ZIP contained 150 independently decoded frames with alpha. |

PNG ZIP export is built in. Local FFmpeg adds opaque H.264 MP4 and ProRes 4444 MOV. PNG and MOV preserve alpha. Samples follow the [1920 × 1080, 30 fps, five-second specification](EXPORT-SPEC.md).

The [benchmark](BENCHMARK.md) separates original editing, five variant edits and totals including exports. These are automated execution times with warm runtime/fonts. All fifteen variants retained their motion/layout fingerprint when replacement content and image dimensions were excluded.

## Provenance

Three original CC0 reference animations and the export specification were pinned before the clock began. Sources, hashes and separate font rights are in the [reference manifest](../references/manifest.json). The [base decision](BASE-DECISION.md) records Friction and Glaxnimate inspection before choosing an independent app using lottie-web.

The [After Effects comparison](AFTER-EFFECTS-WORKFLOWS.md) uses official documentation. No authorized copy was available; no hands-on After Effects timing or measured speedup is claimed.

The original local source archive and five portable archives passed integrity checks; an extracted Linux ARM64 launcher was also run. This is historical local delivery proof. GitHub release publication and download verification are separate steps and are not asserted here. Public source hashes and license coverage are in the [license manifest](../LICENSE-MANIFEST.json).

## Practical limits

Only **Linux ARM64** has executed installation/runtime proof, using Chromium 155. Linux x64, macOS ARM64/x64 and Windows x64 were cross-compiled. Compilation does not establish working browser integration or platform security prompts on those systems.

This bounded title authoring app has no footage-compositing timeline and no `.aep` compatibility. Editable imports use `.mfx`, not generic Lottie JSON or dotLottie archives. Images are embedded PNG/JPEG/WebP raster files.

MFX Sans regular/bold are supported. Other font names use a visible fallback. Text wraps and shrinks; export stops if it cannot fit at the minimum size. Missing glyphs are not detected, some scripts and emoji are absent, and complex-script layout is unverified. Review exported graphics before use.

[Watch the comparison](assets/reference-vs-export.mp4): original reference on the left, actual app export on the right. This compares output and does not depict the interaction benchmark.
