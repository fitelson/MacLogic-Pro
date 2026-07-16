#!/bin/bash

set -euo pipefail
trap 'echo ""; echo "ERROR: Release checks or deployment failed. Production was not updated after a failed gate."' ERR

REPO_DIR="$(git rev-parse --show-toplevel)"
REMOTE_HOST="fitelson.org"
REMOTE_PATH="/home/fitelson/www/www/ml2/"

cd "$REPO_DIR"

echo ""
echo "=== Running MacLogic Pro release gates ==="
npm run lint
npm run typecheck
npm test -- --runInBand
npm run build

echo "=== Deploying to $REMOTE_HOST:$REMOTE_PATH ==="
rsync -avz --delete "$REPO_DIR/ml2/" "$REMOTE_HOST:$REMOTE_PATH"
echo "=== Deploy complete: https://fitelson.org/ml2/ ==="
echo ""
