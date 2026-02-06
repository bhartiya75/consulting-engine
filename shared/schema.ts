import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, serial, integer, timestamp, jsonb, boolean, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table for authentication
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Chat models for AI integrations (required by chat storage)
export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

// Projects - each consulting engagement
export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  tenantId: varchar("tenant_id").default("default").notNull(),
  name: text("name").notNull(),
  clientName: text("client_name").notNull(),
  industry: text("industry"),
  description: text("description"),
  mode: text("mode").notNull().default("pre"), // "pre" = public data pre-diagnostic, "deep" = private data deep diagnostic
  status: text("status").notNull().default("draft"), // draft, intake, analyzing, review, complete
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const projectsRelations = relations(projects, ({ many }) => ({
  documents: many(documents),
  runs: many(runs),
}));

// Documents - files attached to projects (from Google Drive)
export const documents = pgTable("documents", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  mimeType: text("mime_type"),
  driveFileId: text("drive_file_id"),
  driveWebViewLink: text("drive_web_view_link"),
  size: integer("size"),
  content: text("content"), // extracted text content
  status: text("status").notNull().default("pending"), // pending, processing, ready, error
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const documentsRelations = relations(documents, ({ one }) => ({
  project: one(projects, {
    fields: [documents.projectId],
    references: [projects.id],
  }),
}));

// Runs - each analysis run for a project
export const runs = pgTable("runs", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  mode: text("mode").notNull(), // "pre" or "deep"
  status: text("status").notNull().default("pending"), // pending, running, completed, failed
  progress: integer("progress").default(0),
  progressMessage: text("progress_message"),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const runsRelations = relations(runs, ({ one, many }) => ({
  project: one(projects, {
    fields: [runs.projectId],
    references: [projects.id],
  }),
  artifacts: many(artifacts),
}));

// Artifacts - the output of analysis runs
export const artifacts = pgTable("artifacts", {
  id: serial("id").primaryKey(),
  runId: integer("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  
  // Core artifact content as structured JSON
  executiveSummary: text("executive_summary"),
  hypotheses: jsonb("hypotheses").$type<Hypothesis[]>().default([]),
  valueLevers: jsonb("value_levers").$type<ValueLever[]>().default([]),
  roadmap: jsonb("roadmap").$type<RoadmapItem[]>().default([]),
  risks: jsonb("risks").$type<Risk[]>().default([]),
  assumptions: jsonb("assumptions").$type<Assumption[]>().default([]),
  evidenceMap: jsonb("evidence_map").$type<Evidence[]>().default([]),
  slideOutline: jsonb("slide_outline").$type<SlideOutline[]>().default([]),
  
  // Metadata
  overallConfidence: integer("overall_confidence").default(0), // 0-100
  humanReviewed: boolean("human_reviewed").default(false),
  clientReady: boolean("client_ready").default(false),
  reviewNotes: text("review_notes"),
  
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const artifactsRelations = relations(artifacts, ({ one }) => ({
  run: one(runs, {
    fields: [artifacts.runId],
    references: [runs.id],
  }),
  project: one(projects, {
    fields: [artifacts.projectId],
    references: [projects.id],
  }),
}));

// Type definitions for artifact JSON fields
export interface Hypothesis {
  id: string;
  statement: string;
  category: string;
  confidence: number; // 0-100
  evidence: string[];
  assumptions: string[];
}

export interface ValueLever {
  id: string;
  name: string;
  category: string;
  potentialImpact: string;
  impactRange: { low: number; high: number };
  timeToValue: string;
  complexity: "low" | "medium" | "high";
  confidence: number;
  evidence: string[];
}

export interface RoadmapItem {
  id: string;
  phase: number;
  title: string;
  description: string;
  duration: string;
  dependencies: string[];
  deliverables: string[];
}

export interface Risk {
  id: string;
  description: string;
  category: string;
  likelihood: "low" | "medium" | "high";
  impact: "low" | "medium" | "high";
  mitigation: string;
}

export interface Assumption {
  id: string;
  statement: string;
  category: string;
  validated: boolean;
  validationMethod: string;
  source: string;
}

export interface Evidence {
  id: string;
  source: string;
  documentId?: number;
  excerpt: string;
  page?: number;
  relevance: string;
  linkedHypotheses: string[];
  linkedLevers: string[];
}

export interface SlideOutline {
  slideNumber: number;
  title: string;
  keyPoints: string[];
  visualSuggestion: string;
}

// ─────────────────────────────────────────
// FINANCIAL DATA & TRADING INTELLIGENCE
// ─────────────────────────────────────────

export const tickers = pgTable("tickers", {
  id: serial("id").primaryKey(),
  symbol: varchar("symbol", { length: 20 }).notNull().unique(),
  companyName: text("company_name"),
  exchange: text("exchange"),
  sector: text("sector"),
  industry: text("industry"),
  marketCap: real("market_cap"),
  price: real("price"),
  changesPercentage: real("changes_percentage"),
  isActive: boolean("is_active").default(true).notNull(),
  dataStatus: text("data_status").notNull().default("pending"),
  lastDataPull: timestamp("last_data_pull"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const analyses = pgTable("analyses", {
  id: serial("id").primaryKey(),
  tickerId: integer("ticker_id").notNull().references(() => tickers.id, { onDelete: "cascade" }),
  analysisType: text("analysis_type").notNull(),
  question: text("question"),
  result: text("result"),
  status: text("status").notNull().default("pending"),
  confidence: integer("confidence"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const tickersRelations = relations(tickers, ({ many }) => ({
  financialData: many(financialData),
  priceHistory: many(priceHistory),
  tradingSignals: many(tradingSignals),
  analyses: many(analyses),
}));

export const analysesRelations = relations(analyses, ({ one }) => ({
  ticker: one(tickers, {
    fields: [analyses.tickerId],
    references: [tickers.id],
  }),
}));

export const financialData = pgTable("financial_data", {
  id: serial("id").primaryKey(),
  tickerId: integer("ticker_id").notNull().references(() => tickers.id, { onDelete: "cascade" }),
  dataType: text("data_type").notNull(),
  period: text("period"),
  fiscalYear: text("fiscal_year"),
  fiscalQuarter: text("fiscal_quarter"),
  data: jsonb("data").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const financialDataRelations = relations(financialData, ({ one }) => ({
  ticker: one(tickers, {
    fields: [financialData.tickerId],
    references: [tickers.id],
  }),
}));

export const priceHistory = pgTable("price_history", {
  id: serial("id").primaryKey(),
  tickerId: integer("ticker_id").notNull().references(() => tickers.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  open: real("open"),
  high: real("high"),
  low: real("low"),
  close: real("close"),
  volume: integer("volume"),
  adjClose: real("adj_close"),
});

export const priceHistoryRelations = relations(priceHistory, ({ one }) => ({
  ticker: one(tickers, {
    fields: [priceHistory.tickerId],
    references: [tickers.id],
  }),
}));

export const tradingSignals = pgTable("trading_signals", {
  id: serial("id").primaryKey(),
  tickerId: integer("ticker_id").notNull().references(() => tickers.id, { onDelete: "cascade" }),
  signalType: text("signal_type").notNull(),
  confidence: integer("confidence").default(0),
  reasoning: text("reasoning"),
  priceAtSignal: real("price_at_signal"),
  entryPrice: real("entry_price"),
  targetPrice: real("target_price"),
  stopLoss: real("stop_loss"),
  riskRewardRatio: real("risk_reward_ratio"),
  positionSizePct: real("position_size_pct"),
  timeframe: text("timeframe"),
  regime: text("regime"),
  agentOutputs: jsonb("agent_outputs"),
  guardrails: jsonb("guardrails_result"),
  auditLog: jsonb("audit_log"),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const tradingSignalsRelations = relations(tradingSignals, ({ one }) => ({
  ticker: one(tickers, {
    fields: [tradingSignals.tickerId],
    references: [tickers.id],
  }),
}));

export const ibkrOrders = pgTable("ibkr_orders", {
  id: serial("id").primaryKey(),
  tickerId: integer("ticker_id").references(() => tickers.id),
  symbol: varchar("symbol", { length: 20 }).notNull(),
  orderType: text("order_type").notNull(),
  side: text("side").notNull(),
  quantity: integer("quantity").notNull(),
  limitPrice: real("limit_price"),
  stopPrice: real("stop_price"),
  status: text("status").notNull().default("pending"),
  filledPrice: real("filled_price"),
  filledQuantity: integer("filled_quantity"),
  ibkrOrderId: text("ibkr_order_id"),
  signalId: integer("signal_id").references(() => tradingSignals.id),
  notes: text("notes"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const ibkrOrdersRelations = relations(ibkrOrders, ({ one }) => ({
  ticker: one(tickers, {
    fields: [ibkrOrders.tickerId],
    references: [tickers.id],
  }),
  signal: one(tradingSignals, {
    fields: [ibkrOrders.signalId],
    references: [tradingSignals.id],
  }),
}));

// ─────────────────────────────────────────
// STOCK SCREENER
// ─────────────────────────────────────────

export const screenerRuns = pgTable("screener_runs", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  status: text("status").notNull().default("pending"),
  filters: jsonb("filters").$type<ScreenerFilters>().notNull(),
  totalStocks: integer("total_stocks").default(0),
  processedStocks: integer("processed_stocks").default(0),
  topBuyCount: integer("top_buy_count").default(0),
  topSellCount: integer("top_sell_count").default(0),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  completedAt: timestamp("completed_at"),
});

export interface ScreenerFilters {
  exchange?: string;
  sector?: string;
  industry?: string;
  marketCapMoreThan?: number;
  marketCapLowerThan?: number;
  priceMoreThan?: number;
  priceLowerThan?: number;
  volumeMoreThan?: number;
  betaMoreThan?: number;
  betaLowerThan?: number;
  limit?: number;
}

export const screenerResults = pgTable("screener_results", {
  id: serial("id").primaryKey(),
  runId: integer("run_id").notNull().references(() => screenerRuns.id, { onDelete: "cascade" }),
  symbol: varchar("symbol", { length: 20 }).notNull(),
  companyName: text("company_name"),
  sector: text("sector"),
  industry: text("industry"),
  exchange: text("exchange"),
  marketCap: real("market_cap"),
  price: real("price"),
  volume: integer("volume"),
  beta: real("beta"),
  signal: text("signal").notNull(),
  confidence: integer("confidence").default(0),
  compositeScore: real("composite_score").default(0),
  technicalScore: real("technical_score"),
  fundamentalScore: real("fundamental_score"),
  riskScore: real("risk_score"),
  entryPrice: real("entry_price"),
  targetPrice: real("target_price"),
  stopLoss: real("stop_loss"),
  riskRewardRatio: real("risk_reward_ratio"),
  regime: text("regime"),
  agentSummary: jsonb("agent_summary"),
});

export const screenerRunsRelations = relations(screenerRuns, ({ many }) => ({
  results: many(screenerResults),
}));

export const screenerResultsRelations = relations(screenerResults, ({ one }) => ({
  run: one(screenerRuns, {
    fields: [screenerResults.runId],
    references: [screenerRuns.id],
  }),
}));

// ─────────────────────────────────────────
// INSERT SCHEMAS
// ─────────────────────────────────────────

export const insertTickerSchema = createInsertSchema(tickers).omit({
  id: true,
  createdAt: true,
});

export const insertFinancialDataSchema = createInsertSchema(financialData).omit({
  id: true,
  createdAt: true,
});

export const insertTradingSignalSchema = createInsertSchema(tradingSignals).omit({
  id: true,
  createdAt: true,
});

export const insertIbkrOrderSchema = createInsertSchema(ibkrOrders).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertAnalysisSchema = createInsertSchema(analyses).omit({
  id: true,
  createdAt: true,
});

export const insertScreenerRunSchema = createInsertSchema(screenerRuns).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

export const insertScreenerResultSchema = createInsertSchema(screenerResults).omit({
  id: true,
});

// ─────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────

export type Project = typeof projects.$inferSelect;
export type Document = typeof documents.$inferSelect;
export type Run = typeof runs.$inferSelect;
export type Artifact = typeof artifacts.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Ticker = typeof tickers.$inferSelect;
export type InsertTicker = z.infer<typeof insertTickerSchema>;
export type FinancialData = typeof financialData.$inferSelect;
export type InsertFinancialData = z.infer<typeof insertFinancialDataSchema>;
export type PriceHistory = typeof priceHistory.$inferSelect;
export type TradingSignal = typeof tradingSignals.$inferSelect;
export type InsertTradingSignal = z.infer<typeof insertTradingSignalSchema>;
export type IbkrOrder = typeof ibkrOrders.$inferSelect;
export type InsertIbkrOrder = z.infer<typeof insertIbkrOrderSchema>;
export type Analysis = typeof analyses.$inferSelect;
export type InsertAnalysis = z.infer<typeof insertAnalysisSchema>;
export type ScreenerRun = typeof screenerRuns.$inferSelect;
export type InsertScreenerRun = z.infer<typeof insertScreenerRunSchema>;
export type ScreenerResult = typeof screenerResults.$inferSelect;
export type InsertScreenerResult = z.infer<typeof insertScreenerResultSchema>;
