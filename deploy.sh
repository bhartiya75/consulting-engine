#!/bin/bash
set -e

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

print_header() {
    echo ""
    echo -e "${BLUE}${BOLD}============================================${NC}"
    echo -e "${BLUE}${BOLD}  Consulting Artifact Engine${NC}"
    echo -e "${BLUE}${BOLD}  Mac Studio Private Cloud Setup${NC}"
    echo -e "${BLUE}${BOLD}============================================${NC}"
    echo ""
}

print_step() {
    echo ""
    echo -e "${GREEN}${BOLD}[$1/6]${NC} ${BOLD}$2${NC}"
    echo -e "${GREEN}─────────────────────────────────────────${NC}"
}

print_success() {
    echo -e "  ${GREEN}✓${NC} $1"
}

print_warning() {
    echo -e "  ${YELLOW}!${NC} $1"
}

print_error() {
    echo -e "  ${RED}✗${NC} $1"
}

print_header

# ─────────────────────────────────────────
# STEP 1: Check Docker
# ─────────────────────────────────────────
print_step "1" "Checking Docker..."

if ! command -v docker &> /dev/null; then
    print_error "Docker is not installed."
    echo ""
    echo "  Please install Docker Desktop for Mac from:"
    echo "  ${BLUE}https://www.docker.com/products/docker-desktop/${NC}"
    echo ""
    echo "  After installing and starting Docker Desktop, run this script again."
    exit 1
fi

if ! docker info &> /dev/null 2>&1; then
    print_error "Docker is installed but not running."
    echo ""
    echo "  Please open Docker Desktop, wait for it to start, then run this script again."
    exit 1
fi

DOCKER_VERSION=$(docker version --format '{{.Server.Version}}' 2>/dev/null || echo "unknown")
print_success "Docker is running (version $DOCKER_VERSION)"

if command -v docker compose &> /dev/null; then
    print_success "Docker Compose is available"
else
    print_error "Docker Compose not found. Please update Docker Desktop."
    exit 1
fi

# ─────────────────────────────────────────
# STEP 2: Environment Configuration
# ─────────────────────────────────────────
print_step "2" "Setting up environment..."

if [ ! -f .env ]; then
    echo "  Creating .env file from template..."
    cp .env.example .env

    # Auto-generate secure secrets
    GENERATED_DB_PASS=$(openssl rand -hex 16 2>/dev/null || cat /dev/urandom | LC_ALL=C tr -dc 'a-zA-Z0-9' | head -c 32)
    GENERATED_SESSION=$(openssl rand -hex 32 2>/dev/null || cat /dev/urandom | LC_ALL=C tr -dc 'a-zA-Z0-9' | head -c 64)
    GENERATED_WEBHOOK=$(openssl rand -hex 16 2>/dev/null || cat /dev/urandom | LC_ALL=C tr -dc 'a-zA-Z0-9' | head -c 32)

    # Replace placeholder values with generated secrets
    if [[ "$OSTYPE" == "darwin"* ]]; then
        sed -i '' "s/change-this-to-a-strong-password/$GENERATED_DB_PASS/" .env
        sed -i '' "s/generate-a-random-string-here/$GENERATED_SESSION/" .env
        sed -i '' "s/OPENCLAW_WEBHOOK_SECRET=my-webhook-secret/OPENCLAW_WEBHOOK_SECRET=$GENERATED_WEBHOOK/" .env
    else
        sed -i "s/change-this-to-a-strong-password/$GENERATED_DB_PASS/" .env
        sed -i "s/generate-a-random-string-here/$GENERATED_SESSION/" .env
        sed -i "s/OPENCLAW_WEBHOOK_SECRET=my-webhook-secret/OPENCLAW_WEBHOOK_SECRET=$GENERATED_WEBHOOK/" .env
    fi

    print_success "Generated secure database password"
    print_success "Generated secure session secret"
    print_success "Generated secure webhook secret"
    echo ""
    print_warning "You need to add your FMP API key (required for financial data)."
    print_warning "OpenAI API key is optional (Ollama is used as primary AI)."
    echo ""
    echo "  Open the .env file and add your keys:"
    echo "  ${BOLD}nano .env${NC}"
    echo ""
    echo "  Required: FMP_API_KEY - get from https://financialmodelingprep.com/developer/docs/"
    echo "  Optional: OPENAI_API_KEY - get from https://platform.openai.com/api-keys"
    echo ""
    echo "  After adding your FMP key, run this script again."
    exit 0
fi

# Validate environment
source .env
ERRORS=0

if [ -z "$OPENAI_API_KEY" ] || [ "$OPENAI_API_KEY" = "sk-your-openai-key-here" ]; then
    print_warning "OPENAI_API_KEY is not set in .env (optional - Ollama used as primary)"
    echo "    Get your key from: https://platform.openai.com/api-keys"
else
    print_success "OpenAI API key configured"
fi

if [ -z "$FMP_API_KEY" ] || [ "$FMP_API_KEY" = "your-fmp-api-key-here" ]; then
    print_error "FMP_API_KEY is not set in .env"
    echo "    Get your key from: https://financialmodelingprep.com/developer/docs/"
    ERRORS=1
else
    print_success "FMP API key configured"
fi

if [ -z "$DB_PASSWORD" ] || [ "$DB_PASSWORD" = "change-this-to-a-strong-password" ]; then
    print_error "DB_PASSWORD is not set in .env"
    ERRORS=1
else
    print_success "Database password configured"
fi

if [ -z "$SESSION_SECRET" ] || [ "$SESSION_SECRET" = "generate-a-random-string-here" ]; then
    print_error "SESSION_SECRET is not set in .env"
    ERRORS=1
else
    print_success "Session secret configured"
fi

if [ -z "$OPENCLAW_WEBHOOK_SECRET" ] || [ "$OPENCLAW_WEBHOOK_SECRET" = "my-webhook-secret" ]; then
    print_error "OPENCLAW_WEBHOOK_SECRET is not set in .env"
    ERRORS=1
else
    print_success "Webhook secret configured"
fi

if [ -n "$CLOUDFLARE_TUNNEL_TOKEN" ]; then
    print_success "Cloudflare Tunnel token configured (remote access enabled)"
else
    print_warning "No Cloudflare Tunnel token (remote access disabled - local only)"
    echo "    You can add this later. See DEPLOYMENT.md for instructions."
fi

if [ "$ERRORS" = "1" ]; then
    echo ""
    echo "  Please fix the errors above in your .env file:"
    echo "  ${BOLD}nano .env${NC}"
    echo ""
    echo "  Then run this script again."
    exit 1
fi

# ─────────────────────────────────────────
# STEP 3: Build and Start Services
# ─────────────────────────────────────────
print_step "3" "Building and starting services..."

echo "  This may take 5-10 minutes on first run..."
echo ""

COMPOSE_PROFILES=""
if [ -n "$CLOUDFLARE_TUNNEL_TOKEN" ]; then
    COMPOSE_PROFILES="--profile tunnel"
fi

docker compose $COMPOSE_PROFILES up -d --build 2>&1 | while read line; do
    echo "  $line"
done

# ─────────────────────────────────────────
# STEP 4: Wait for Services
# ─────────────────────────────────────────
print_step "4" "Waiting for services to start..."

echo "  Waiting for database..."
RETRIES=30
until docker compose exec -T db pg_isready -U consulting -d consulting_engine &>/dev/null || [ $RETRIES -eq 0 ]; do
    RETRIES=$((RETRIES-1))
    sleep 2
done

if [ $RETRIES -eq 0 ]; then
    print_error "Database failed to start. Check logs: docker compose logs db"
    exit 1
fi
print_success "Database is ready"

echo "  Waiting for app..."
RETRIES=30
until curl -sf http://localhost:3000/api/tickers &>/dev/null || [ $RETRIES -eq 0 ]; do
    RETRIES=$((RETRIES-1))
    sleep 2
done

if [ $RETRIES -eq 0 ]; then
    print_warning "App may still be starting. Check: docker compose logs app"
else
    print_success "App is running"
fi

echo "  Checking Langflow..."
RETRIES=15
until curl -sf http://localhost:7860 &>/dev/null || [ $RETRIES -eq 0 ]; do
    RETRIES=$((RETRIES-1))
    sleep 3
done

if [ $RETRIES -eq 0 ]; then
    print_warning "Langflow is still starting (can take 1-2 minutes)"
else
    print_success "Langflow is ready"
fi

echo "  Checking Ollama..."
if curl -sf http://localhost:11434/api/tags &>/dev/null; then
    print_success "Ollama is running"
else
    print_warning "Ollama is still starting..."
fi

# ─────────────────────────────────────────
# STEP 5: Download AI Model
# ─────────────────────────────────────────
print_step "5" "Setting up local AI model..."

EXISTING_MODELS=$(docker compose exec -T ollama ollama list 2>/dev/null || echo "")
if echo "$EXISTING_MODELS" | grep -q "llama"; then
    print_success "Llama model already downloaded"
    echo "$EXISTING_MODELS" | grep "llama" | while read line; do
        echo "    $line"
    done
else
    echo "  Downloading Llama 3.1 8B (quick start model, ~4.7 GB)..."
    echo "  This will take a few minutes depending on your internet speed."
    echo ""
    docker compose exec -T ollama ollama pull llama3.1:8b 2>&1 | while read line; do
        echo "  $line"
    done

    if [ $? -eq 0 ]; then
        print_success "Llama 3.1 8B downloaded"
        echo ""
        print_warning "For best results on Mac Studio (96GB RAM), also download the 70B model:"
        echo "    ${BOLD}docker compose exec ollama ollama pull llama3.1:70b${NC}"
        echo "    (This is ~40 GB and takes longer, but gives much better results)"
    else
        print_warning "Model download had issues. You can try manually:"
        echo "    ${BOLD}docker compose exec ollama ollama pull llama3.1:8b${NC}"
    fi
fi

# ─────────────────────────────────────────
# STEP 6: Final Status
# ─────────────────────────────────────────
print_step "6" "Deployment complete!"

echo ""
echo -e "  ${BOLD}Your Services:${NC}"
echo ""
echo -e "  ${GREEN}Consulting Platform${NC}  http://localhost:3000"
echo -e "  ${GREEN}Langflow UI${NC}          http://localhost:7860"
echo -e "  ${GREEN}Ollama API${NC}           http://localhost:11434"

if [ -n "$CLOUDFLARE_TUNNEL_TOKEN" ]; then
    echo ""
    echo -e "  ${GREEN}Remote Access${NC}        Enabled via Cloudflare Tunnel"
    echo "                       Check your Cloudflare dashboard for the URL"
fi

echo ""
echo -e "  ${BOLD}Quick Commands:${NC}"
echo ""
echo "  ./manage.sh status     Check all services"
echo "  ./manage.sh logs       View live logs"
echo "  ./manage.sh restart    Restart everything"
echo "  ./manage.sh models     List AI models"
echo "  ./manage.sh backup     Backup database"
echo ""
echo -e "  ${BOLD}What's Next:${NC}"
echo ""
echo "  1. Open ${BLUE}http://localhost:3000${NC} in your browser"
echo "  2. Create a project and upload documents"
echo "  3. Run an analysis - it will use your local Llama model (free!)"
echo ""

if [ -z "$CLOUDFLARE_TUNNEL_TOKEN" ]; then
    echo -e "  ${BOLD}Want remote access?${NC}"
    echo "  See DEPLOYMENT.md for Cloudflare Tunnel setup (free)."
    echo ""
fi

echo -e "${BLUE}${BOLD}============================================${NC}"
echo -e "${BLUE}${BOLD}  Your private cloud is ready!${NC}"
echo -e "${BLUE}${BOLD}============================================${NC}"
echo ""
