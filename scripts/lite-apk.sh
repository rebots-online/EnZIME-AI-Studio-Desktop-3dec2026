#!/usr/bin/env bash
# Production Android release checkpoint. Does not edit tracked source or publish.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$(git rev-parse --show-toplevel)"
cd "$root"
export PATH="$HOME/.cargo/bin:$HOME/.local/bin:$HOME/.local/share/pnpm:$PATH"
export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
if [[ ! -d "$ANDROID_HOME" && -d "$HOME/android-sdk" ]]; then export ANDROID_HOME="$HOME/android-sdk"; fi
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
for exe in python3 java cargo pnpm; do command -v "$exe" >/dev/null || { echo "Missing $exe" >&2; exit 1; }; done
cargo tauri --version
git diff --quiet HEAD -- scripts/lite-apk.sh scripts/build_set.py scripts/build-lane.sh || { echo "Commit build scripts first" >&2; exit 1; }
python3 - <<'PY'
import json, os, subprocess
from pathlib import Path
from datetime import datetime, timezone
from scripts.build_set import BuildSet, snapshot_commit, signing_environment, digest, SIGNING_KEYS
root = Path.cwd()
sha = subprocess.check_output(['git','rev-parse','HEAD'], text=True).strip()
env = signing_environment(os.environ.copy(), root)
if any(not env.get(k) for k in SIGNING_KEYS[:3]) or not Path(env['ENZIME_KEYSTORE_PATH']).is_file():
    raise SystemExit('Production signing unavailable. Check the host Admin-Manual PlayStore keystore.properties.')
attempt = root / 'target/lite-apk' / (datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S.%fZ')+'-'+sha[:10])
attempt.mkdir(parents=True)
src = attempt / 'source'
build = BuildSet(root, src, attempt, attempt / 'logs', root / 'dist', sha)
snapshot_commit(build)
def run(*args):
    subprocess.run(args, cwd=src, check=True)
run('bash','scripts/update-version.sh')
meta = json.loads((src / 'version.json').read_text())
version = meta['version']
out = root / 'dist' / version
if out.exists():
    raise SystemExit(f'Output exists: {out}. Refusing to overwrite.')
run('pnpm','install','--frozen-lockfile')
run('python3','scripts/check-ipc-commands.py')
run('pnpm','exec','tsc','--noEmit')
run('pnpm','exec','vite','build')
run('cargo','fetch')
stage = attempt / 'verified'
env['ENZIME_APK_CHECKPOINT'] = '1'
subprocess.run(['bash','scripts/build-lane.sh','android',src,attempt / 'cargo',stage],cwd=src,env=env,check=True)
[apk] = stage.glob('*.apk')
(stage / 'SHA256SUMS').write_text(f'{digest(apk)}  {apk.name}\n')
(stage / 'source-revision.txt').write_text(sha+'\n')
out.parent.mkdir(exist_ok=True)
stage.rename(out)
print(out / apk.name)
PY
