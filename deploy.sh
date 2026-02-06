#!/bin/bash
set -e

echo "=========================================="
echo "  Consulting Engine - Mac Studio Deploy"
echo "=========================================="

# Check Docker is installed
if ! command -v docker &> /dev/null; then
    echo ""
    echo "Docker is not installed. Installing Docker Desktop..."
    echo ""
    echo "Please install Docker Desktop for Mac from:"
    echo "  https://www.docker.com/products/docker-desktop/"
    echo ""
    echo "After installing, run this script again."
    exit 1
fi

# Check Docker is running
if ! docker info &> /dev/null 2>&1; then
    echo ""
    echo "Docker is not running. Please start Docker Desktop and try again."
    exit 1
fi

echo ""
echo "Docker is ready."

# Check for .env file
if [ ! -f .env ]; then
    echo ""
    echo "No .env file found. Creating from template..."
    cp .env.example .env
    echo ""
    echo "IMPORTANT: Edit the .env file with your settings before continuing:"
    echo "  nano .env"
    echo ""
    echo "At minimum, set:"
    echo "  - OPENAI_API_KEY (your OpenAI key)"
    echo "  - DB_PASSWORD (a strong password)"
    echo "  - SESSION_SECRET (run: openssl rand -hex 32)"
    echo ""
    echo "After editing .env, run this script again."
    exit 1
fi

# Verify required variables
source .env
ERRORS=0

if [ -z "$OPENAI_API_KEY" ] || [ "$OPENAI_API_KEY" = "sk-your-openai-key-here" ]; then
    echo "ERROR: Please set your OPENAI_API_KEY in .env"
    ERRORS=1
fi

if [ -z "$DB_PASSWORD" ] || [ "$DB_PASSWORD" = "change-this-to-a-strong-password" ]; then
    echo "ERROR: Please set a strong DB_PASSWORD in .env"
    ERRORS=1
fi

if [ -z "$SESSION_SECRET" ] || [ "$SESSION_SECRET" = "generate-a-random-string-here" ]; then
    echo "ERROR: Please set SESSION_SECRET in .env (run: openssl rand -hex 32)"
    ERRORS=1
fi

if [ "$ERRORS" = "1" ]; then
    echo ""
    echo "Please fix the errors above in your .env file, then run this script again."
    exit 1
fi

echo ""
echo "Step 1: Building and starting all services..."
docker compose up -d --build

echo ""
echo "Step 2: Waiting for database to be ready..."
sleep 5

echo ""
echo "Step 3: Running database migrations..."
docker compose exec app npx drizzle-kit push 2>/dev/null || echo "Migrations will run on first start"

echo ""
echo "Step 4: Downloading Llama model for local AI (this may take a while)..."
docker compose exec ollama ollama pull llama3.1:70b 2>/dev/null || {
    echo "Llama 70B is large. Starting with a smaller model..."
    docker compose exec ollama ollama pull llama3.1:8b
    echo ""
    echo "Downloaded Llama 3.1 8B. To upgrade to 70B later, run:"
    echo "  docker compose exec ollama ollama pull llama3.1:70b"
}

echo ""
echo "=========================================="
echo "  All services are running!"
echo "=========================================="
echo ""
echo "  Consulting Platform: http://localhost:5000"
echo "  Langflow UI:         http://localhost:7860"
echo "  Ollama API:          http://localhost:11434"
echo ""
echo "  Useful commands:"
echo "    docker compose logs -f        # View all logs"
echo "    docker compose logs -f app    # View app logs"
echo "    docker compose stop           # Stop all services"
echo "    docker compose start          # Start all services"
echo "    docker compose down           # Stop and remove containers"
echo "    docker compose down -v        # Stop and delete all data"
echo ""
echo "  To set up remote access, see DEPLOYMENT.md"
echo ""
