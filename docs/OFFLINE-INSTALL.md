# Run Magic Effects offline

The portable launcher contains the application interface and its bundled assets.
It opens your installed web browser at a private address on `127.0.0.1` and uses an
available local port. It does not require an account, administrator access, a
package manager, an internet connection, or a subscription. Keep the launcher
running while you work. Close it with Ctrl+C when finished.

## Choose a launcher

| Computer | Launcher in `dist/` |
| --- | --- |
| Linux ARM64 | `magic-effects-linux-arm64` |
| Linux Intel/AMD 64-bit | `magic-effects-linux-amd64` |
| Mac with Apple silicon | `magic-effects-darwin-arm64` |
| Mac with Intel processor | `magic-effects-darwin-amd64` |
| Windows Intel/AMD 64-bit | `magic-effects-windows-amd64.exe` |

Only Linux ARM64 can be exercised on the build host. Cross-compilation alone does
not establish that the other operating systems' browser integration or security
prompts have been tested. Use a browser with modern SVG, Canvas 2D, and image-decoding
support, in a desktop window at least 1000 pixels wide. An operating
system may ask before opening an unsigned application.

On Linux or macOS, run the launcher from a terminal:

```sh
chmod u+x dist/magic-effects-linux-arm64
./dist/magic-effects-linux-arm64
```

Choose the filename for your computer from the table. On Windows, run the `.exe`
from File Explorer or PowerShell. If the browser does not open automatically,
copy the printed local URL into it. `-no-open` suppresses the browser launch;
`-port 8765` selects a particular free local port.

For an optional user-local Linux/macOS install, run `sh scripts/install.sh` from
the extracted package. It copies the matching launcher to
`~/.local/share/magic-effects/magic-effects`, together with the bundled software
license notices. Supply a different destination as
the first argument to the installer if desired. No system settings or file
associations are changed.

## Exports

PNG sequence ZIP exports require only the launcher and your browser. Each archive
contains zero-based `frames/frame_000000.png` files and a `manifest.json` recording
dimensions, frame rate, frame count and the selected alpha setting. Import the
sequence at 30 fps in your editor. Transparent PNG pixels are retained.

MP4 and ProRes MOV require an existing local `ffmpeg` executable on your `PATH`.
The launcher probes its actual encoders at startup. MP4 appears only when
`libx264` is available, and MOV appears only when `prores_ks` is available. FFmpeg
is not downloaded or bundled. It has its own license and distribution terms.
Restart Magic Effects after installing or changing FFmpeg outside this package.

MP4 uses H.264, YUV 4:2:0 and Rec.709 metadata. It does not preserve transparency.
MOV uses ProRes 4444 and an alpha-capable pixel format. The supplied export
specification and validation evidence define the tested output configurations.

Finished export downloads are held in a private operating-system temporary
directory for up to one hour after the export starts. Download the result before
closing the launcher. Normal shutdown removes those temporary files and cancels
only this app's encoder processes. Export downloads and project files you saved
through your browser remain in your chosen location. Interrupted process or
machine termination may leave its temporary directory for the operating system's
normal temporary-file cleanup.

## Build from source without network access

The build requires Go 1.22 or later already installed. No external Go modules are
used. `public/` is embedded into every launcher.

```sh
sh scripts/build.sh
```

The script sets `GOPROXY=off`, `GOSUMDB=off` and `CGO_ENABLED=0`, then builds the
five launchers listed above. No publication or installation is performed.

To remove a user-local installation, close Magic Effects and remove its launcher
file. Keep your downloaded projects, reusable templates and exports.
