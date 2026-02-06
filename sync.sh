#!/bin/bash

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

echo ""
echo -e "${BOLD}${BLUE}Syncing Changes to GitHub${NC}"
echo -e "${BLUE}──────────────────────────${NC}"
echo ""

if ! command -v git &>/dev/null; then
    echo -e "${RED}Git is not installed. Run: xcode-select --install${NC}"
    exit 1
fi

if ! git rev-parse --git-dir &>/dev/null 2>&1; then
    echo -e "${RED}Not a Git repository. Run: git init && git remote add origin https://github.com/bhartiya75/consulting-engine.git${NC}"
    exit 1
fi

echo -e "${BLUE}Pulling latest from GitHub first...${NC}"
if ! git pull origin main --rebase 2>&1; then
    echo ""
    echo -e "${RED}Pull failed (possible merge conflict).${NC}"
    echo -e "${YELLOW}Fix conflicts, then run: git rebase --continue && ./sync.sh${NC}"
    exit 1
fi

CHANGES=$(git status --porcelain 2>/dev/null)
if [ -z "$CHANGES" ]; then
    echo -e "${GREEN}No changes to sync. Everything is up to date.${NC}"
    exit 0
fi

echo -e "${YELLOW}Changed files:${NC}"
git status --short
echo ""

MSG="${1:-Auto-sync from Cursor $(date '+%Y-%m-%d %H:%M')}"

git add .
echo -e "${BLUE}Committing...${NC}"
git commit -m "$MSG"

echo -e "${BLUE}Pushing to GitHub...${NC}"
if git push origin main 2>&1; then
    echo ""
    echo -e "${GREEN}${BOLD}Sync complete!${NC}"
    echo -e "${GREEN}Changes will appear on Replit and Mac Studio within 5 minutes.${NC}"
else
    echo ""
    echo -e "${RED}Push failed. Try: git pull origin main --rebase${NC}"
    exit 1
fi
