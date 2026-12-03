#!/bin/bash
# Daily Prophet → GitHub Pages (your personal github.com account). Double-click, or run in Terminal.
set -e
cd "$(dirname "$0")"
read -rp "Your github.com username [ankita89s]: " GH_USER; GH_USER=${GH_USER:-ankita89s}
read -rp "Repository name [dailyprophet]: " REPO; REPO=${REPO:-dailyprophet}
# Personal, private-by-default commit email for this repo only (keeps your work email off GitHub).
git config user.email "${GH_USER}@users.noreply.github.com"
git config user.name "${GH_USER}"
git add -A
git diff --cached --quiet || git commit -m "Daily Prophet website, Android shell and docs"
git branch -M main
if ! git remote get-url github >/dev/null 2>&1; then
  git remote add github "https://github.com/${GH_USER}/${REPO}.git"
fi
echo
echo "1) Create an EMPTY public repo named '${REPO}' at https://github.com/new (no README), then press Return."
read -r
git push -u github main
echo
echo "2) In the repo: Settings → Pages → Source: 'GitHub Actions'. The site will be at:"
echo "   https://${GH_USER}.github.io/${REPO}/"
echo "3) Add  https://${GH_USER}.github.io  to your Web OAuth client's Authorized JavaScript origins."
