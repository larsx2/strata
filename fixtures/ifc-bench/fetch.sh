#!/bin/sh
set -eu
cd "$(dirname "$0")"
revision=2ae12a0010e7bf77935346a7f3dd14f03243e5a4
base="https://huggingface.co/datasets/ifc-bench/ifc-bench/resolve/$revision/projects"
mkdir -p models
tmp=$(mktemp -d models/.fetch.XXXXXXXX)
trap 'rm -rf "$tmp"' EXIT

verify() {
  printf '%s  %s\n' "$sha" "$1" | shasum -a 256 -c -
}

while read -r path bytes sha; do
  file="models/$path"
  if [ -e "$file" ]; then
    verify "$file"
    continue
  fi
  mkdir -p "$(dirname "$file")"
  echo "Fetching $path"
  curl -qfsSL --proto '=https' --retry 3 --max-time 240 --max-filesize "$bytes" \
    "$base/$path?download=true" -o "$tmp/download"
  verify "$tmp/download"
  ln "$tmp/download" "$file"
  rm "$tmp/download"
done < files.tsv
