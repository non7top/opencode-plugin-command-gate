#!/bin/sh
# Fails unless the packed tarball in the given directory holds exactly what
# should ship: the compiled plugin, never sources or tests.
set -eu

dir="${1:?usage: check-package.sh <dir containing the .tgz>}"

count=0
for tarball in "$dir"/*.tgz; do
  [ -e "$tarball" ] || continue
  count=$((count + 1))
  listing=$(tar -tzf "$tarball")

  for required in package/package.json package/README.md package/LICENSE \
    package/dist/src/index.js package/dist/src/index.d.ts \
    package/dist/src/tui.js package/dist/src/rpc.js package/dist/src/classifier.js; do
    if ! printf '%s\n' "$listing" | grep -qx "$required"; then
      echo "missing from $tarball: $required" >&2
      exit 1
    fi
  done

  if printf '%s\n' "$listing" | grep -E '^package/(src|tests|dist/tests)/'; then
    echo "$tarball ships sources or tests" >&2
    exit 1
  fi

  # Load both entry points from the unpacked tarball: the plugin has no runtime dependencies.
  scratch=$(mktemp -d)
  tar -xzf "$tarball" -C "$scratch"
  for entry in index tui; do
    node --input-type=module -e "
      const p = (await import(process.argv[1])).default;
      if (p.id !== 'command-gate' || typeof p.setup !== 'function') process.exit(1);
    " "$scratch/package/dist/src/$entry.js"
  done
  rm -rf "$scratch"
done

if [ "$count" -eq 0 ]; then
  echo "no .tgz found in $dir" >&2
  exit 1
fi
echo "package contents ok ($count tarball)"
