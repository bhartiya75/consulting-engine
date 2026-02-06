#!/bin/bash

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

LOG_FILE="$PROJECT_DIR/auto-update.log"
LOCK_FILE="$PROJECT_DIR/.auto-update.lock"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

if [ -f "$LOCK_FILE" ]; then
    LOCK_AGE=$(( $(date +%s) - $(stat -f %m "$LOCK_FILE" 2>/dev/null || stat -c %Y "$LOCK_FILE" 2>/dev/null) ))
    if [ "$LOCK_AGE" -gt 600 ]; then
        log "Removing stale lock file (age: ${LOCK_AGE}s)"
        rm -f "$LOCK_FILE"
    else
        log "Another update is running (lock age: ${LOCK_AGE}s). Skipping."
        exit 0
    fi
fi

trap "rm -f $LOCK_FILE" EXIT
touch "$LOCK_FILE"

[ -f .env ] && source .env
COMPOSE_PROFILES=""
if [ -n "$CLOUDFLARE_TUNNEL_TOKEN" ]; then
    COMPOSE_PROFILES="--profile tunnel"
fi

REPLIT_REPO_URL="${REPLIT_REPO_URL:-}"

if [ -d .git ]; then
    log "Checking for updates via Git..."

    git fetch origin 2>/dev/null
    LOCAL=$(git rev-parse HEAD 2>/dev/null)
    REMOTE=$(git rev-parse origin/main 2>/dev/null || git rev-parse origin/master 2>/dev/null)

    if [ "$LOCAL" = "$REMOTE" ]; then
        log "Already up to date ($LOCAL)"
        exit 0
    fi

    log "Update found: $LOCAL -> $REMOTE"

    DIRTY=$(git status --porcelain 2>/dev/null)
    STASHED=false
    if [ -n "$DIRTY" ]; then
        log "Working tree has local changes, stashing..."
        if git stash push -m "auto-update-$(date +%s)" 2>/dev/null; then
            STASHED=true
        else
            log "WARNING: Could not stash local changes, attempting pull anyway"
        fi
    fi

    git pull --ff-only origin main 2>/dev/null || git pull --ff-only origin master 2>/dev/null
    PULL_RESULT=$?

    if [ "$STASHED" = true ]; then
        if ! git stash pop 2>/dev/null; then
            log "WARNING: Stash pop had conflicts. Local changes saved in git stash. Run 'git stash list' to see them."
        fi
    fi

    if [ $PULL_RESULT -ne 0 ]; then
        log "ERROR: Git pull failed (possible merge conflict). Manual intervention needed."
        exit 1
    fi

elif [ -n "$REPLIT_REPO_URL" ]; then
    log "Checking for updates via Replit download..."

    TEMP_DIR=$(mktemp -d)
    curl -sL "$REPLIT_REPO_URL" -o "$TEMP_DIR/repo.zip" 2>/dev/null

    if [ $? -ne 0 ] || [ ! -s "$TEMP_DIR/repo.zip" ]; then
        log "ERROR: Failed to download from Replit"
        rm -rf "$TEMP_DIR"
        exit 1
    fi

    CURRENT_HASH=$(find . -name "*.ts" -o -name "*.tsx" -o -name "*.css" | sort | xargs cat 2>/dev/null | md5sum | cut -d' ' -f1)

    unzip -qo "$TEMP_DIR/repo.zip" -d "$TEMP_DIR/extracted" 2>/dev/null
    SRC_DIR=$(find "$TEMP_DIR/extracted" -name "package.json" -maxdepth 2 | head -1 | xargs dirname 2>/dev/null)

    if [ -z "$SRC_DIR" ]; then
        log "ERROR: Could not find project in downloaded archive"
        rm -rf "$TEMP_DIR"
        exit 1
    fi

    NEW_HASH=$(find "$SRC_DIR" -name "*.ts" -o -name "*.tsx" -o -name "*.css" | sort | xargs cat 2>/dev/null | md5sum | cut -d' ' -f1)

    if [ "$CURRENT_HASH" = "$NEW_HASH" ]; then
        log "Already up to date"
        rm -rf "$TEMP_DIR"
        exit 0
    fi

    log "Update found, syncing files..."
    rsync -a --exclude='.env' --exclude='node_modules' --exclude='.git' --exclude='*.log' --exclude='backup_*.sql' "$SRC_DIR/" "$PROJECT_DIR/"
    rm -rf "$TEMP_DIR"

else
    log "ERROR: No update source configured. Set up Git or REPLIT_REPO_URL in .env"
    exit 1
fi

log "Rebuilding Docker containers..."
docker compose $COMPOSE_PROFILES up -d --build app 2>&1 | while read line; do
    log "  $line"
done

RETRIES=30
until curl -sf http://localhost:3000/api/projects &>/dev/null || [ $RETRIES -eq 0 ]; do
    RETRIES=$((RETRIES-1))
    sleep 2
done

if [ $RETRIES -eq 0 ]; then
    log "WARNING: App may still be starting after rebuild"
else
    log "App is running after update"
fi

if [ "$(wc -l < "$LOG_FILE" 2>/dev/null)" -gt 1000 ]; then
    tail -500 "$LOG_FILE" > "$LOG_FILE.tmp"
    mv "$LOG_FILE.tmp" "$LOG_FILE"
fi

log "Update complete"
