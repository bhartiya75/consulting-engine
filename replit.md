# Consulting & Trading Intelligence Platform

AI-powered multi-service platform combining **consulting diagnostics** and **trading intelligence**. Company-centric model: add a ticker, FMP data auto-fetches, then run consulting or trading analysis using local Llama (or OpenAI fallback).

## Overview

### Core Flow
1. Add a company (ticker) to watchlist
2. FMP financial data auto-fetches in background (28 concurrent API calls per ticker)
3. Select company on Analysis page → choose consulting or trading analysis type
4. AI (Ollama/OpenAI) analyzes comprehensive financial data and returns insights

### Consulting Intelligence
- Generates **hypotheses**, **value levers**, **risks**, **executive summaries**
- Uses company financial data as context for AI analysis

### Trading Intelligence
- Generates **buy/sell signals**, **price targets**, **risk assessment**
- Tracks AI-generated trading signals with entry/target/stop levels
- Interactive Brokers integration for order execution

## Project Architecture

### Frontend (React + Vite)
- `client/src/pages/` - Main application pages
  - `dashboard.tsx` - Overview with company stats, data status, recent analyses
  - `analysis.tsx` - Unified analysis page (select company, choose type, run AI analysis)
  - `tickers.tsx` - Watchlist management (add/remove tickers, auto-fetch data)
  - `trading-orders.tsx` - Trading signals and IBKR order tracking
  - `langflow.tsx` - Langflow agent workflow management
  - `openclaw.tsx` - OpenClaw messaging integration management
- `client/src/components/` - Reusable components
  - `app-sidebar.tsx` - Simplified sidebar: Dashboard, Analysis, Watchlist, Orders & Signals, Tools
  - `theme-toggle.tsx` - Dark/light mode toggle
  - `ui/` - shadcn/ui component library

### Backend (Express + TypeScript)
- `server/routes.ts` - API endpoints with Zod validation
- `server/storage.ts` - Database storage layer
- `server/services/fmp.ts` - Financial Modeling Prep API integration

### Database (PostgreSQL)
- `shared/schema.ts` - Drizzle ORM schema with:
  - `users` - User accounts
  - `tickers` - Stock tickers with company metadata and `dataStatus` (pending/fetching/ready/error)
  - `analyses` - AI analysis results (consulting or trading type, with question/result/confidence)
  - `financial_data` - Financial statements, metrics, ratios (JSONB)
  - `price_history` - Historical price data
  - `trading_signals` - AI-generated buy/sell/hold signals
  - `ibkr_orders` - Interactive Brokers order tracking
  - Legacy tables kept in DB: `projects`, `documents`, `runs`, `artifacts` (not used in active code)

## Key Features

1. **Company-Centric Model**: No separate "projects" - companies are the primary entity
2. **Auto Data Pipeline**: Adding a ticker auto-fetches FMP data (non-blocking background)
3. **Data Status Tracking**: Tickers show pending → fetching → ready/error status
4. **Unified Analysis**: Single page for both consulting and trading analysis
5. **AI Model Priority**: Ollama (local, free) → OpenAI (cloud, fallback)
6. **RAG Pattern**: Financial data fed as context to LLM for analysis
7. **Trading Signals**: AI-generated buy/sell signals with confidence scores
8. **IBKR Integration**: Order tracking and execution via Interactive Brokers

## Running the Application

```bash
npm run dev
```
Runs on port 5000.

## API Endpoints

### Tickers (Companies)
- `GET /api/tickers` - List all watchlist tickers
- `GET /api/tickers/search?q=` - Search FMP for tickers
- `GET /api/tickers/:id` - Get ticker details
- `POST /api/tickers` - Add ticker (auto-triggers FMP data fetch)
- `DELETE /api/tickers/:id` - Remove ticker

### Financial Data
- `POST /api/tickers/:id/pull-data` - Pull/refresh financial data from FMP
- `GET /api/tickers/:id/financials` - Get financial data (with optional ?type= filter)
- `GET /api/tickers/:id/prices` - Get price history
- `GET /api/tickers/:id/quote` - Get live quote from FMP

### Analyses
- `GET /api/analyses` - List all analyses (with optional ?tickerId= filter)
- `GET /api/analyses/:id` - Get single analysis
- `POST /api/analyses` - Run analysis { tickerId, analysisType, question }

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
- `OPENAI_API_KEY` - OpenAI API key (fallback when Ollama unavailable)
- `FMP_API_KEY` - Financial Modeling Prep API key
- `SESSION_SECRET` - Session encryption key

## Sidebar Navigation

- **Dashboard** - Overview with companies, stats, recent analyses
- **Analysis** - Run consulting or trading analysis on any company
- **Watchlist** - Add/remove companies, view data status
- **Orders & Signals** - Trading signals and IBKR orders
- **Agent Workflows** (Langflow)
- **OpenClaw Assistant**

## Langflow Integration

Langflow runs on port 7860 for visual AI workflow building and multi-agent orchestration.

### Langflow API
- `GET /api/langflow/health` - Check Langflow server status
- `GET /api/langflow/flows` - List available flows
- `POST /api/langflow/flows/:flowId/run` - Execute a specific flow

## OpenClaw Integration

Gateway on port 18789 for multi-platform messaging (Discord, Telegram, etc.).

### OpenClaw API
- `GET /api/openclaw/health` - Check gateway status
- `POST /api/openclaw/start` - Start gateway
- `POST /api/openclaw/stop` - Stop gateway
- `POST /api/openclaw/webhook` - Trigger analysis from messaging platforms

## Docker Deployment (Mac Studio)

- `Dockerfile` - Multi-stage build
- `docker-compose.yml` - All services with health checks
- `deploy.sh` - One-command deployment
- `manage.sh` - Management (status, logs, sync)
- Services: app (5000), db (5432), langflow (7860), ollama (11434), cloudflared

## FMP Data Pipeline (per ticker)

All data stored in `financial_data` table with `dataType` discriminator. Uses `/stable/` API base URL.

### Working Data Types (15 types + prices)
| dataType | Source Endpoint | Records |
|---|---|---|
| `income_statement` | `/income-statement` | 5 annual |
| `balance_sheet` | `/balance-sheet-statement` | 5 annual |
| `cash_flow` | `/cash-flow-statement` | 5 annual |
| `key_metrics` | `/key-metrics` | 5 annual |
| `ratios` | `/ratios` | 5 annual |
| `key_metrics_ttm` | `/key-metrics-ttm` | 1 TTM |
| `ratios_ttm` | `/ratios-ttm` | 1 TTM |
| `enterprise_values` | `/enterprise-values` | 5 annual |
| `owner_earnings` | `/owner-earnings` | 5 annual |
| `dcf` | `/discounted-cash-flow` | 1 current |
| `analyst_estimates` | `/analyst-estimates` | 5 annual |
| `esg_ratings` | `/esg-ratings` | ~30 years |
| `full_financial_statement` | `/financial-statement-full-as-reported` | 3 annual |
| `earnings_transcripts` | `/earning-call-transcript` | 2 recent quarters |
| `dividends` | `/dividends-company` | history |
| `price_history` | `/historical-price-eod/full` | ~251 days |

### Endpoints Ready (returning empty on current plan)
`company_rating`, `historical_rating`, `financial_score`, `price_target`, `analyst_recommendations`, `earnings_calendar`, `institutional_ownership`, `stock_news`, `press_releases`, `social_sentiment`, `sec_filings`

All fetch functions exist in `fmp.ts` with `fmpFetchSafe` wrapper (graceful empty fallback).

## Mac Studio Auto-Sync

Fully automated deployment pipeline: Replit -> GitHub -> Mac Studio

### Files
- `mac-studio-auto-sync.sh` - Sync script (git fetch, compare, pull, docker rebuild)
- `mac-studio-auto-sync.plist` - macOS LaunchDaemon (runs every 5 min)

### Setup (one-time on Mac Studio)
```bash
scp mac-studio-auto-sync.sh mac-studio:/opt/consulting-platform/
scp mac-studio-auto-sync.plist mac-studio:/Library/LaunchDaemons/com.consulting-platform.autosync.plist
ssh mac-studio "chmod +x /opt/consulting-platform/mac-studio-auto-sync.sh"
ssh mac-studio "sudo launchctl load /Library/LaunchDaemons/com.consulting-platform.autosync.plist"
```

## Recent Changes

- **Feb 2026**: Expanded FMP data pipeline from 6 to 28 endpoint calls per ticker
  - Added TTM metrics, enterprise values, DCF, owner earnings, analyst estimates
  - Added ESG ratings, as-reported financials, earnings transcripts, dividends
  - Refactored data storage with `storeAllFinancialData` helper (DRY)
  - Enhanced `buildTickerContext` with all new data types for richer AI analysis
  - Reused `buildTickerContext` in trading analysis route (eliminated duplicate code)
- **Feb 2026**: Mac Studio auto-sync (launchd/cron, zero manual intervention)
- **Feb 2026**: FMP API migrated from deprecated /api/v3/ to /stable/ endpoints
- **Feb 2026**: Simplified to company-centric architecture
  - Removed project/document/run/artifact routes (tables kept in DB)
  - Added `analyses` table for unified consulting + trading analysis
  - Added `dataStatus` field to tickers (pending/fetching/ready/error)
  - Auto-fetch FMP data when ticker is added
  - New Analysis page: select company, choose type, run AI analysis
  - Simplified sidebar: Dashboard, Analysis, Watchlist, Orders & Signals
  - Simplified Dashboard: shows companies with data status, not projects
- **Feb 2026**: Two-way sync: Replit ↔ GitHub ↔ Mac Studio
- **Feb 2026**: Docker deployment for Mac Studio private cloud
- **Feb 2026**: OpenClaw messaging platform integration
- **Feb 2026**: Langflow multi-agent integration

## User Preferences

- Company-centric model (not project-based)
- FMP as single data source (no Google Drive)
- Auto-fetch data pipeline
- Local Llama models (70B) to eliminate API costs, OpenAI fallback
- Professional aesthetic with dark mode support
