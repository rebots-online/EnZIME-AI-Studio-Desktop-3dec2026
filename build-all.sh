#!/usr/bin/env bash
# Manual Linux build. Exit 3 means the PWA was staged but the native lanes are pending.
set -Eeuo pipefail
trap 'exit 1' ERR

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
root=$(git rev-parse --show-toplevel)
cd -- "$root"
commit=$(git rev-parse --verify 'HEAD^{commit}')
for tool in bun python3 tar flock; do
    command -v "$tool" >/dev/null || { echo "Missing build tool: $tool" >&2; exit 1; }
done

mkdir -p build dist
work=$(mktemp -d "$root/build/build-all.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
# The disposable workspace contains committed inputs only. Never copy previous releases.
git archive "$commit" -- . ':(exclude)dist' ':(exclude)build' | tar -x -C "$work"
version=$(python3 - "$work" <<'PY'
from datetime import datetime
import json
from pathlib import Path
import re
import sys

root = Path(sys.argv[1])
stamp = json.loads((root / "version.json").read_text())
version = stamp["version"]
match = re.fullmatch(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.([0-9]{5})", version)
if not match or (root / "version.txt").read_text().strip() != version:
    raise SystemExit("Invalid version or mismatched version.txt")
major, minor, build = map(int, match.groups())
date = datetime.fromisoformat(stamp["buildDate"].replace("Z", "+00:00"))
if date.utcoffset() is None or int(date.timestamp()) // 60 % 100000 != build:
    raise SystemExit("buildDate must identify the stamped build minute")
expected = {"versionBase": f"{major}.{minor}", "buildNumber": f"{build:05d}",
            "semver": f"{major}.{minor}.{build}", "versionCode": major * 100000 + minor}
for key, value in expected.items():
    if stamp.get(key) != value or type(stamp.get(key)) is not type(value):
        raise SystemExit(f"{key} disagrees with version {version}")
print(version)
PY
)
cp -- "$work/version.json" "$work/public/version.json"
echo "Building EnZIME $version from $commit with Bun $(bun --version)"
(
    cd "$work"
    bun install --frozen-lockfile
    bun run build
    cmp -- version.json build/web/version.json
)

# Serialize publication across processes, including two builders of the same version.
exec 9<"$root/dist"
flock -x 9
python3 - "$root/dist" "$work/build/web" "$version" "$commit" <<'PY'
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import socket
import sys
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

dist, web = map(Path, sys.argv[1:3])
version, commit = sys.argv[3:]
destination = dist / version
archive_name = f"enzime-v{version}-web-pwa.zip"
manifest_name = f"enzime-v{version}-manifest.json"

def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()

if os.path.lexists(destination):
    raise SystemExit(f"Version {version} is already staged at {destination}. Existing artifacts preserved.")

for name in ("index.html", "manifest.webmanifest", "sw.js"):
    required = web / name
    if not required.is_file() or not required.stat().st_size:
        raise SystemExit(f"Production PWA is missing {name}")

with TemporaryDirectory(prefix=".build-all-", dir=dist) as temp:
    staged = Path(temp) / version
    staged.mkdir()
    archive = staged / archive_name
    with ZipFile(archive, "w", compression=ZIP_DEFLATED) as bundle:
        for path in sorted(web.rglob("*")):
            if path.is_symlink() or path.name == ".env" or path.name.startswith(".env."):
                raise SystemExit(f"Unexpected build output: {path.relative_to(web)}")
            if path.is_file():
                bundle.write(path, path.relative_to(web))
    with ZipFile(archive) as bundle:
        if bundle.testzip() is not None:
            raise SystemExit("PWA archive failed CRC verification")

    manifest = {
        "schema": "mba.robin.release-manifest.v1",
        "project": "EnZIME",
        "version": version,
        "build": version.split(".")[-1],
        "versionCode": json.loads((web / "version.json").read_text())["versionCode"],
        "built_at": datetime.now(timezone.utc).isoformat(),
        "source": {"commit": commit, "ci_system": "manual", "runner": {"host": socket.gethostname()}},
        "status": "incomplete",
        "pending_platforms": ["android", "linux", "windows"],
        "artifacts": [{
            "id": "web-pwa", "kind": "zip", "platform": "web", "filename": archive_name,
            "size_bytes": archive.stat().st_size, "sha256": sha256(archive),
            "locations": [{"role": "build-workspace", "transport": "local-fs",
                           "host": socket.gethostname(), "path": str(destination / archive_name),
                           "public": False}],
        }],
    }
    (staged / manifest_name).write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    staged.rename(destination)
print(f"Verified and staged {destination / archive_name}")
PY

echo 'Full build set incomplete: Android, Linux and Windows native packaging lanes are pending.' >&2
exit 3
