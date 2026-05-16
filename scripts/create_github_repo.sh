#!/usr/bin/env bash
set -euo pipefail

if ! command -v gh > /dev/null; then
  echo "gh CLI is required. Install from https://cli.github.com/"
  exit 1
fi

REPO_NAME=${1:-ciphernode}
VISIBILITY=${2:-public}

echo "Creating GitHub repo: $REPO_NAME ($VISIBILITY)"
gh repo create "$REPO_NAME" --$VISIBILITY --source=. --remote=origin --push

echo "Done. Remember to keep config/firebase-service-account.json out of the repo."

echo "To add Firebase service account as GitHub secret (recommended):"
echo "  gh secret set FIREBASE_SERVICE_ACCOUNT --body '
  <paste the JSON contents here>
'"
