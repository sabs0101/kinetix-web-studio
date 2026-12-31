#!/usr/bin/env bash
set -euo pipefail

# Sync this fork's branch with the author's upstream repository.
# Usage:
#   ./scripts/sync-upstream.sh [--dry-run]
#
# Environment overrides:
#   UPSTREAM_URL     (default: https://github.com/sabs0101/kinetix-web-studio.git)
#   UPSTREAM_REMOTE  (default: upstream)
#   ORIGIN_REMOTE    (default: origin)
#   BRANCH           (default: main)

UPSTREAM_URL="${UPSTREAM_URL:-https://github.com/sabs0101/kinetix-web-studio.git}"
UPSTREAM_REMOTE="${UPSTREAM_REMOTE:-upstream}"
ORIGIN_REMOTE="${ORIGIN_REMOTE:-origin}"
BRANCH="${BRANCH:-main}"
DRY_RUN=0

if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
elif [[ $# -gt 0 ]]; then
  echo "Usage: $0 [--dry-run]" >&2
  exit 2
fi

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

if ! git remote get-url "$UPSTREAM_REMOTE" >/dev/null 2>&1; then
  echo "[sync] Adding remote '$UPSTREAM_REMOTE' -> $UPSTREAM_URL"
  git remote add "$UPSTREAM_REMOTE" "$UPSTREAM_URL"
fi

echo "[sync] Fetching '$UPSTREAM_REMOTE/$BRANCH' and '$ORIGIN_REMOTE/$BRANCH'..."
git fetch "$UPSTREAM_REMOTE" "$BRANCH"
git fetch "$ORIGIN_REMOTE" "$BRANCH"

ORIGIN_SHA="$(git rev-parse "$ORIGIN_REMOTE/$BRANCH")"
UPSTREAM_SHA="$(git rev-parse "$UPSTREAM_REMOTE/$BRANCH")"

if [[ "$ORIGIN_SHA" == "$UPSTREAM_SHA" ]]; then
  echo "[sync] Already up to date with $UPSTREAM_REMOTE/$BRANCH ($UPSTREAM_SHA)."
  exit 0
fi

# Check if origin is an ancestor of upstream (clean fast-forward)
if git merge-base --is-ancestor "$ORIGIN_SHA" "$UPSTREAM_SHA"; then
  echo "[sync] Fast-forward available: ${ORIGIN_SHA:0:7} -> ${UPSTREAM_SHA:0:7}"
  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "[sync] Dry run enabled; no changes pushed."
    exit 0
  fi

  CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
  if [[ -n "$(git status --porcelain)" ]]; then
    echo "[sync] Working tree has uncommitted changes; aborting to keep local work safe." >&2
    exit 1
  fi

  if [[ "$CURRENT_BRANCH" != "$BRANCH" ]]; then
    git checkout "$BRANCH"
  fi
  git merge --ff-only "$UPSTREAM_REMOTE/$BRANCH"
  git push "$ORIGIN_REMOTE" "$BRANCH"
  echo "[sync] Successfully synced $ORIGIN_REMOTE/$BRANCH to ${UPSTREAM_SHA:0:7}."
else
  # Check if fork is simply ahead of upstream
  if git merge-base --is-ancestor "$UPSTREAM_SHA" "$ORIGIN_SHA"; then
    echo "[sync] $ORIGIN_REMOTE/$BRANCH is ahead of $UPSTREAM_REMOTE/$BRANCH; nothing to pull."
    exit 0
  fi

  echo "[sync] Branches have diverged ($ORIGIN_REMOTE=${ORIGIN_SHA:0:7}, $UPSTREAM_REMOTE=${UPSTREAM_SHA:0:7})." >&2
  echo "[sync] Please resolve manually with: git merge $UPSTREAM_REMOTE/$BRANCH" >&2
  exit 1
fi
