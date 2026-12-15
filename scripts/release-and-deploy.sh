#!/bin/bash
#
# Release gates + deploy for MacLogic Pro.  Invoked by the post-commit hook.
#
#   scripts/release-and-deploy.sh               run the gates, then deploy
#   scripts/release-and-deploy.sh --check-tree  only report whether the working tree is deployable
#
# The build is made from the working tree, not from the commit, so the script
# refuses to deploy unless the two agree: no staged or unstaged changes to
# tracked files, and no untracked files under src/ or test/.

set -euo pipefail

REPO_DIR="$(git rev-parse --show-toplevel)"
REMOTE_HOST="fitelson.org"
REMOTE_PATH="/home/fitelson/www/www/ml2/"

cd "$REPO_DIR"

# Prints what makes the working tree differ from HEAD in a way that would reach
# the build; prints nothing when the tree is deployable.
deploy_blockers() {
  local tracked untracked
  tracked="$(git status --porcelain --untracked-files=no)"
  untracked="$(git ls-files --others --exclude-standard -- src test)"
  if [ -n "$tracked" ]; then
    echo "Staged or unstaged changes to tracked files:"
    echo "$tracked" | sed 's/^/    /'
  fi
  if [ -n "$untracked" ]; then
    echo "Untracked files under src/ or test/:"
    echo "$untracked" | sed 's/^/    /'
  fi
}

BLOCKERS="$(deploy_blockers)"
if [ -n "$BLOCKERS" ]; then
  echo ""
  echo "ERROR: Refusing to deploy: the working tree is not the commit."
  echo "$BLOCKERS"
  echo "Commit or stash these, then deploy again. Production was not updated."
  exit 1
fi

if [ "${1:-}" = "--check-tree" ]; then
  echo "Working tree matches HEAD: deployable."
  exit 0
fi

trap 'echo ""; echo "ERROR: Release checks or deployment failed. Production was not updated after a failed gate."' ERR

echo ""
echo "=== Running MacLogic Pro release gates ==="
npm run lint
npm run typecheck
npm test -- --runInBand
npm run build

if [ ! -s "$REPO_DIR/ml2/index.html" ]; then
  echo "ERROR: build produced no ml2/index.html; nothing was deployed."
  exit 1
fi

# The gates take minutes; make sure nothing was edited underneath them.
BLOCKERS="$(deploy_blockers)"
if [ -n "$BLOCKERS" ]; then
  echo ""
  echo "ERROR: Refusing to deploy: the working tree changed while the gates ran."
  echo "$BLOCKERS"
  exit 1
fi

echo "=== Deploying to $REMOTE_HOST:$REMOTE_PATH ==="
# Phase 1: add the new hashed assets next to the old ones.  index.html is held
# back and nothing is deleted, so a visitor loading the old index.html still
# finds every file it names.
rsync -avz --exclude '/index.html' "$REPO_DIR/ml2/" "$REMOTE_HOST:$REMOTE_PATH"
# Phase 2: switch index.html to the new assets, then remove the files the new
# build no longer has.  If phase 1 failed, this never runs and the old site is intact.
rsync -avz --delete-after "$REPO_DIR/ml2/" "$REMOTE_HOST:$REMOTE_PATH"
echo "=== Deploy complete: https://fitelson.org/ml2/ ==="
echo ""
