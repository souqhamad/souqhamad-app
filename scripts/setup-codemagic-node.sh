#!/bin/sh
set -eu

# Keep this in sync with environment.node in codemagic.yaml. Codemagic may
# place a different Node executable first on PATH on a fresh build machine.
version=22.23.3
current_version=$(node --version 2>/dev/null || true)

if [ "$current_version" != "v$version" ]; then
  : "${CM_BUILD_DIR:?Codemagic did not provide CM_BUILD_DIR}"
  : "${CM_ENV:?Codemagic did not provide CM_ENV}"

  # Checksums from https://nodejs.org/dist/v22.23.3/SHASUMS256.txt.
  case "$(uname -s)-$(uname -m)" in
    Darwin-arm64)
      platform=darwin-arm64
      checksum=23b25245dcfb9af7262f8ff142e9e2e0af025368117329e7a7458a51e5922f53
      ;;
    Darwin-x86_64)
      platform=darwin-x64
      checksum=8a677b0219178efd6eb0e475457c4afb452b521a92f6e67845a73bd85727f2a8
      ;;
    *)
      printf '%s\n' 'The Codemagic Node.js installer requires a macOS build machine.' >&2
      exit 1
      ;;
  esac

  printf 'Preparing Node.js %s for %s (found %s).\n' "$version" "$platform" "${current_version:-none}"
  distribution="node-v$version-$platform"
  mkdir -p "$CM_BUILD_DIR/.tools"
  install_dir=$(mktemp -d "$CM_BUILD_DIR/.tools/codemagic-node.XXXXXX")
  archive="$install_dir/$distribution.tar.gz"
  curl --fail --silent --show-error --location --retry 3 --max-time 120 \
    "https://nodejs.org/dist/v$version/$distribution.tar.gz" --output "$archive"
  printf '%s  %s\n' "$checksum" "$archive" | shasum -a 256 -c -
  tar -xzf "$archive" -C "$install_dir"
  rm "$archive"

  export PATH="$install_dir/$distribution/bin:$PATH"
  [ "$(node --version)" = "v$version" ]
  node scripts/verify-node.cjs
  # Codemagic starts each build step in a fresh shell.
  printf 'PATH=%s\n' "$PATH" >> "$CM_ENV"
else
  node scripts/verify-node.cjs
fi
