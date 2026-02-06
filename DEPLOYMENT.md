# Deploying on Mac Studio

Your Mac Studio becomes a private cloud server running the Consulting Artifact Engine with local AI models - no API costs for analysis.

## What You Get

- **Consulting Platform** at http://localhost:3000
- **Langflow AI Workflows** at http://localhost:7860
- **Local Llama AI Models** via Ollama (free, private)
- **Remote Access** via Cloudflare Tunnel (optional, free)
- **Automatic Backups** and easy management

## Quick Start (3 Steps)

### Step 1: Install Docker Desktop

1. Download from https://www.docker.com/products/docker-desktop/
2. Choose **Mac with Apple chip**
3. Install and open Docker Desktop
4. In Docker Settings > Resources, set:
   - Memory: **32 GB** (leave room for the OS and Ollama)
   - Disk: **200 GB** (for AI models and data)
   - CPUs: **8+**

### Step 2: Download the Project

Download the project zip from Replit and extract it:

```bash
mkdir -p ~/projects
cd ~/projects
# Unzip the downloaded file here
unzip consulting-engine.zip -d consulting-engine
cd consulting-engine
```

### Step 3: Deploy

```bash
chmod +x deploy.sh manage.sh
./deploy.sh
```

The script will:
1. Check Docker is running
2. Create a `.env` file with auto-generated secure passwords
3. Ask you to add your OpenAI API key (just one thing to edit)
4. Build and start all 4 services
5. Download the Llama AI model
6. Show you the URLs when everything is ready

## Managing Your Server

After deployment, use the management script for daily operations:

```bash
# Check if everything is running
./manage.sh status

# View live logs
./manage.sh logs
./manage.sh logs app          # Just the app
./manage.sh logs langflow     # Just Langflow

# Start / Stop / Restart
./manage.sh start
./manage.sh stop
./manage.sh restart

# AI Models
./manage.sh models            # List downloaded models
./manage.sh pull llama3.1:70b # Download the big model (recommended)
./manage.sh pull mistral:7b   # Download Mistral

# Database
./manage.sh backup            # Create a backup
./manage.sh restore backup_20260206_120000.sql

# Update the app
./manage.sh update
```

## AI Models

Your Mac Studio with 96GB RAM can run powerful local AI models:

| Model | Size | RAM Needed | Best For |
|-------|------|-----------|----------|
| Llama 3.1 8B | 4.7 GB | ~5 GB | Quick start, testing |
| Llama 3.1 70B | 40 GB | ~45 GB | Best quality analysis |
| DeepSeek V2 16B | 9 GB | ~12 GB | Financial analysis |
| Mistral 7B | 4.1 GB | ~5 GB | Fast general purpose |

The deploy script downloads Llama 3.1 8B by default. For best results, also download the 70B model:

```bash
./manage.sh pull llama3.1:70b
```

**How AI model selection works:**
1. System first tries your local Llama model (free)
2. If unavailable, falls back to OpenAI (uses your API key)

## Remote Access (Cloudflare Tunnel)

Access your platform from anywhere - free, no port forwarding needed.

### Setup

1. Create a free account at https://dash.cloudflare.com
2. Add a domain (buy one from Cloudflare for ~$10/year, or transfer existing)
3. Go to **Zero Trust > Networks > Tunnels**
4. Click **Create a tunnel** > choose **Cloudflared**
5. Name it `mac-studio`
6. Copy the tunnel token

### Connect

```bash
./manage.sh tunnel YOUR_TOKEN_HERE
```

### Configure Domains

In the Cloudflare Tunnel dashboard, add public hostnames:

| Subdomain | Domain | Service |
|-----------|--------|---------|
| consulting | yourdomain.com | http://app:5000 |
| langflow | yourdomain.com | http://langflow:7860 |

Now access from anywhere:
- `https://consulting.yourdomain.com`
- `https://langflow.yourdomain.com`

## Auto-Start on Boot

Make everything start automatically when your Mac Studio powers on:

1. Open **System Settings > General > Login Items**
2. Add **Docker Desktop** to login items

Docker Desktop will auto-start all services (they're configured with `restart: unless-stopped`).

## Troubleshooting

### Services won't start
```bash
./manage.sh status          # Check what's running
./manage.sh logs            # View error logs
./manage.sh restart         # Try restarting
```

### Database connection issues
```bash
docker compose exec db pg_isready -U consulting
# If it fails, restart the database:
docker compose restart db
```

### Ollama out of memory
```bash
# Use a smaller model
./manage.sh pull llama3.1:8b

# Check memory usage
docker stats
```

### Port conflicts
```bash
# Find what's using port 3000
lsof -i :3000

# Kill the process or change the port in docker-compose.yml
```

### Reset everything (WARNING: deletes all data)
```bash
docker compose down -v
./deploy.sh
```

## Architecture

```
Mac Studio
├── Docker Desktop
│   ├── app (Consulting Platform - port 3000)
│   ├── db (PostgreSQL Database - port 5432)
│   ├── langflow (AI Workflow Builder - port 7860)
│   ├── ollama (Local AI Models - port 11434)
│   └── cloudflared (Tunnel - optional)
│
├── Volumes (persistent data)
│   ├── pgdata (database)
│   ├── langflow_data (workflow configs)
│   └── ollama_data (AI models)
│
└── .env (your configuration)
```
