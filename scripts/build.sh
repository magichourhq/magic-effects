#!/bin/sh
set -eu

MFX_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$MFX_ROOT"
mkdir -p dist

# The app uses only the Go standard library. Network module resolution is disabled.
export CGO_ENABLED=0
export GOPROXY=off
export GOSUMDB=off

for MFX_TARGET in linux/arm64 linux/amd64 darwin/arm64 darwin/amd64 windows/amd64; do
  MFX_OS=${MFX_TARGET%/*}
  MFX_ARCH=${MFX_TARGET#*/}
  MFX_SUFFIX=
  if [ "$MFX_OS" = windows ]; then MFX_SUFFIX=.exe; fi
  MFX_OUTPUT="dist/magic-effects-$MFX_OS-$MFX_ARCH$MFX_SUFFIX"
  printf 'Building %s\n' "$MFX_OUTPUT"
  GOOS="$MFX_OS" GOARCH="$MFX_ARCH" go build -trimpath -ldflags='-s -w' -o "$MFX_OUTPUT" .
done

printf 'Built portable launchers in %s/dist\n' "$MFX_ROOT"
