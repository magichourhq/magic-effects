# Pinned original reference animations

These three references were created specifically for Magic Effects by Magic Hour.
They are original compositions, not copied brand graphics or production customer media.
The words ALEX RIVERA and MOTION LAB are fictional demonstration content.

- `kinetic-title.mp4`: MAKE IT MOVE, oversized title and arrow motif.
- `lower-third.mp4`: ALEX RIVERA / Creative Director, sliding panel and original geometric mark.
- `logo-reveal.mp4`: MOTION LAB, original rotating mark and expanding ring.

Each preview is 1920 x 1080, 30 fps, 5.000 seconds, exactly 150 frames, H.264 in MP4, yuv420p, and no audio.
Content uses a charcoal field, warm white lettering and a yellow accent.
The app export target is the same timing and size, with optional alpha delivery through RGBA PNG sequences or another supported alpha format.
Reference previews are intentionally opaque. Their success is not proof of alpha support.

`manifest.json` pins SHA256 hashes for all three MP4 files, editable reference design JSON files, posters, renderer source, bundled fonts and their license notice.
These references were pinned before the app implementation build clock. They are design and export benchmarks, not evidence that an app has been built.

## Reproduce offline

Run `python3 render_references.py` from any working directory with Python 3, Pillow and FFmpeg installed.
The script reads the three `.reference.json` source files and bundled fonts, streams frames directly to FFmpeg, and regenerates the MP4 files, posters and manifest.
It uses no accounts, network calls, paid services or temporary frame sequences.
Two encoder threads cap load. MP4 byte hashes may differ across FFmpeg versions; source hashes identify the pinned design.

## License manifest

Original geometric artwork, compositions, JSON sources and `render_references.py` are dedicated to the public domain under **CC0 1.0 Universal**.
To the extent possible under law, the creator has waived all copyright and related or neighboring rights to this original material.
If a waiver is not legally effective, the creator grants an unconditional, irrevocable, nonexclusive, royalty-free license to use, copy, modify and distribute it for any purpose.
No trademark rights are granted. The content is provided as is, without warranty.
CC0 legal text: https://creativecommons.org/publicdomain/zero/1.0/legalcode

The bundled fonts `DejaVuSans.ttf` and `DejaVuSans-Bold.ttf` are **DejaVu Sans**.
Bitstream portions: Copyright (c) 2003 by Bitstream, Inc. All Rights Reserved.
Bitstream Vera is a trademark of Bitstream, Inc. DejaVu changes are in the public domain.
The permissive Bitstream Vera license permits use, copying, distribution and embedding, subject to preserving its notice and its font naming conditions.
The complete installed upstream license and Debian package provenance are retained in `fonts/DEJAVU-LICENSE.txt`.
The Debian packaging section of that file applies to packaging, not to the bundled font glyphs.
The font license is separate from the CC0 artwork dedication.

No third-party artwork, stock media, music, external logos, customer data or generated remote media is included.
