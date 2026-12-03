# Pinned export specification

Pinned before the build clock starts. Reference assets and their hashes live in `references/manifest.json`.

- Three original 5-second animations: kinetic title, lower third, logo reveal.
- Reference and delivery raster: 1920 x 1080, square pixels, progressive, 30 fps, exactly 150 frames, no audio.
- Universal offline export: ZIP of numbered lossless PNG frames, RGBA, straight alpha, with frame rate and dimensions recorded in an included manifest. No encoder installation required. Editors import the extracted numbered frames as an image sequence at 30 fps.
- Opaque video delivery: MP4, H.264, yuv420p, 30 fps, Rec.709 metadata, dark background, no audio. Requires an existing local FFmpeg executable. No cloud encoder.
- Alpha video delivery when the local encoder supports it: MOV, ProRes 4444, yuva444p10le, 30 fps, no audio. Source artwork is 8-bit RGBA. Verify alpha by decoding over a contrasting background in an existing editor; do not infer alpha from the file extension.
- Responsive layouts: landscape 1920 x 1080, square 1080 x 1080, portrait 1080 x 1920. Preserve normalized placement, safe areas and text fitting.
- Editable source: versioned `.mfx` JSON with embedded image assets and explicit text/image slots; optional Lottie JSON uses the existing Lottie renderer. No After Effects project compatibility claim.
- All shipped artwork is original; retain font and renderer notices. No customer media, account, paid service, analytics, publication or remote runtime dependency.

Color matching across editors is inspected visually. No claim of a calibrated color pipeline or HDR support.
