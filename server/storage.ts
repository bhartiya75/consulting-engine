import { 
  type User, type InsertUser, users,
  type Analysis, type InsertAnalysis, analyses,
  type Ticker, type InsertTicker, tickers,
  type FinancialData, type InsertFinancialData, financialData,
  type PriceHistory, priceHistory,
  type TradingSignal, type InsertTradingSignal, tradingSignals,
  type IbkrOrder, type InsertIbkrOrder, ibkrOrders,
  type ScreenerRun, type InsertScreenerRun, screenerRuns,
  type ScreenerResult, type InsertScreenerResult, screenerResults,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  getTicker(id: number): Promise<Ticker | undefined>;
  getTickerBySymbol(symbol: string): Promise<Ticker | undefined>;
  getAllTickers(): Promise<Ticker[]>;
  createTicker(ticker: InsertTicker): Promise<Ticker>;
  updateTicker(id: number, updates: Partial<InsertTicker>): Promise<Ticker | undefined>;
  deleteTicker(id: number): Promise<void>;

  getFinancialDataByTicker(tickerId: number, dataType?: string): Promise<FinancialData[]>;
  createFinancialData(data: InsertFinancialData): Promise<FinancialData>;
  deleteFinancialDataByTicker(tickerId: number): Promise<void>;

  getPriceHistory(tickerId: number, limit?: number): Promise<PriceHistory[]>;
  createPriceHistory(data: { tickerId: number; date: string; open: number | null; high: number | null; low: number | null; close: number | null; volume: number | null; adjClose: number | null }): Promise<PriceHistory>;
  deletePriceHistoryByTicker(tickerId: number): Promise<void>;

  getTradingSignalsByTicker(tickerId: number): Promise<TradingSignal[]>;
  getAllTradingSignals(): Promise<TradingSignal[]>;
  createTradingSignal(signal: InsertTradingSignal): Promise<TradingSignal>;
  updateTradingSignal(id: number, updates: Partial<InsertTradingSignal>): Promise<TradingSignal | undefined>;

  getIbkrOrder(id: number): Promise<IbkrOrder | undefined>;
  getIbkrOrders(limit?: number): Promise<IbkrOrder[]>;
  createIbkrOrder(order: InsertIbkrOrder): Promise<IbkrOrder>;
  updateIbkrOrder(id: number, updates: Partial<InsertIbkrOrder>): Promise<IbkrOrder | undefined>;

  getAnalysis(id: number): Promise<Analysis | undefined>;
  getAnalysesByTicker(tickerId: number): Promise<Analysis[]>;
  getAllAnalyses(limit?: number): Promise<Analysis[]>;
  createAnalysis(analysis: InsertAnalysis): Promise<Analysis>;
  updateAnalysis(id: number, updates: Partial<InsertAnalysis>): Promise<Analysis | undefined>;

  getScreenerRun(id: number): Promise<ScreenerRun | undefined>;
  getAllScreenerRuns(limit?: number): Promise<ScreenerRun[]>;
  createScreenerRun(run: InsertScreenerRun): Promise<ScreenerRun>;
  updateScreenerRun(id: number, updates: Partial<InsertScreenerRun>): Promise<ScreenerRun | undefined>;
  deleteScreenerRun(id: number): Promise<void>;

  getScreenerResults(runId: number): Promise<ScreenerResult[]>;
  createScreenerResult(result: InsertScreenerResult): Promise<ScreenerResult>;
  createScreenerResults(results: InsertScreenerResult[]): Promise<ScreenerResult[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async getTicker(id: number): Promise<Ticker | undefined> {
    const [ticker] = await db.select().from(tickers).where(eq(tickers.id, id));
    return ticker || undefined;
  }

  async getTickerBySymbol(symbol: string): Promise<Ticker | undefined> {
    const [ticker] = await db.select().from(tickers).where(eq(tickers.symbol, symbol.toUpperCase()));
    return ticker || undefined;
  }

  async getAllTickers(): Promise<Ticker[]> {
    return db.select().from(tickers).orderBy(desc(tickers.createdAt));
  }

  async createTicker(ticker: InsertTicker): Promise<Ticker> {
    const [created] = await db.insert(tickers).values({ ...ticker, symbol: ticker.symbol.toUpperCase() }).returning();
    return created;
  }

  async updateTicker(id: number, updates: Partial<InsertTicker>): Promise<Ticker | undefined> {
    const [updated] = await db.update(tickers)
      .set(updates)
      .where(eq(tickers.id, id))
      .returning();
    return updated || undefined;
  }

  async deleteTicker(id: number): Promise<void> {
    await db.delete(tickers).where(eq(tickers.id, id));
  }

  async getFinancialDataByTicker(tickerId: number, dataType?: string): Promise<FinancialData[]> {
    if (dataType) {
      return db.select().from(financialData)
        .where(and(eq(financialData.tickerId, tickerId), eq(financialData.dataType, dataType)))
        .orderBy(desc(financialData.createdAt));
    }
    return db.select().from(financialData)
      .where(eq(financialData.tickerId, tickerId))
      .orderBy(desc(financialData.createdAt));
  }

  async createFinancialData(data: InsertFinancialData): Promise<FinancialData> {
    const [created] = await db.insert(financialData).values(data).returning();
    return created;
  }

  async deleteFinancialDataByTicker(tickerId: number): Promise<void> {
    await db.delete(financialData).where(eq(financialData.tickerId, tickerId));
  }

  async getPriceHistory(tickerId: number, limit = 365): Promise<PriceHistory[]> {
    return db.select().from(priceHistory)
      .where(eq(priceHistory.tickerId, tickerId))
      .orderBy(desc(priceHistory.date))
      .limit(limit);
  }

  async createPriceHistory(data: { tickerId: number; date: string; open: number | null; high: number | null; low: number | null; close: number | null; volume: number | null; adjClose: number | null }): Promise<PriceHistory> {
    const [created] = await db.insert(priceHistory).values(data).returning();
    return created;
  }

  async deletePriceHistoryByTicker(tickerId: number): Promise<void> {
    await db.delete(priceHistory).where(eq(priceHistory.tickerId, tickerId));
  }

  async getTradingSignalsByTicker(tickerId: number): Promise<TradingSignal[]> {
    return db.select().from(tradingSignals)
      .where(eq(tradingSignals.tickerId, tickerId))
      .orderBy(desc(tradingSignals.createdAt));
  }

  async getAllTradingSignals(): Promise<TradingSignal[]> {
    return db.select().from(tradingSignals)
      .orderBy(desc(tradingSignals.createdAt));
  }

  async createTradingSignal(signal: InsertTradingSignal): Promise<TradingSignal> {
    const [created] = await db.insert(tradingSignals).values(signal).returning();
    return created;
  }

  async updateTradingSignal(id: number, updates: Partial<InsertTradingSignal>): Promise<TradingSignal | undefined> {
    const [updated] = await db.update(tradingSignals)
      .set(updates)
      .where(eq(tradingSignals.id, id))
      .returning();
    return updated || undefined;
  }

  async getIbkrOrder(id: number): Promise<IbkrOrder | undefined> {
    const [order] = await db.select().from(ibkrOrders).where(eq(ibkrOrders.id, id));
    return order || undefined;
  }

  async getIbkrOrders(limit = 50): Promise<IbkrOrder[]> {
    return db.select().from(ibkrOrders)
      .orderBy(desc(ibkrOrders.createdAt))
      .limit(limit);
  }

  async createIbkrOrder(order: InsertIbkrOrder): Promise<IbkrOrder> {
    const [created] = await db.insert(ibkrOrders).values(order).returning();
    return created;
  }

  async updateIbkrOrder(id: number, updates: Partial<InsertIbkrOrder>): Promise<IbkrOrder | undefined> {
    const [updated] = await db.update(ibkrOrders)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(ibkrOrders.id, id))
      .returning();
    return updated || undefined;
  }

  async getAnalysis(id: number): Promise<Analysis | undefined> {
    const [analysis] = await db.select().from(analyses).where(eq(analyses.id, id));
    return analysis || undefined;
  }

  async getAnalysesByTicker(tickerId: number): Promise<Analysis[]> {
    return db.select().from(analyses)
      .where(eq(analyses.tickerId, tickerId))
      .orderBy(desc(analyses.createdAt));
  }

  async getAllAnalyses(limit = 50): Promise<Analysis[]> {
    return db.select().from(analyses)
      .orderBy(desc(analyses.createdAt))
      .limit(limit);
  }

  async createAnalysis(analysis: InsertAnalysis): Promise<Analysis> {
    const [created] = await db.insert(analyses).values(analysis).returning();
    return created;
  }

  async updateAnalysis(id: number, updates: Partial<InsertAnalysis>): Promise<Analysis | undefined> {
    const [updated] = await db.update(analyses)
      .set(updates)
      .where(eq(analyses.id, id))
      .returning();
    return updated || undefined;
  }

  async getScreenerRun(id: number): Promise<ScreenerRun | undefined> {
    const [run] = await db.select().from(screenerRuns).where(eq(screenerRuns.id, id));
    return run || undefined;
  }

  async getAllScreenerRuns(limit = 20): Promise<ScreenerRun[]> {
    return db.select().from(screenerRuns)
      .orderBy(desc(screenerRuns.createdAt))
      .limit(limit);
  }

  async createScreenerRun(run: InsertScreenerRun): Promise<ScreenerRun> {
    const [created] = await db.insert(screenerRuns).values(run).returning();
    return created;
  }

  async updateScreenerRun(id: number, updates: Partial<InsertScreenerRun>): Promise<ScreenerRun | undefined> {
    const [updated] = await db.update(screenerRuns)
      .set(updates)
      .where(eq(screenerRuns.id, id))
      .returning();
    return updated || undefined;
  }

  async deleteScreenerRun(id: number): Promise<void> {
    await db.delete(screenerRuns).where(eq(screenerRuns.id, id));
  }

  async getScreenerResults(runId: number): Promise<ScreenerResult[]> {
    return db.select().from(screenerResults)
      .where(eq(screenerResults.runId, runId))
      .orderBy(desc(screenerResults.compositeScore));
  }

  async createScreenerResult(result: InsertScreenerResult): Promise<ScreenerResult> {
    const [created] = await db.insert(screenerResults).values(result).returning();
    return created;
  }

  async createScreenerResults(results: InsertScreenerResult[]): Promise<ScreenerResult[]> {
    if (results.length === 0) return [];
    return db.insert(screenerResults).values(results).returning();
  }
}

export const storage = new DatabaseStorage();
