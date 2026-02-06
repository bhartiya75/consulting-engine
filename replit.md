# Consulting & Trading Intelligence Platform

AI-powered multi-service platform combining **consulting diagnostics** and **trading intelligence**. Uses **Langflow multi-agent workflows** for consulting and **RAG-based financial analysis** with local Llama models for trading.

## Overview

This platform serves two intelligence modules:

### Consulting Intelligence
- Analyzes public data (annual reports, investor decks) in "pre-diagnostic" mode
- Generates **hypotheses**, **value levers**, **executive summaries**, **slide outlines**, and **evidence maps**
- Uses Langflow AI agents for multi-agent orchestration

### Trading Intelligence
- Pulls financial data (income statements, balance sheets, ratios, earnings, prices) via FMP API
- RAG pattern feeds financial data as context to local Llama models for analysis
- Tracks AI-generated trading signals with entry/target/stop levels
- Interactive Brokers integration for order execution

## Project Architecture

### Frontend (React + Vite)
- `client/src/pages/` - Main application pages
  - `dashboard.tsx` - Unified overview with consulting + trading stats
  - `projects-list.tsx` - Project listing with filters
  - `project-new.tsx` - Multi-step project creation wizard
  - `project-detail.tsx` - Project overview with documents, runs, artifacts
  - `artifact-viewer.tsx` - Comprehensive artifact viewing with tabs
  - `run-progress.tsx` - Real-time analysis progress tracking
  - `langflow.tsx` - Langflow agent workflow management
  - `openclaw.tsx` - OpenClaw messaging integration management
  - `trading-dashboard.tsx` - Trading Intelligence overview with AI analysis
  - `tickers.tsx` - Watchlist management (add/remove tickers, pull data)
  - `trading-orders.tsx` - Trading signals and IBKR order tracking
- `client/src/components/` - Reusable components
  - `app-sidebar.tsx` - Multi-service navigation sidebar (Consulting + Trading sections)
  - `theme-toggle.tsx` - Dark/light mode toggle
  - `ui/` - shadcn/ui component library

### Backend (Express + TypeScript)
- `server/routes.ts` - API endpoints with Zod validation
- `server/storage.ts` - Database storage layer
- `server/seed.ts` - Demo data seeding
- `server/services/google-drive.ts` - Google Drive integration
- `server/services/fmp.ts` - Financial Modeling Prep API integration

### Database (PostgreSQL)
- `shared/schema.ts` - Drizzle ORM schema with:
  - `users` - User accounts (multi-tenant ready)
  - `projects` - Client engagements with tenant isolation
  - `documents` - Uploaded/linked documents
  - `runs` - Analysis execution records
  - `artifacts` - Generated consulting artifacts
  - `tickers` - Stock tickers with company metadata
  - `financial_data` - Financial statements, metrics, ratios (JSONB)
  - `price_history` - Historical price data
  - `trading_signals` - AI-generated buy/sell/hold signals
  - `ibkr_orders` - Interactive Brokers order tracking

## Key Features

1. **Pre-Diagnostic Mode**: Analyzes publicly available data to generate preliminary hypotheses
2. **Human Review Workflow**: Mark artifacts as reviewed and client-ready
3. **Confidence Scoring**: Each hypothesis and value lever includes AI confidence levels
4. **Evidence Mapping**: Link insights to specific document sources and pages
5. **Multi-tenant Architecture**: Built with tenant_id for future scalability
6. **Financial Data Pipeline**: Pull comprehensive financial data via FMP API
7. **RAG Financial Analysis**: Feed financial data as context to LLM for analysis
8. **Trading Signals**: AI-generated buy/sell signals with confidence scores
9. **IBKR Integration**: Order tracking and execution via Interactive Brokers

## Running the Application

The application runs on port 5000 with:
```bash
npm run dev
```

## API Endpoints

### Projects
- `GET /api/projects` - List all projects
- `GET /api/projects/:id` - Get project details
- `POST /api/projects` - Create new project
- `PATCH /api/projects/:id` - Update project
- `DELETE /api/projects/:id` - Delete project

### Documents
- `GET /api/projects/:id/documents` - List project documents
- `POST /api/projects/:id/documents` - Add document
- `PATCH /api/documents/:id` - Update document
- `DELETE /api/documents/:id` - Delete document

### Runs (Analysis)
- `GET /api/projects/:id/runs` - List analysis runs
- `GET /api/runs/:id` - Get run status
- `POST /api/projects/:id/runs` - Start new analysis

### Artifacts
- `GET /api/projects/:id/artifacts` - List project artifacts
- `GET /api/artifacts/:id` - Get artifact details
- `GET /api/runs/:id/artifact` - Get artifact by run
- `PATCH /api/artifacts/:id` - Update artifact (human review)

### Tickers (Trading)
- `GET /api/tickers` - List all watchlist tickers
- `GET /api/tickers/search?q=` - Search FMP for tickers
- `GET /api/tickers/:id` - Get ticker details
- `POST /api/tickers` - Add ticker to watchlist
- `DELETE /api/tickers/:id` - Remove ticker

### Financial Data
- `POST /api/tickers/:id/pull-data` - Pull all financial data from FMP
- `GET /api/tickers/:id/financials` - Get financial data (with optional ?type= filter)
- `GET /api/tickers/:id/prices` - Get price history
- `GET /api/tickers/:id/quote` - Get live quote from FMP

### Trading Signals
- `GET /api/trading/signals` - List all signals
- `GET /api/tickers/:id/signals` - List signals for ticker
- `POST /api/trading/signals` - Create signal
- `POST /api/trading/analyze` - Run AI analysis on tickers

### IBKR Orders
- `GET /api/trading/orders` - List all orders
- `POST /api/trading/orders` - Create order
- `PATCH /api/trading/orders/:id` - Update order status

## Environment Variables

Required:
- `DATABASE_URL` - PostgreSQL connection string (auto-configured)
- `OPENAI_API_KEY` - User's OpenAI API key for AI analysis
- `FMP_API_KEY` - Financial Modeling Prep API key
- `SESSION_SECRET` - Session encryption key

## Langflow Integration

The platform uses Langflow for visual AI workflow building and multi-agent orchestration.

### Starting Langflow Server

```bash
python langflow_server.py
```

Langflow runs on port 7860 and provides a visual UI for building and managing agent flows.

### Multi-Agent Architecture

Agents communicate with each other in a coordinated workflow:

1. **Hypothesis Generator Agent** - Analyzes documents and generates business hypotheses
2. **Value Lever Identifier Agent** - Identifies value creation opportunities
3. **Evidence Mapper Agent** - Links insights to source documents
4. **Executive Synthesizer Agent** - Creates summaries and presentation outlines
5. **Orchestrator Agent** - Coordinates all agents and compiles final output

Agents use OpenAI API or local Ollama models (Llama) for reasoning.

### Langflow API Endpoints

- `GET /api/langflow/health` - Check Langflow server status
- `GET /api/langflow/flows` - List available flows
- `POST /api/langflow/flows/:flowId/run` - Execute a specific flow

### Flow Templates

Sample flow templates are available in the `flows/` directory for importing into Langflow.

## OpenClaw Integration

OpenClaw provides a personal AI assistant with multi-platform messaging support (Discord, Telegram, WhatsApp, Slack, and 50+ platforms).

### OpenClaw Gateway

The gateway runs on port 18789 and can be started/stopped from the OpenClaw management page at `/openclaw`.

### OpenClaw API Endpoints

- `GET /api/openclaw/health` - Check OpenClaw gateway status
- `POST /api/openclaw/start` - Start the OpenClaw gateway
- `POST /api/openclaw/stop` - Stop the OpenClaw gateway
- `POST /api/openclaw/webhook` - Trigger Langflow analysis from messaging platforms (requires X-Webhook-Secret header)

### Webhook Authentication

Set `OPENCLAW_WEBHOOK_SECRET` environment variable to secure the webhook endpoint. Include the secret in the `X-Webhook-Secret` header when calling the webhook.

### Allowed Flow IDs for Webhook

- `consulting-analysis` - Full consulting diagnostic
- `hypothesis-generator` - Generate hypotheses
- `value-lever-identifier` - Identify value levers
- `executive-synthesizer` - Create executive summaries

## Ollama Integration (Local LLMs)

The platform supports running local AI models via Ollama for zero-cost analysis.

### Ollama API Endpoints

- `GET /api/ollama/health` - Check Ollama status and list available models

### AI Model Priority

When running analysis, the system tries models in this order:
1. **Ollama (local)** - Free, private, no API costs
2. **OpenAI (cloud)** - Fallback when Ollama is unavailable

### Supported Models

- Llama 3.1 70B (recommended for Mac Studio with 96GB)
- Llama 3.1 8B (lighter alternative)
- DeepSeek, Mistral, and other Ollama-compatible models

## Docker Deployment

### Files

- `Dockerfile` - Multi-stage build for the Node.js app (includes curl for health checks)
- `docker-compose.yml` - Orchestrates all services with health checks and Docker profiles
- `.env.example` - Environment variable template with clear instructions
- `deploy.sh` - One-command deployment with auto secret generation and health verification
- `manage.sh` - Management script for daily operations (status, logs, models, backup)
- `DEPLOYMENT.md` - Step-by-step Mac Studio setup guide

### Services

- `app` - Consulting platform (port 5000)
- `db` - PostgreSQL database (port 5432)
- `langflow` - Langflow agent workflows (port 7860)
- `ollama` - Local LLM inference (port 11434)
- `cloudflared` - Cloudflare Tunnel for remote access (Docker profile: tunnel)

### Docker Mode

When `LANGFLOW_DOCKER_MODE=true` (set automatically in Docker), Langflow start/stop endpoints inform users that Langflow is managed by Docker Compose. Cloudflare Tunnel uses Docker profiles and only starts when `CLOUDFLARE_TUNNEL_TOKEN` is set.

## Recent Changes

- **Feb 2026**: Two-way sync between Replit, GitHub, and Mac Studio
  - GitHub repo: `bhartiya75/consulting-engine` as central sync hub
  - `./manage.sh sync` - Push Cursor edits to GitHub (syncs to Replit + Mac Studio)
  - `./manage.sh autosync on/off/status/logs` - Auto-pull from GitHub every 5 min
  - `auto-update.sh` script with Git-based auto-pull and Docker rebuild
  - `sync.sh` standalone script for quick push from Cursor
  - Flow: Cursor → `./manage.sh sync` → GitHub → auto-sync pulls to Mac Docker
  - Flow: Replit → push to GitHub → Mac Studio auto-sync pulls within 5 min
  - Safe stash/pop handling for local changes
  - Removed demo seed data and disabled seed script
- **Feb 2026**: Added Docker deployment for Mac Studio private cloud
  - Dockerfile and docker-compose.yml with all services
  - Ollama integration for local Llama models (zero API costs)
  - Cloudflare Tunnel for remote access
  - Deploy script and comprehensive deployment guide
- **Feb 2026**: Added OpenClaw messaging platform integration
- OpenClaw gateway for Discord/Telegram/WhatsApp/Slack connectivity
- Webhook endpoint for triggering Langflow analysis from messaging
- Authenticated webhook with X-Webhook-Secret header
- Flow ID validation for security
- **Feb 2026**: Added Langflow multi-agent integration
- Langflow server for visual AI workflow building
- Multi-agent architecture with specialist consulting agents
- Agent communication and orchestration
- Fallback to direct OpenAI when Langflow unavailable
- Database schema with projects, documents, runs, artifacts
- Full frontend with 8 pages and responsive design
- Human review workflow with confidence scoring
- Zod validation on all API write endpoints
- Tenant scoping for multi-tenant readiness

## User Preferences

- Use Langflow for AI agent workflows
- Agents can communicate with each other
- Use user's own OpenAI API key within agents
- Professional consulting aesthetic with clean typography
- Dark mode support throughout
