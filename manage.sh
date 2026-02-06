#!/bin/bash

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

# Load env to check for tunnel token
[ -f .env ] && source .env
COMPOSE_PROFILES=""
if [ -n "$CLOUDFLARE_TUNNEL_TOKEN" ]; then
    COMPOSE_PROFILES="--profile tunnel"
fi

print_header() {
    echo ""
    echo -e "${BLUE}${BOLD}  Consulting Engine Manager${NC}"
    echo -e "${BLUE}──────────────────────────────${NC}"
}

check_service() {
    local name=$1
    local url=$2
    local container=$3

    local running=$(docker compose $COMPOSE_PROFILES ps --format "{{.State}}" $container 2>/dev/null)

    if [ "$running" = "running" ]; then
        if curl -sf "$url" &>/dev/null; then
            echo -e "  ${GREEN}●${NC} ${BOLD}$name${NC} - running ($url)"
        else
            echo -e "  ${YELLOW}●${NC} ${BOLD}$name${NC} - starting ($url)"
        fi
    else
        echo -e "  ${RED}●${NC} ${BOLD}$name${NC} - stopped"
    fi
}

cmd_status() {
    print_header
    echo ""
    echo -e "  ${BOLD}Services:${NC}"
    echo ""
    check_service "Consulting App" "http://localhost:3000" "app"
    check_service "Database" "http://localhost:5432" "db"
    check_service "Langflow" "http://localhost:7860" "langflow"
    check_service "Ollama" "http://localhost:11434" "ollama"

    local cf_running=$(docker compose $COMPOSE_PROFILES ps --format "{{.State}}" cloudflared 2>/dev/null)
    if [ "$cf_running" = "running" ]; then
        echo -e "  ${GREEN}●${NC} ${BOLD}Cloudflare Tunnel${NC} - connected"
    else
        echo -e "  ${YELLOW}●${NC} ${BOLD}Cloudflare Tunnel${NC} - not configured"
    fi

    echo ""
    echo -e "  ${BOLD}Resources:${NC}"
    echo ""
    docker stats --no-stream --format "  {{.Name}}: CPU {{.CPUPerc}}, Memory {{.MemUsage}}" 2>/dev/null | head -6
    echo ""
}

cmd_start() {
    echo "  Starting all services..."
    docker compose $COMPOSE_PROFILES up -d
    echo ""
    cmd_status
}

cmd_stop() {
    echo "  Stopping all services..."
    docker compose $COMPOSE_PROFILES stop
    echo -e "  ${GREEN}●${NC} All services stopped"
}

cmd_restart() {
    echo "  Restarting all services..."
    docker compose $COMPOSE_PROFILES restart
    echo ""
    sleep 5
    cmd_status
}

cmd_logs() {
    local service=${1:-""}
    if [ -n "$service" ]; then
        echo "  Showing logs for: $service (Ctrl+C to exit)"
        echo ""
        docker compose $COMPOSE_PROFILES logs -f --tail 100 "$service"
    else
        echo "  Showing all logs (Ctrl+C to exit)"
        echo ""
        docker compose $COMPOSE_PROFILES logs -f --tail 100
    fi
}

cmd_models() {
    print_header
    echo ""
    echo -e "  ${BOLD}Downloaded AI Models:${NC}"
    echo ""
    docker compose $COMPOSE_PROFILES exec -T ollama ollama list 2>/dev/null | while read line; do
        echo "  $line"
    done
    echo ""
    echo -e "  ${BOLD}Download more models:${NC}"
    echo ""
    echo "  ./manage.sh pull llama3.1:70b     Best quality (needs ~40GB RAM)"
    echo "  ./manage.sh pull llama3.1:8b      Good balance (needs ~5GB RAM)"
    echo "  ./manage.sh pull deepseek-v2:16b  Financial analysis"
    echo "  ./manage.sh pull mistral:7b       Fast general purpose"
    echo ""
}

cmd_pull() {
    local model=$1
    if [ -z "$model" ]; then
        echo -e "  ${RED}Please specify a model name${NC}"
        echo "  Example: ./manage.sh pull llama3.1:70b"
        exit 1
    fi
    echo "  Downloading $model..."
    echo "  This may take a while for larger models."
    echo ""
    docker compose $COMPOSE_PROFILES exec -T ollama ollama pull "$model"
    echo ""
    echo -e "  ${GREEN}●${NC} Model $model is ready"
}

cmd_backup() {
    local backup_file="backup_$(date +%Y%m%d_%H%M%S).sql"
    echo "  Creating database backup..."
    docker compose $COMPOSE_PROFILES exec -T db pg_dump -U consulting consulting_engine > "$backup_file"
    local size=$(du -h "$backup_file" | cut -f1)
    echo -e "  ${GREEN}●${NC} Backup saved: $backup_file ($size)"
}

cmd_restore() {
    local backup_file=$1
    if [ -z "$backup_file" ]; then
        echo -e "  ${RED}Please specify a backup file${NC}"
        echo "  Example: ./manage.sh restore backup_20260206.sql"
        echo ""
        echo "  Available backups:"
        ls -la backup_*.sql 2>/dev/null | while read line; do
            echo "    $line"
        done
        exit 1
    fi
    if [ ! -f "$backup_file" ]; then
        echo -e "  ${RED}File not found: $backup_file${NC}"
        exit 1
    fi
    echo -e "  ${YELLOW}WARNING: This will replace all current data!${NC}"
    read -p "  Continue? (y/N) " confirm
    if [ "$confirm" = "y" ] || [ "$confirm" = "Y" ]; then
        echo "  Restoring from $backup_file..."
        cat "$backup_file" | docker compose $COMPOSE_PROFILES exec -T db psql -U consulting consulting_engine
        echo -e "  ${GREEN}●${NC} Database restored from $backup_file"
    else
        echo "  Cancelled."
    fi
}

cmd_update() {
    echo "  Updating Consulting Engine..."
    echo ""
    echo "  Pulling latest code..."
    git pull 2>/dev/null || echo "  (Not a git repo - copy updated files manually)"
    echo ""
    echo "  Rebuilding app..."
    docker compose $COMPOSE_PROFILES up -d --build app
    echo ""
    echo "  Updating service images..."
    docker compose $COMPOSE_PROFILES pull langflow ollama
    docker compose $COMPOSE_PROFILES up -d
    echo ""
    echo -e "  ${GREEN}●${NC} Update complete"
    echo ""
    cmd_status
}

cmd_tunnel() {
    if [ -z "$1" ]; then
        echo -e "  ${BOLD}Cloudflare Tunnel Setup${NC}"
        echo ""
        echo "  1. Sign up at https://dash.cloudflare.com"
        echo "  2. Go to Zero Trust > Networks > Tunnels"
        echo "  3. Create a tunnel named 'mac-studio'"
        echo "  4. Copy the tunnel token"
        echo "  5. Run: ./manage.sh tunnel YOUR_TOKEN_HERE"
        echo ""
    else
        local token=$1
        if [[ "$OSTYPE" == "darwin"* ]]; then
            sed -i '' "s/CLOUDFLARE_TUNNEL_TOKEN=.*/CLOUDFLARE_TUNNEL_TOKEN=$token/" .env
        else
            sed -i "s/CLOUDFLARE_TUNNEL_TOKEN=.*/CLOUDFLARE_TUNNEL_TOKEN=$token/" .env
        fi
        echo "  Token saved to .env"
        echo "  Starting Cloudflare tunnel..."
        # Reload env to pick up the new token
        source .env
        docker compose --profile tunnel up -d cloudflared
        echo -e "  ${GREEN}●${NC} Tunnel connected! Configure your domains in the Cloudflare dashboard."
    fi
}

cmd_sync() {
    echo ""
    echo -e "  ${BOLD}${BLUE}Syncing Changes to GitHub${NC}"
    echo -e "  ${BLUE}──────────────────────────${NC}"
    echo ""

    if ! command -v git &>/dev/null; then
        echo -e "  ${RED}Git is not installed. Run: xcode-select --install${NC}"
        exit 1
    fi

    if ! git rev-parse --git-dir &>/dev/null 2>&1; then
        echo -e "  ${RED}Not a Git repository. Run: git init && git remote add origin https://github.com/bhartiya75/consulting-engine.git${NC}"
        exit 1
    fi

    echo -e "  ${BLUE}Pulling latest from GitHub first...${NC}"
    if ! git pull origin main --rebase 2>&1; then
        echo ""
        echo -e "  ${RED}Pull failed (possible merge conflict).${NC}"
        echo -e "  ${YELLOW}Fix conflicts, then run: git rebase --continue && ./manage.sh sync${NC}"
        exit 1
    fi

    CHANGES=$(git status --porcelain 2>/dev/null)
    if [ -z "$CHANGES" ]; then
        echo -e "  ${GREEN}No changes to sync. Everything is up to date.${NC}"
        return
    fi

    echo -e "  ${YELLOW}Changed files:${NC}"
    git status --short | while read line; do
        echo "    $line"
    done
    echo ""

    local MSG="${1:-Auto-sync from Cursor $(date '+%Y-%m-%d %H:%M')}"

    git add .
    echo -e "  ${BLUE}Committing...${NC}"
    git commit -m "$MSG"

    echo -e "  ${BLUE}Pushing to GitHub...${NC}"
    if git push origin main 2>&1; then
        echo ""
        echo -e "  ${GREEN}${BOLD}Sync complete!${NC}"
        echo -e "  ${GREEN}Changes will appear on Replit shortly.${NC}"
    else
        echo ""
        echo -e "  ${RED}Push failed. Try: git pull origin main --rebase${NC}"
        exit 1
    fi
}

cmd_autosync() {
    local action=${1:-"status"}
    case "$action" in
        on)
            echo -e "  ${BOLD}Setting up auto-sync...${NC}"
            chmod +x "$PROJECT_DIR/auto-update.sh"
            local cron_line="*/5 * * * * $PROJECT_DIR/auto-update.sh"
            (crontab -l 2>/dev/null | grep -v "auto-update.sh"; echo "$cron_line") | crontab -
            echo -e "  ${GREEN}●${NC} Auto-sync enabled (checks every 5 minutes)"
            echo "    View logs: cat auto-update.log"
            ;;
        off)
            (crontab -l 2>/dev/null | grep -v "auto-update.sh") | crontab -
            echo -e "  ${YELLOW}●${NC} Auto-sync disabled"
            ;;
        status)
            if crontab -l 2>/dev/null | grep -q "auto-update.sh"; then
                echo -e "  ${GREEN}●${NC} Auto-sync is ${GREEN}enabled${NC}"
            else
                echo -e "  ${YELLOW}●${NC} Auto-sync is ${YELLOW}disabled${NC}"
                echo "    Enable with: ./manage.sh autosync on"
            fi
            if [ -f "$PROJECT_DIR/auto-update.log" ]; then
                echo ""
                echo -e "  ${BOLD}Recent sync activity:${NC}"
                tail -5 "$PROJECT_DIR/auto-update.log" | while read line; do
                    echo "    $line"
                done
            fi
            ;;
        logs)
            if [ -f "$PROJECT_DIR/auto-update.log" ]; then
                echo -e "  ${BOLD}Auto-sync log:${NC}"
                echo ""
                tail -20 "$PROJECT_DIR/auto-update.log"
            else
                echo "  No sync log found yet."
            fi
            ;;
        *)
            echo -e "  ${RED}Unknown autosync action: $action${NC}"
            echo "  Usage: ./manage.sh autosync [on|off|status|logs]"
            ;;
    esac
}

cmd_help() {
    print_header
    echo ""
    echo -e "  ${BOLD}Usage:${NC} ./manage.sh <command>"
    echo ""
    echo -e "  ${BOLD}Service Commands:${NC}"
    echo "    status              Show status of all services"
    echo "    start               Start all services"
    echo "    stop                Stop all services"
    echo "    restart             Restart all services"
    echo "    logs [service]      View logs (app, db, langflow, ollama)"
    echo ""
    echo -e "  ${BOLD}AI Model Commands:${NC}"
    echo "    models              List downloaded AI models"
    echo "    pull <model>        Download a new model"
    echo ""
    echo -e "  ${BOLD}Data Commands:${NC}"
    echo "    backup              Backup the database"
    echo "    restore <file>      Restore database from backup"
    echo ""
    echo -e "  ${BOLD}Sync & Maintenance:${NC}"
    echo "    sync [message]      Push Cursor changes to GitHub (syncs everywhere)"
    echo "    autosync [on|off]   Enable/disable auto-sync with Replit"
    echo "    autosync status     Check auto-sync status"
    echo "    autosync logs       View sync logs"
    echo "    update              Manual update (pull + rebuild)"
    echo "    tunnel [token]      Setup Cloudflare Tunnel for remote access"
    echo ""
    echo -e "  ${BOLD}Examples:${NC}"
    echo "    ./manage.sh status"
    echo "    ./manage.sh sync                   Push Cursor changes to GitHub"
    echo "    ./manage.sh sync \"fixed login bug\" Push with custom message"
    echo "    ./manage.sh autosync on"
    echo "    ./manage.sh logs app"
    echo "    ./manage.sh pull llama3.1:70b"
    echo "    ./manage.sh backup"
    echo ""
}

# Main command router
case "${1:-help}" in
    status)     cmd_status ;;
    start)      cmd_start ;;
    stop)       cmd_stop ;;
    restart)    cmd_restart ;;
    logs)       cmd_logs "$2" ;;
    models)     cmd_models ;;
    pull)       cmd_pull "$2" ;;
    backup)     cmd_backup ;;
    restore)    cmd_restore "$2" ;;
    sync)       cmd_sync "$2" ;;
    update)     cmd_update ;;
    autosync)   cmd_autosync "$2" ;;
    tunnel)     cmd_tunnel "$2" ;;
    help|--help|-h) cmd_help ;;
    *)
        echo -e "  ${RED}Unknown command: $1${NC}"
        cmd_help
        exit 1
        ;;
esac
