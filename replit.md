# Consulting & Trading Intelligence Platform

AI-powered multi-service platform combining **consulting diagnostics** and **trading intelligence**. Company-centric model: add a ticker, FMP data auto-fetches, then run multi-agent trading analysis or consulting analysis using local Llama (or OpenAI fallback).

## Overview

### Core Flow
1. Add a company (ticker) to watchlist
2. FMP financial data auto-fetches in background (28 concurrent API calls per ticker)
3. Run multi-agent trading intelligence (deterministic feature engines + AI)
4. Or run consulting/trading analysis via LLM

### Multi-Agent Trading Intelligence (NEW)
Production-grade multi-agent architecture with layered design:

**Layer 0 - Data Pipeline:**
- Data Quality Agent: validates data completeness, detects outliers, produces health report, blocks bad data

**Layer 1 - Feature Engines (deterministic code, no LLM):**
- Technical Feature Engine: SMA 20/50/200, EMA, RSI, MACD, Bollinger Bands, ATR, support/resistance
- Fundamental Feature Engine: P/E, P/B, D/E, growth rates, margins, ROE, DCF gap, earnings quality
- Risk Feature Engine: volatility, drawdown, Sharpe/Sortino, VaR, position sizing
- Regime Engine: detects market regime (trending/ranging/high-vol) and adjusts agent weights

**Layer 2 - AI Intelligence:**
- Sentiment Agent: earnings transcript analysis, analyst estimate trends, ESG ratings

**Layer 3 - Decision & Control:**
- Signal Combiner (Orchestrator): regime-weighted ensemble with confidence adjustment
- Signals: BUY / SELL / HOLD / WATCH / NO_TRADE
- Guardrails: position limits, stop-loss validation, liquidity filters, R:R checks, drawdown breakers
- Audit logging for every decision

### Consulting Intelligence
- Generates **hypotheses**, **value levers**, **risks**, **executive summaries**
- Uses company financial data as context for AI analysis

## Project Architecture

### Frontend (React + Vite)
- `client/src/pages/` - Main application pages
  - `dashboard.tsx` - Overview with company stats, data status, recent analyses
  - `trading-intelligence.tsx` - Multi-agent analysis page (agent cards, regime, guardrails, audit trail)
  - `analysis.tsx` - Unified analysis page (select company, choose type, run AI analysis)
  - `tickers.tsx` - Watchlist management (add/remove tickers, auto-fetch data)
  - `trading-orders.tsx` - Trading signals and IBKR order tracking
  - `stock-screener.tsx` - Stock screener: scan universe, preset filters, ranked results with agent scores
  - `day-trading.tsx` - Day trading workflow: morning scan, ranked signals, order placement, exposure tracking
- `client/src/components/` - Reusable components
  - `app-sidebar.tsx` - Sidebar: Dashboard, Watchlist, Trading Intelligence, Stock Screener, Day Trading, Analysis, Orders & Signals
  - `theme-toggle.tsx` - Dark/light mode toggle
  - `ui/` - shadcn/ui component library

### Backend (Express + TypeScript)
- `server/routes.ts` - API endpoints with Zod validation
- `server/storage.ts` - Database storage layer
- `server/services/fmp.ts` - Financial Modeling Prep API integration
- `server/services/agents/` - Multi-agent trading engine
  - `types.ts` - Shared types for all agents
  - `data-quality.ts` - Layer 0: Data validation and health reports
  - `technical.ts` - Layer 1: Technical indicators (SMA, RSI, MACD, etc.)
  - `fundamental.ts` - Layer 1: Valuation & financial health scoring
  - `risk.ts` - Layer 1: Risk metrics and position sizing
  - `regime.ts` - Layer 1: Market regime detection
  - `sentiment.ts` - Layer 2: Sentiment analysis from transcripts/estimates
  - `guardrails.ts` - Hardcoded safety rules
  - `orchestrator.ts` - Layer 3: Combines all agents, produces final signal
- `server/services/screener.ts` - Stock screener pipeline: FMP universe fetch, concurrent lightweight analysis (3 parallel), deterministic scoring
- `server/services/ibkr.ts` - IBKR Client Portal Gateway API service (connects to Mac Studio gateway)

### Database (PostgreSQL)
- `shared/schema.ts` - Drizzle ORM schema with:
  - `users` - User accounts
  - `tickers` - Stock tickers with company metadata and `dataStatus` (pending/fetching/ready/error)
  - `analyses` - AI analysis results (consulting or trading type, with question/result/confidence)
  - `financial_data` - Financial statements, metrics, ratios (JSONB)
  - `price_history` - Historical price data
  - `trading_signals` - Multi-agent trading signals with agent outputs, guardrails, audit log (JSONB)
  - `ibkr_orders` - Interactive Brokers order tracking
  - `screener_runs` - Screener run history (filters, status, progress tracking)
  - `screener_results` - Per-stock screener results (signal, scores, agent summary, price levels)

## Key Features

1. **Multi-Agent Architecture**: 6 specialized agents (data quality, technical, fundamental, sentiment, risk, regime)
2. **Deterministic First**: Technical indicators, valuations, risk metrics calculated in code (no LLM needed)
3. **Regime-Aware Weighting**: Agent weights automatically adjust based on market conditions
4. **5 Signal States**: BUY, SELL, HOLD, WATCH, NO_TRADE (not just binary)
5. **Hardcoded Guardrails**: Position limits, stop-loss rules, liquidity filters, drawdown circuit breakers
6. **Full Audit Trail**: Every agent decision logged with timestamps
7. **Company-Centric Model**: Companies are the primary entity
8. **Auto Data Pipeline**: Adding a ticker auto-fetches FMP data (non-blocking background)
9. **AI Model Priority**: Ollama (local, free) → OpenAI (cloud, fallback)
10. **Stock Screener**: Scan universe via FMP, lightweight deterministic screening (no LLM), concurrency-controlled (3 parallel), ranked results with buy/sell recommendations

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

### Multi-Agent Trading Intelligence
- `POST /api/trading/multi-agent` - Run multi-agent analysis { tickerId }
  - Returns: full agent outputs, regime, guardrails, audit trail, final signal
- `GET /api/trading/signals` - List all signals
- `GET /api/trading/signals/:id` - Get single signal detail
- `GET /api/tickers/:id/signals` - List signals for ticker

### Analyses (LLM-based)
- `GET /api/analyses` - List all analyses
- `GET /api/analyses/:id` - Get single analysis
- `POST /api/analyses` - Run analysis { tickerId, analysisType, question }

### Stock Screener
- `POST /api/screener/run` - Start a screener run with filters { exchange, sector, marketCapMoreThan, limit, ... }
- `GET /api/screener/runs` - List all screener runs
- `GET /api/screener/runs/:id` - Get single screener run details
- `GET /api/screener/runs/:id/results` - Get results for a screener run
- `DELETE /api/screener/runs/:id` - Delete a screener run

### Day Trading
- `POST /api/day-trading/morning-scan` - Start morning scan with preset large cap filters
- `GET /api/day-trading/ibkr/status` - Check IBKR Client Portal Gateway connection status
- `POST /api/day-trading/place-order` - Place order (creates DB record + sends to IBKR if connected)
- `GET /api/day-trading/positions` - Get IBKR portfolio positions
- `POST /api/day-trading/cancel-order` - Cancel order by DB ID

### IBKR Orders
- `GET /api/trading/orders` - List all orders
- `POST /api/trading/orders` - Create order
- `PATCH /api/trading/orders/:id` - Update order status

## Environment Variables

Required:
- `DATABASE_URL` - PostgreSQL connection string (auto-configured)
- `FMP_API_KEY` - Financial Modeling Prep API key

Optional:
- `OPENAI_API_KEY` - OpenAI API key (fallback when Ollama unavailable)
- `SESSION_SECRET` - Session encryption key
- `OLLAMA_URL` - Ollama server URL (default: http://127.0.0.1:11434)
- `IBKR_GATEWAY_URL` - IBKR Client Portal Gateway URL (default: https://localhost:5001)
- `IBKR_ACCOUNT_ID` - IBKR account ID for order placement

## Sidebar Navigation

- **Dashboard** - Overview with companies, stats, recent analyses
- **Watchlist** - Add/remove companies, view data status
- **Trading Intelligence** - Multi-agent analysis with full breakdown
- **Stock Screener** - Scan universe of stocks for top buy/sell opportunities
- **Day Trading** - Pre-market morning scan, ranked signals, order placement, exposure tracking
- **Analysis** - Run consulting or trading analysis on any company
- **Orders & Signals** - Trading signals and IBKR orders

## Multi-Agent Architecture Detail

```
Ticker → [Data Quality Gate] → [Technical + Fundamental + Sentiment + Risk] (parallel)
                                           ↓
                              [Regime Engine] → adjusts weights
                                           ↓
                              [Signal Combiner] → weighted ensemble
                                           ↓
                              [Guardrails] → safety checks
                                           ↓
                              Final Signal (BUY/SELL/HOLD/WATCH/NO_TRADE)
                              + Entry/Target/Stop + Position Size + Audit Trail
```

### Guardrail Rules (Hardcoded)
- Max position size: 5% of portfolio
- Max stop distance: 15% from entry
- Min risk/reward ratio: 1.5:1
- Min average volume: 100,000
- Max annualized volatility: 80%
- Max drawdown limit: 50%
- Stop must be below entry for BUY, above for SELL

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

## Docker Deployment (Mac Studio)

- `Dockerfile` - Multi-stage build
- `docker-compose.yml` - All services with health checks
- `deploy.sh` - One-command deployment
- `manage.sh` - Management (status, logs, sync)
- Services: app (5000), db (5432), ollama (11434)

## Recent Changes

- **Feb 2026**: Multi-agent trading intelligence architecture
  - 6 specialized agents: data quality, technical, fundamental, sentiment, risk, regime
  - Deterministic feature engines (no LLM for indicators)
  - Regime-aware dynamic agent weights
  - 5 signal states: BUY/SELL/HOLD/WATCH/NO_TRADE
  - Hardcoded guardrails and safety rails
  - Full audit trail for every decision
  - New Trading Intelligence UI page with agent breakdown
  - Removed Langflow and OpenClaw pages (simplified sidebar)
- **Feb 2026**: Expanded FMP data pipeline from 6 to 28 endpoint calls per ticker
- **Feb 2026**: Mac Studio auto-sync (launchd/cron, zero manual intervention)
- **Feb 2026**: FMP API migrated from deprecated /api/v3/ to /stable/ endpoints
- **Feb 2026**: Simplified to company-centric architecture
- **Feb 2026**: Docker deployment for Mac Studio private cloud

## User Preferences

- Company-centric model (not project-based)
- FMP as single data source
- Auto-fetch data pipeline
- Local Llama models (70B) to eliminate API costs, OpenAI fallback
- Professional aesthetic with dark mode support
- Production-grade guardrails and audit trails
- Deterministic calculations first, LLM second
