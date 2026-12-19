#!/bin/bash
# Stage everything, commit, and push to the branch you are currently on.
#
#   ./quickpush.sh "Add login endpoint"   # with a message
#   ./quickpush.sh                        # timestamped message

set -e # stop on the first error

BRANCH=$(git branch --show-current)

if [ -z "$BRANCH" ]; then
  echo "❌ Not on a branch (detached HEAD). Switch to a branch first."
  exit 1
fi

# main only changes through pull requests.
if [ "$BRANCH" = "main" ]; then
  echo "❌ You are on main. Switch to a feature branch before pushing."
  exit 1
fi

MSG=${1:-"update: $(date '+%Y-%m-%d %H:%M')"}

git add -A

if git diff --cached --quiet; then
  echo "ℹ️  Nothing new to commit. Pushing existing commits on $BRANCH."
  MSG="(no new commit)"
else
  git commit -m "$MSG"
fi

# -u links the local branch to origin the first time, so new branches work too.
git push -u origin "$BRANCH"

echo "✅ Pushed to $BRANCH: $MSG"
