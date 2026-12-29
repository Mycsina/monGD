#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RAW_OUT="${1:-$ROOT_DIR/web/public/mongd.wasm}"
case "$RAW_OUT" in
  /*) OUT_PATH="$RAW_OUT" ;;
  *) OUT_PATH="$PWD/$RAW_OUT" ;;
esac
mkdir -p "$(dirname "$OUT_PATH")"

if [ -z "${BLOOD_WASM_LD:-}" ]; then
  if command -v wasm-ld >/dev/null 2>&1; then
    WASM_LD="$(command -v wasm-ld)"
  elif command -v brew >/dev/null 2>&1 && [ -x "$(brew --prefix lld 2>/dev/null)/bin/wasm-ld" ]; then
    WASM_LD="$(brew --prefix lld)/bin/wasm-ld"
  else
    echo "error: wasm-ld not found. Set BLOOD_WASM_LD or install lld (brew install lld)." >&2
    exit 1
  fi
else
  WASM_LD="$BLOOD_WASM_LD"
fi

cd "$ROOT_DIR"
BLOOD_WASM_LD="$WASM_LD" blood build --target wasm32-unknown-unknown --emit cdylib --release -o "$OUT_PATH"
ls -lh "$OUT_PATH"
