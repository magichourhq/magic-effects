#!/bin/sh
set -eu

MFX_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
MFX_DEST=${1:-"$HOME/.local/share/magic-effects"}
case "$(uname -s)" in
  Linux) MFX_OS=linux ;;
  Darwin) MFX_OS=darwin ;;
  *) printf 'Use the Windows executable directly. See docs/OFFLINE-INSTALL.md.\n' >&2; exit 1 ;;
esac
case "$(uname -m)" in
  aarch64|arm64) MFX_ARCH=arm64 ;;
  x86_64|amd64) MFX_ARCH=amd64 ;;
  *) printf 'No included launcher for this processor.\n' >&2; exit 1 ;;
esac
MFX_SOURCE="$MFX_ROOT/dist/magic-effects-$MFX_OS-$MFX_ARCH"
if [ ! -f "$MFX_SOURCE" ]; then
  printf 'Missing %s. Build the source package with scripts/build.sh first.\n' "$MFX_SOURCE" >&2
  exit 1
fi
mkdir -p "$MFX_DEST"
if [ -e "$MFX_DEST/magic-effects" ]; then
  if ! cmp -s "$MFX_SOURCE" "$MFX_DEST/magic-effects"; then
    printf 'An existing launcher differs at %s/magic-effects. Choose a new destination.\n' "$MFX_DEST" >&2
    exit 1
  fi
else
  cp "$MFX_SOURCE" "$MFX_DEST/magic-effects"
fi
chmod u+x "$MFX_DEST/magic-effects"
cp "$MFX_ROOT/LICENSE" "$MFX_DEST/LICENSE"
if [ -d "$MFX_ROOT/LICENSES" ]; then
  mkdir -p "$MFX_DEST/LICENSES"
  cp -R "$MFX_ROOT/LICENSES/." "$MFX_DEST/LICENSES/"
fi
printf 'Installed without administrator access. Run:\n  "%s/magic-effects"\n' "$MFX_DEST"
printf 'The installation directory also contains the software license notices.\n'
printf 'Uninstall by removing the launcher and its notices after it closes. Saved project files remain where you saved them.\n'
