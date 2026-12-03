#!/usr/bin/env python3
"""Exercise the native export contract with synthetic, rights-free PNG frames.

Run from the repository root after building the current source:
  go build -o /tmp/magic-effects-contract .
  python3 tests/backend-contract.py --binary /tmp/magic-effects-contract \
      --receipt evidence/backend-contract.json

Uses only Python's standard library. FFmpeg and ffprobe are exercised when
available. No browser, account, remote service or customer media is used.
"""

import argparse
import hashlib
import io
import json
import os
import platform
from pathlib import Path
import shutil
import signal
import struct
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
import zlib


def png_frame(width=64, height=64):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    rows = bytearray()
    for y in range(height):
        rows.append(0)
        for x in range(width):
            rows.extend((235, 80, 30, 255) if 16 <= x < 48 and 16 <= y < 48 else (0, 0, 0, 0))
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))


def exercise(binary, ffmpeg_available, scratch):
    env = dict(os.environ, TMPDIR=str(scratch))
    if not ffmpeg_available:
        env["PATH"] = str(scratch / "no-executables")
    proc = subprocess.Popen([str(binary), "-no-open"], env=env, stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, text=True)
    checks, outputs = [], []
    token = ""
    try:
        title = proc.stdout.readline().strip()
        base = proc.stdout.readline().strip()
        assert base.startswith("http://127.0.0.1:"), (title, base)

        def request(path, method="GET", data=None, auth=True, extra=None):
            headers = {"Origin": base, "X-MFX-Token": token} if auth else {}
            if extra:
                headers.update(extra)
            if isinstance(data, dict):
                data = json.dumps(data).encode()
                headers["Content-Type"] = "application/json"
            req = urllib.request.Request(base + path, data=data, method=method, headers=headers)
            try:
                with urllib.request.urlopen(req, timeout=30) as response:
                    return response.status, response.read(), dict(response.headers)
            except urllib.error.HTTPError as error:
                return error.code, error.read(), dict(error.headers)

        status, body, headers = request("/api/config", auth=False)
        config = json.loads(body)
        token = config["token"]
        assert status == 200 and config["version"] == "0.1.0"
        assert config["formats"][0] == "png"
        if not ffmpeg_available:
            assert config["ffmpeg"] is False and config["formats"] == ["png"]
        assert headers["X-Frame-Options"] == "DENY"
        assert "frame-ancestors 'none'" in headers["Content-Security-Policy"]
        checks.append("Encoder-probed configuration and random loopback port")

        opts = dict(width=64, height=64, fps=30, frames=3, format="png", name="../Example bad:name", alpha=True)
        assert request("/api/export/start", "POST", opts, auth=False)[0] == 403
        assert request("/api/export/start", "POST", opts, extra={"Origin": "https://example.com"})[0] == 403
        assert request("/api/config", extra={"Host": "example.com"})[0] == 403
        assert request("/api/export/start", "POST", dict(opts, width=65))[0] == 400
        assert request("/api/export/start", "POST", dict(opts, fps=60))[0] == 400
        assert request("/api/export/start", "POST", dict(opts, frames=901))[0] == 400
        if "mp4" in config["formats"]:
            assert request("/api/export/start", "POST", dict(opts, format="mp4"))[0] == 400
        checks.append("Host, Origin, token, odd dimensions, frame rate/count and MP4-alpha guards")

        frame = png_frame()
        for fmt in config["formats"]:
            current = dict(opts, format=fmt, alpha=fmt != "mp4")
            status, body, _ = request("/api/export/start", "POST", current)
            assert status == 200, (fmt, status, body)
            ident = json.loads(body)["id"]
            prefix = "/api/export/" + ident
            assert request("/api/export/start", "POST", current)[0] == 409
            assert request(prefix + "/finish", "POST")[0] == 409
            assert request(prefix + "/frame", "POST", png_frame(66, 64))[0] == 400
            assert request(prefix + "/frame", "POST", frame[:40])[0] == 400
            for index in range(3):
                status, body, _ = request(prefix + "/frame", "POST", frame, extra={"Content-Type": "image/png"})
                assert status == 200 and json.loads(body)["received"] == index + 1, (fmt, status, body)
            assert request(prefix + "/frame", "POST", frame)[0] == 409
            status, body, _ = request(prefix + "/finish", "POST")
            assert status == 200, (fmt, status, body)
            result = json.loads(body)
            assert "/" not in result["filename"] and ":" not in result["filename"]
            assert request(prefix + "/finish", "POST")[0] == 200
            status, data, _ = request(result["url"])
            assert status == 200 and data
            output = {"format": fmt, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
            if fmt == "png":
                archive = zipfile.ZipFile(io.BytesIO(data))
                manifest = json.loads(archive.read("manifest.json"))
                assert manifest["frames"] == 3 and manifest["expected_frames"] == 3 and manifest["alpha"] is True
                assert len([name for name in archive.namelist() if name.endswith(".png")]) == 3
                assert archive.read("frames/frame_000000.png") == frame
                output["manifest"] = manifest
                checks.append("PNG ZIP: exact source frames, alpha retained and complete manifest")
            elif shutil.which("ffprobe"):
                path = scratch / ("synthetic-export." + fmt)
                path.write_bytes(data)
                stream = json.loads(subprocess.check_output([
                    "ffprobe", "-v", "error", "-show_streams", "-of", "json", str(path)
                ]))["streams"][0]
                assert stream["width"] == 64 and stream["height"] == 64 and stream["nb_frames"] == "3", stream
                for key in ["color_space", "color_transfer", "color_primaries"]:
                    assert stream[key] == "bt709", stream
                output["stream"] = {key: stream.get(key) for key in [
                    "codec_name", "profile", "pix_fmt", "width", "height", "nb_frames", "r_frame_rate",
                    "color_space", "color_transfer", "color_primaries"
                ]}
                rgba = subprocess.check_output([
                    "ffmpeg", "-v", "error", "-threads", "2", "-i", str(path), "-frames:v", "1",
                    "-f", "rawvideo", "-pix_fmt", "rgba", "-"
                ])
                alpha = rgba[3::4]
                output["decoded_alpha_min_max"] = [min(alpha), max(alpha)]
                if fmt == "mov":
                    assert min(alpha) == 0 and max(alpha) == 255
                checks.append(fmt.upper() + ": decoded 3 exact frames, dimensions and Rec.709 metadata"
                              + (", alpha range 0..255" if fmt == "mov" else ""))
            else:
                output["decode_validation"] = "ffprobe unavailable; container download only"
            outputs.append(output)
            assert request(prefix, "DELETE")[0] == 200
            assert request(result["url"])[0] == 404

        status, body, _ = request("/api/export/start", "POST", opts)
        ident = json.loads(body)["id"]
        assert request("/api/export/" + ident + "/frame", "POST", b"x" * (16 * 1024 * 1024 + 1))[0] == 413
        assert request("/api/export/" + ident, "DELETE")[0] == 200
        checks.append("One active job, exact frame count, corrupt/oversized PNG, repeat finish and cancellation cleanup")
        return {"config": {key: value for key, value in config.items() if key != "token"},
                "checks": checks, "outputs": outputs}
    finally:
        proc.send_signal(signal.SIGTERM)
        try:
            proc.wait(timeout=8)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
            raise AssertionError("The app did not close after SIGTERM")
        assert proc.returncode == 0, proc.stderr.read()
        assert not list(scratch.glob("magic-effects-*")), "App-owned temporary export directory remains"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binary", required=True, type=Path)
    parser.add_argument("--receipt", type=Path)
    args = parser.parse_args()
    binary = args.binary.resolve()
    started = time.time()
    receipt = {"schema_version": 1, "test": "native-backend-contract", "status": "passed",
               "started_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(started)),
               "platform": platform.platform(), "python": platform.python_version(),
               "binary_sha256": hashlib.sha256(binary.read_bytes()).hexdigest(),
               "source_sha256": hashlib.sha256((Path(__file__).resolve().parents[1] / "main.go").read_bytes()).hexdigest(),
               "synthetic_media": "64x64 transparent RGBA PNG with an opaque orange square, generated by this test"}
    with tempfile.TemporaryDirectory(prefix="mfx-contract-") as temporary:
        scratch = Path(temporary)
        receipt["native"] = exercise(binary, True, scratch)
        receipt["without_ffmpeg"] = exercise(binary, False, scratch)
    receipt["clean_shutdown_and_temporary_file_removal"] = True
    receipt["elapsed_seconds"] = round(time.time() - started, 3)
    if args.receipt:
        args.receipt.parent.mkdir(parents=True, exist_ok=True)
        args.receipt.write_text(json.dumps(receipt, indent=2) + "\n")
    print(json.dumps(receipt, indent=2))


if __name__ == "__main__":
    main()
