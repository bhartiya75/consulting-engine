# Deploying Consulting Engine on Mac Studio

Complete guide to deploying the Consulting Engine on your Mac Studio as a private cloud server.

## Prerequisites

- Mac Studio (M3 Ultra / M4 Max) with macOS
- Screen Sharing or SSH access from your MacBook
- Internet connection

## Step 1: Install Docker Desktop

1. Open Safari on the Mac Studio (via Screen Sharing)
2. Go to https://www.docker.com/products/docker-desktop/
3. Download Docker Desktop for Mac (Apple Silicon)
4. Install and open it
5. In Docker Desktop Settings > Resources, allocate:
   - CPUs: 8+ (you have plenty)
   - Memory: 32 GB (leaving room for the OS)
   - Disk: 200 GB (for models and data)

## Step 2: Get the Project Code

Open Terminal on the Mac Studio and clone this project:

```bash
# Create a directory for your projects
mkdir -p ~/projects
cd ~/projects

# Clone or copy the project files
# Option A: If using Git
git clone <your-repo-url> consulting-engine
cd consulting-engine

# Option B: Copy from Replit
# Download the project as a zip from Replit and extract it
```

## Step 3: Configure Environment

```bash
# Copy the environment template
cp .env.example .env

# Edit with your settings
nano .env
```

Fill in these values:
- `OPENAI_API_KEY` - Your OpenAI API key
- `DB_PASSWORD` - Choose a strong database password
- `SESSION_SECRET` - Generate with: `openssl rand -hex 32`
- `OPENCLAW_WEBHOOK_SECRET` - Choose a webhook secret

## Step 4: Deploy

```bash
# Make the deploy script executable
chmod +x deploy.sh

# Run it
./deploy.sh
```

This will:
1. Build the consulting platform
2. Start PostgreSQL database
3. Start Langflow for agent workflows
4. Start Ollama and download Llama model
5. Run database migrations

After completion:
- **Consulting Platform**: http://localhost:5000
- **Langflow UI**: http://localhost:7860
- **Ollama API**: http://localhost:11434

## Step 5: Set Up Remote Access (Cloudflare Tunnel)

This lets you access your consulting platform from your office or anywhere.

### 5a: Create a Cloudflare Account

1. Go to https://dash.cloudflare.com/sign-up
2. Create a free account

### 5b: Get a Domain (if you don't have one)

- Buy a domain from Cloudflare Registrar ($10-15/year)
- Or transfer an existing domain to Cloudflare

### 5c: Create a Tunnel

1. Go to Cloudflare Dashboard > Zero Trust > Networks > Tunnels
2. Click "Create a tunnel"
3. Choose "Cloudflared" connector
4. Name it "mac-studio" or similar
5. Copy the tunnel token

### 5d: Configure the Tunnel

In the Cloudflare dashboard, add these public hostnames:

| Subdomain | Domain | Service |
|-----------|--------|---------|
| consulting | yourdomain.com | http://app:5000 |
| langflow | yourdomain.com | http://langflow:7860 |

### 5e: Add the Token

```bash
# Edit your .env file
nano .env

# Add your tunnel token
CLOUDFLARE_TUNNEL_TOKEN=your-token-here
```

### 5f: Restart with Tunnel

```bash
docker compose up -d
```

Now you can access:
- `https://consulting.yourdomain.com` from anywhere
- `https://langflow.yourdomain.com` from anywhere

## Using Ollama (Local AI Models)

### Available Models

```bash
# List downloaded models
docker compose exec ollama ollama list

# Download Llama 3.1 70B (best quality, needs ~40GB RAM)
docker compose exec ollama ollama pull llama3.1:70b

# Download Llama 3.1 8B (lighter, faster)
docker compose exec ollama ollama pull llama3.1:8b

# Download DeepSeek (good for financial analysis)
docker compose exec ollama ollama pull deepseek-v2:16b

# Download Mistral (good all-rounder)
docker compose exec ollama ollama pull mistral:7b
```

### Test a Model

```bash
# Chat with a model
docker compose exec ollama ollama run llama3.1:8b "What are the key financial ratios to analyze?"
```

### Connect to Langflow

In the Langflow UI (http://localhost:7860 or https://langflow.yourdomain.com):

1. Create a new flow
2. Add an "Ollama" component
3. Set the base URL to: `http://ollama:11434`
4. Select your model (e.g., llama3.1:70b)
5. Connect it to your agent workflow

This replaces OpenAI calls with your local Llama model - zero API costs.

## Daily Management

### Start Everything
```bash
cd ~/projects/consulting-engine
docker compose start
```

### Stop Everything
```bash
docker compose stop
```

### View Logs
```bash
# All services
docker compose logs -f

# Just the app
docker compose logs -f app

# Just Langflow
docker compose logs -f langflow
```

### Update the App
```bash
# Pull latest code
git pull

# Rebuild and restart
docker compose up -d --build app
```

### Backup Database
```bash
# Export database
docker compose exec db pg_dump -U consulting consulting_engine > backup_$(date +%Y%m%d).sql

# Restore database
cat backup_20260206.sql | docker compose exec -T db psql -U consulting consulting_engine
```

## Auto-Start on Boot

To make everything start automatically when the Mac Studio boots:

1. Open **System Settings > General > Login Items**
2. Add **Docker Desktop** to login items

Docker Desktop will auto-start all containers marked with `restart: unless-stopped` (which all our services are).

## Troubleshooting

### Services won't start
```bash
# Check status
docker compose ps

# View error logs
docker compose logs --tail 50

# Restart everything
docker compose down && docker compose up -d
```

### Database connection issues
```bash
# Check if database is healthy
docker compose exec db pg_isready -U consulting

# Reset database (WARNING: deletes all data)
docker compose down -v
docker compose up -d
```

### Ollama out of memory
```bash
# Use a smaller model
docker compose exec ollama ollama pull llama3.1:8b

# Check memory usage
docker stats
```

### Port conflicts
If port 5000, 7860, or 11434 is already in use:
```bash
# Find what's using the port
lsof -i :5000

# Kill the process or change ports in docker-compose.yml
```
