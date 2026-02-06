#!/bin/bash
# Mac Studio Auto-Sync Script
# Automatically pulls latest code from GitHub and redeploys
# Run this as a cron job or launchd service on your Mac Studio
#
# SETUP:
# 1. Copy this script to your Mac Studio: scp mac-studio-auto-sync.sh mac-studio:/opt/consulting-platform/
# 2. Make executable: chmod +x /opt/consulting-platform/mac-studio-auto-sync.sh
# 3. Add to crontab: crontab -e
#    */5 * * * * /opt/consulting-platform/mac-studio-auto-sync.sh >> /opt/consulting-platform/logs/auto-sync.log 2>&1
#
# This checks for updates every 5 minutes. Adjust the cron schedule as needed.

set -euo pipefail

PROJECT_DIR="${PROJECT_DIR:-/opt/consulting-platform}"
REPO_BRANCH="${REPO_BRANCH:-main}"
LOG_DIR="${PROJECT_DIR}/logs"
LOCK_FILE="/tmp/consulting-platform-sync.lock"
DOCKER_COMPOSE_FILE="${PROJECT_DIR}/docker-compose.yml"

mkdir -p "$LOG_DIR"

log() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1"
}

cleanup() {
  rm -f "$LOCK_FILE"
}
trap cleanup EXIT

if [ -f "$LOCK_FILE" ]; then
  LOCK_AGE=$(( $(date +%s) - $(stat -f %m "$LOCK_FILE" 2>/dev/null || stat -c %Y "$LOCK_FILE" 2>/dev/null) ))
  if [ "$LOCK_AGE" -gt 600 ]; then
    log "WARNING: Stale lock file detected (${LOCK_AGE}s old). Removing."
    rm -f "$LOCK_FILE"
  else
    log "Another sync is already running. Skipping."
    exit 0
  fi
fi

touch "$LOCK_FILE"

cd "$PROJECT_DIR"

if [ ! -d ".git" ]; then
  log "ERROR: Not a git repository: $PROJECT_DIR"
  exit 1
fi

git fetch origin "$REPO_BRANCH" --quiet 2>/dev/null

LOCAL_HASH=$(git rev-parse HEAD)
REMOTE_HASH=$(git rev-parse "origin/$REPO_BRANCH")

if [ "$LOCAL_HASH" = "$REMOTE_HASH" ]; then
  log "Already up to date. ($LOCAL_HASH)"
  exit 0
fi

log "Updates detected! Local: ${LOCAL_HASH:0:8} -> Remote: ${REMOTE_HASH:0:8}"

CHANGES=$(git log --oneline "${LOCAL_HASH}..${REMOTE_HASH}" 2>/dev/null || echo "Unable to list changes")
log "Changes:\n$CHANGES"

git pull origin "$REPO_BRANCH" --quiet
log "Code pulled successfully."

if [ -f "$DOCKER_COMPOSE_FILE" ]; then
  log "Rebuilding and restarting Docker services..."
  docker compose -f "$DOCKER_COMPOSE_FILE" build --quiet app
  docker compose -f "$DOCKER_COMPOSE_FILE" up -d app
  log "Docker services restarted."

  sleep 10
  if docker compose -f "$DOCKER_COMPOSE_FILE" ps app | grep -q "Up"; then
    log "App container is running. Deployment successful!"
  else
    log "WARNING: App container may not be running properly. Check logs."
    docker compose -f "$DOCKER_COMPOSE_FILE" logs --tail=20 app
  fi
else
  log "No docker-compose.yml found. Running npm install and restart..."
  npm install --production --quiet
  
  if command -v pm2 &>/dev/null; then
    pm2 restart consulting-platform 2>/dev/null || pm2 start npm --name consulting-platform -- run start
    log "PM2 process restarted."
  else
    log "WARNING: No process manager found. Please restart the app manually or install pm2."
  fi
fi

log "Sync complete. Now running: $(git rev-parse --short HEAD)"
log "---"
