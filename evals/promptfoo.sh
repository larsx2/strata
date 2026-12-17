#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
mkdir -p .local

mode=${1:-validate}
case "$mode" in
  validate) set -- validate config -c promptfooconfig.ts ;;
  offline) set -- eval -c promptfooconfig.ts --no-share --no-cache --no-write --max-concurrency 1 --output .local/offline.json ;;
  *) echo 'Usage: sh evals/promptfoo.sh [validate|offline]' >&2; exit 2 ;;
esac

exec env -i HOME="$HOME" PATH="$PATH" DOTENV_PATH=/dev/null \
  STRATA_IFC_BENCH="${STRATA_IFC_BENCH:-}" \
  PROMPTFOO_DISABLE_TELEMETRY=1 PROMPTFOO_DISABLE_UPDATE=1 PROMPTFOO_DISABLE_SHARING=true \
  PROMPTFOO_CONFIG_DIR="$PWD/.local" PROMPTFOO_LOG_DIR="$PWD/.local/logs" \
  npx --yes promptfoo@0.128.0 "$@"
