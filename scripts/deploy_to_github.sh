#!/usr/bin/env bash
set -euo pipefail

# deploy_to_github.sh
# Usage: ./scripts/deploy_to_github.sh <github-repo-name> [public|private]

REPO_NAME=${1:-ciphernode}
VISIBILITY=${2:-public}

ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)
echo "Repo root: $ROOT_DIR"

if ! command -v git >/dev/null 2>&1; then
  echo "git is required; please install git and try again." >&2
  exit 1
fi
if ! command -v gh >/dev/null 2>&1; then
  echo "gh (GitHub CLI) is required; install from https://cli.github.com/" >&2
  exit 1
fi

cd "$ROOT_DIR"

if [ ! -d .git ]; then
  echo "Initializing git repository"
  git init
fi

git add --all
git commit -m "Prepare repo for open-source publish" || echo "No changes to commit"

echo "Creating GitHub repo '$REPO_NAME' with visibility '$VISIBILITY' (if it doesn't exist)"
gh repo create "$REPO_NAME" --$VISIBILITY --source=. --remote=origin --push || echo "gh repo create returned non-zero (it may already exist)"

# Ensure service account exists locally
SA_PATH="$ROOT_DIR/config/firebase-service-account.json"
if [ -f "$SA_PATH" ]; then
  echo "Setting FIREBASE_SERVICE_ACCOUNT secret in GitHub from $SA_PATH"
  gh secret set FIREBASE_SERVICE_ACCOUNT --body-file "$SA_PATH"
else
  echo "Warning: $SA_PATH not found. You must add the Firebase service account manually as a GitHub secret named FIREBASE_SERVICE_ACCOUNT." >&2
fi

echo "Deployment steps complete. Verify the repository on GitHub and that Actions run on push." 
