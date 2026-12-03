# Original sample templates

These three `.mfx` files implement the app's editable template schema `magic-effects/1`.
They use only text, rectangles and self-contained PNG images. Every transform keyframe includes position, scale, rotation, opacity and easing.
Named slots expose the headline/name, subheading/role and logo for reuse.
The composition uses normalized geometry so its layout responds to resizing.

Original compositions, template data, helper source and geometric logos are CC0-1.0, as recorded in the pinned reference license manifest.
There is no third-party artwork. Font licensing is separate and documented in the app's license manifest.

Until replaced after engine verification, the gallery PNGs are the pinned **reference artwork**, not app output screenshots.
Each manifest entry marks this with `referenceThumbnail: true` and an explicit thumbnail note.
Do not present those thumbnails as evidence of a successful engine export.

`generate_samples.py` is a reproducible development helper that creates sample JSON and the two transparent logo PNG assets from the original reference geometry.
The app does not execute it and needs no Python runtime.
Run it with Python and Pillow only when rebuilding the sample source files is intended; it resets the sample JSON to its original state.
