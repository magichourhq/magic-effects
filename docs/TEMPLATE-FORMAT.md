# Magic Effects template format

Magic Effects saves editable motion graphics as UTF-8 JSON with a `.mfx` extension and `schema: "magic-effects/1"`. Text, image slots, shape geometry and transform keyframes remain editable. The file includes its images, so moving it to another offline installation does not depend on the original image paths.

The authoritative implementation is `public/engine.js`, especially `validate`, `textLayout`, `compile` and `Engine.load`. The export transport and encoders are implemented in `main.go`. This document describes that implementation. It is not an After Effects project format and makes no `.aep` compatibility promise.

Only `.mfx` documents open as editable projects. Generic Lottie JSON and dotLottie (`.lottie`) archives are not editable imports. The developer-only plain rendering JSON export does not embed fonts and requires matching MFX Sans fonts at its destination.

## Document fields and limits

| Field | Meaning and accepted behavior |
| --- | --- |
| `schema` | Must equal `magic-effects/1`. Other versions are rejected. |
| `name` | Display name, converted to a string and limited to 120 characters. |
| `description`, `author`, `license`, `referenceId` | Optional strings, each limited to 500 characters. |
| `width`, `height` | Required even integers from 64 through 1920 pixels. Their product must not exceed 4,000,000 pixels. Invalid dimensions are rejected. |
| `fps` | Must equal 30. Playback, keyframes and export are fixed at 30 fps; imported alternatives are rejected. |
| `duration` | Seconds, from 1 through 30, rounded to the nearest 1/30 second. Values outside this range or nonfinite values are rejected. |
| `background` | Opaque six-digit hexadecimal color, such as `#18191c`. |
| `layers` | An array of at most 32 supported layers, **topmost first**. |

The normalized document is limited to 24,000,000 JSON characters. Opening a file also rejects files larger than 24,000,000 bytes. Unknown document and layer fields are removed during validation. Most numeric property values are clamped to the ranges below; the canvas dimension rules above are strict.

## Common layer fields

All layer types use these fields:

| Field | Meaning |
| --- | --- |
| `id` | Unique stable identifier. Validation retains letters, digits, underscores and hyphens, up to 100 characters. Missing, empty or duplicate IDs receive a new generated ID. |
| `name` | Layer display name, up to 80 characters. |
| `type` | Exactly `text`, `shape` or `image`. Unsupported types are rejected. |
| `visible` | Defaults to true. Hidden layers are omitted from compiled preview and export. |
| `locked` | Boolean editing lock. It does not hide the layer or prevent export. |
| `slot` | Optional editable text/image slot name, trimmed and limited to 80 characters, or `null`. Names must be unique within the document. Shape layers cannot expose content slots. Use names such as `Headline`, `Subheading`, `Name`, `Role` and `Logo`. |
| `x`, `y` | Position relative to canvas width and height. `0` is the left/top edge; `1` is the right/bottom edge. Values from -2 through 3 allow motion outside the canvas. |
| `w`, `h` | Width and height relative to canvas width and height, each clamped to 0.005 through 2. |
| `scale` | Uniform percentage scale, 0 through 1000; 100 means the authored size. |
| `rotation` | Degrees, from -3600 through 3600. |
| `opacity` | Percentage opacity, 0 through 100. |
| `color` | Six-digit hexadecimal fill color. Invalid colors use the engine's warm white fallback. Images do not use this fill. |
| `keyframes` | Optional array of at most 200 transform keyframes. |

Shape and image positions locate their centers. Text `x` follows its alignment: left edge, center or right edge. Text `y` locates the center of its line block, with a font baseline adjustment applied by the compiler. Text boxes measure fitting space; they are not crop masks.

Resizing the canvas retains normalized geometry. Images use contain fitting, and text refits its box. Font sizes and shape corner radii scale with `min(width, height) / 1080`. A different aspect ratio can change line breaks, text size and spacing, so inspect the resized result before export.

## Text layers

Text adds `text`, `font`, `fontSize`, `fontWeight`, `align` and `maxLines`.

- `text` is limited to 2,000 characters. Newlines start new paragraphs. Long words can wrap between characters.
- `font` defaults to `MFX Sans`, the app's local alias for bundled DejaVu Sans. A different font name is retained as metadata, but preview and export use the bundled font and show a fallback warning. The app does not fetch or install fonts.
- Missing characters are not detected. Some scripts and emoji are absent from the bundled font; complex-script shaping, bidirectional layout and emoji sequences are unverified. Inspect the actual preview and export.
- `fontWeight` is 400 or 700. Other imported values normalize to 700.
- `fontSize` is measured in reference pixels at a 1080-pixel short canvas edge, clamped to 12 through 360 before canvas scaling.
- `align` is `left`, `center` or `right`; other values normalize to `center`.
- `maxLines` is an integer from 1 through 6.

The fitter wraps the text and reduces its rendered font size until it fits both the box and line limit. Line height is 1.15 times the fitted size. If it still cannot fit at the minimum rendered size, the app warns and pauses export until the text or box is changed. A font fallback warning alone does not pause export.

## Shape layers

Shapes add `shape` and `radius`. `shape` is `rect` or `ellipse`; other values normalize to `rect`. Rectangles can use a `radius` from 0 through 300 reference pixels, scaled with the short canvas edge. Shapes have a solid color fill. This format does not include arbitrary vector paths, gradients, strokes, masks, effects or nested compositions.

## Image layers and offline portability

Images add `asset`, `naturalWidth` and `naturalHeight`. `asset` is an embedded data URL with one of these exact MIME families:

```text
data:image/png;base64,...
data:image/jpeg;base64,...
data:image/webp;base64,...
```

Remote URLs, filesystem references, SVG and executable assets are rejected. Imported asset strings are limited to 12,000,000 characters. Opening a template decodes every nonempty embedded image before replacing the current document, rejects an invalid image or dimensions above 8192 pixels, and replaces the declared natural dimensions with the actual decoded values.

The image replacement picker accepts PNG, JPEG and WebP files up to 8,000,000 bytes, with no dimension above 8192 pixels. It resamples large images to a maximum side of 2048 pixels, embeds PNG bytes and retains transparency. Images fit inside `w` by `h` without stretching. The uniform transform scale applies after that contain fit.

An empty image slot is permitted during editing. It produces a warning and pauses export until an image is chosen. All images remain inside the saved `.mfx` JSON; there is no asset folder to relink on another installation.

## Transform keyframes

A complete keyframe is:

```json
{"frame":24,"x":0.5,"y":0.5,"scale":100,"rotation":0,"opacity":100,"easing":"ease-out"}
```

`frame` is a zero-based integer, clamped from 0 through `duration * 30 - 1`. A five-second document therefore uses frames 0 through 149. Validation sorts keyframes and keeps the last occurrence when duplicate frame numbers appear.

Each keyframe stores position, uniform scale, rotation, opacity and the easing for the interval beginning at that keyframe. Missing position fields inherit the layer position; missing scale, rotation and opacity default to 100, 0 and 100. Store every property explicitly in reusable templates to make their behavior clear.

| Easing | Cubic control points or behavior |
| --- | --- |
| `linear` | Constant progress. |
| `ease-in` | `(0.42, 0, 1, 1)`. |
| `ease-out` | `(0, 0, 0.58, 1)`. |
| `ease-in-out` | `(0.42, 0, 0.58, 1)`. |
| `hold` | Keep the starting value until the next keyframe, then switch. |

Unknown easing names normalize to `ease-out`. Without keyframes, the layer's base transform is constant. With one keyframe, that pose is constant. With several, the first and last poses hold outside their keyed interval. Transform values between keys interpolate using the starting key's easing.

## Minimal editable example

This self-contained title animates in, holds and exits. A reusable image slot can be added using an embedded PNG data URL as described above.

```json
{
  "schema": "magic-effects/1",
  "name": "A reusable title",
  "width": 1920,
  "height": 1080,
  "fps": 30,
  "duration": 5,
  "background": "#18191c",
  "layers": [{
    "id": "headline",
    "name": "Headline",
    "type": "text",
    "visible": true,
    "locked": false,
    "slot": "Headline",
    "text": "MAKE IT MOVE",
    "font": "MFX Sans",
    "fontSize": 128,
    "fontWeight": 700,
    "color": "#f7f4eb",
    "align": "center",
    "maxLines": 3,
    "x": 0.5,
    "y": 0.5,
    "w": 0.8,
    "h": 0.4,
    "scale": 100,
    "rotation": 0,
    "opacity": 100,
    "keyframes": [
      {"frame":0,"x":0.5,"y":0.58,"scale":100,"rotation":0,"opacity":0,"easing":"ease-out"},
      {"frame":24,"x":0.5,"y":0.5,"scale":100,"rotation":0,"opacity":100,"easing":"linear"},
      {"frame":126,"x":0.5,"y":0.5,"scale":100,"rotation":0,"opacity":100,"easing":"ease-in"},
      {"frame":149,"x":0.5,"y":0.47,"scale":100,"rotation":0,"opacity":0,"easing":"linear"}
    ]
  }]
}
```

## Save, reopen and export

Save downloads the normalized editable document with a `.mfx` filename. Reopening parses JSON, checks its schema and limits, and verifies embedded images before loading it. Opening a document resets undo and redo history. Undo history and the current playhead are session state, not part of the portable file. Importing unsupported fields does not add support for a renderer feature.

Preview and export use the bundled lottie-web SVG renderer. For each integer export frame, the app clones the rendered SVG, embeds the regular/bold font faces as data URLs, and decodes the self-contained SVG into a browser image. A browser canvas draws that image and encodes its pixels as PNG. Lottie's separate Canvas renderer is not used for exported animation because it requires fixed text glyph outlines. Export includes exactly `round(duration * 30)` frames and no audio.

| Output | Behavior |
| --- | --- |
| PNG sequence ZIP | Always available without FFmpeg. Contains `frames/frame_000000.png` onward and a `manifest.json` recording dimensions, frame rate, frame count, start number and alpha setting. Frames are lossless PNG captures. |
| MP4 | Available when an installed FFmpeg exposes `libx264`. Uses H.264, CRF 18, medium preset, `yuv420p` and fast-start MP4. It is always opaque; the background is included. |
| ProRes MOV | Available when an installed FFmpeg exposes `prores_ks`. Requests ProRes 4444 profile 4, `yuva444p10le` encoder input and 16 alpha bits. Alpha can be enabled. Decoded storage precision depends on the encoder/decoder and should be inspected in the resulting file. |
| Lottie JSON | Programmatic `engine.export("lottie")` output of the compiled animation. This is a rendering interchange document rather than an editable `.mfx` source file. It references the MFX Sans family and does not package the font files. |

For PNG and MOV, enabling alpha removes the automatic canvas background. Authored opaque shapes and image pixels retain their own opacity. Disabling alpha includes the selected background. MP4 never carries alpha. Video output is tagged BT.709 with limited range by the current FFmpeg command. PNG captures retain browser-rendered RGB/RGBA pixels.

The local export API also validates even dimensions, fixed 30 fps and a maximum of 900 frames. It accepts one active export at a time and requires every frame before finishing. The browser downloads the completed result and asks the local server to remove its temporary export. No account, network upload, paid service or publication is part of these workflows.

Importer rules: the frame rate must be 30 and duration must be between 1 and 30 seconds. Editable slot names are trimmed and must be unique; shape layers cannot expose content slots. Text fitting measures individual glyph advances to match the existing Lottie SVG renderer.

## Duration edits

Changing duration in the app scales existing keyframe times across the new first-to-last frame range, preserves the normalized playhead position and pauses preview. The complete animation, including intro/outro, stretches with it. At30fps, shortening a dense timeline can round multiple keys onto the same frame; the last key is retained, and Undo restores the exact prior document. Opening a saved `.mfx` document uses its recorded duration and keyframe times; it does not retime on import. Explicit replacement layer data also retains its own frame times. Invalid project edits are rejected before adding undo history.
