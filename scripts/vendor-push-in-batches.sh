#!/usr/bin/env bash
# Stage, commit and push a vendored directory in batches so that no single
# push carries more than BATCH_BYTES of new blobs. Ordinary git blobs only
# (no LFS). Re-runnable: files already tracked are skipped.
#
# usage: scripts/vendor-push-in-batches.sh <dir> <commit subject> [batch bytes]
set -euo pipefail

DIR="${1:?directory to add}"
SUBJECT="${2:?commit subject}"
BATCH_BYTES="${3:-180000000}"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"

batch=0
size=0
pending=0

flush() {
  if [ "$pending" -gt 0 ]; then
    batch=$((batch + 1))
    git commit -q -m "${SUBJECT} (batch ${batch})

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Q4wdhPKKGo3edh7qWW3J2N"
    for attempt in 1 2 3 4; do
      if git push -q origin "${BRANCH}" "${BRANCH}:master"; then break; fi
      if [ "$attempt" -eq 4 ]; then echo "push failed after 4 attempts" >&2; exit 1; fi
      sleep $((attempt * 4))
    done
    echo "batch ${batch}: ${pending} files, ${size} bytes, HEAD $(git rev-parse --short HEAD)"
    size=0
    pending=0
  fi
}

while IFS= read -r -d '' file; do
  if git ls-files --error-unmatch -- "$file" >/dev/null 2>&1; then continue; fi
  bytes=$(stat -c %s -- "$file")
  if [ "$pending" -gt 0 ] && [ $((size + bytes)) -gt "$BATCH_BYTES" ]; then flush; fi
  git add -f -- "$file"
  size=$((size + bytes))
  pending=$((pending + 1))
done < <(find "$DIR" -type f -print0 | sort -z)
flush
echo "done: $(git ls-files -- "$DIR" | wc -l) files tracked under ${DIR}"
