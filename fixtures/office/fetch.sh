#!/bin/sh
# Fetch only public model bytes. See specs/004-office.md for attribution and use.
set -eu
cd "$(dirname "$0")"

case ${1-nordic} in
  nordic)
    file=ARK_NordicLCA_Office_Concrete_BuildingPermit_Archicad.ifc
    sha=fc55a20495e3298b3d88840eabc61b6cc1b6bc35af5fd236d2527ac15523b1c7
    ;;
  digitalhub)
    file=DigitalHub_FM-ARC_v2.ifc
    sha=19d7d02d53c2b88e86890ee236297b12bbb0f7748030cd32ff6a22762e9966bb
    ;;
  *) echo 'Usage: sh fixtures/office/fetch.sh [nordic|digitalhub]' >&2; exit 2 ;;
esac

check() {
  printf '%s  %s\n' "$1" "$2" | shasum -a 256 -c -
}

if [ -e "$file" ]; then
  check "$sha" "$file"
  exit 0
fi

tmp=$(mktemp -d .office.XXXXXXXX)
trap 'rm -rf "$tmp"' EXIT
if [ "${1-nordic}" = nordic ]; then
  # Raw DEFLATE payload after this ZIP member's 96-byte local header.
  curl -qfsS --max-time 120 --max-filesize 7351158 --range 770732973-778084130 \
    https://cdn2.gopublic.dk/socialboligstyrelsennordic/Media/638593249820446520/ARCH.zip -o "$tmp/deflated"
  check 412bf846e19de8d492027f4ed6d41fd14e74c54410ce47598c40c011c8224b6b "$tmp/deflated"
  python3 -c 'import sys, zlib; sys.stdout.buffer.write(zlib.decompress(sys.stdin.buffer.read(), -15))' \
    < "$tmp/deflated" > "$tmp/$file"
else
  curl -qfsS --max-time 120 --max-filesize 9022255 \
    "https://raw.githubusercontent.com/RWTH-E3D/DigitalHub/36565d529b4dadeca625de2b793d7e16700171e9/Version_2/$file" -o "$tmp/$file"
fi
check "$sha" "$tmp/$file"
ln "$tmp/$file" "$file"
echo "Saved fixtures/office/$file"
