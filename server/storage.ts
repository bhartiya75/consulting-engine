import { 
  type User, type InsertUser, users,
  type Project, type InsertProject, projects,
  type Document, type InsertDocument, documents,
  type Run, type InsertRun, runs,
  type Artifact, type InsertArtifact, artifacts,
  type Ticker, type InsertTicker, tickers,
  type FinancialData, type InsertFinancialData, financialData,
  type PriceHistory, priceHistory,
  type TradingSignal, type InsertTradingSignal, tradingSignals,
  type IbkrOrder, type InsertIbkrOrder, ibkrOrders
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  getProject(id: number): Promise<Project | undefined>;
  getAllProjects(tenantId?: string): Promise<Project[]>;
  createProject(project: InsertProject): Promise<Project>;
  updateProject(id: number, updates: Partial<InsertProject>): Promise<Project | undefined>;
  deleteProject(id: number): Promise<void>;
  
  getDocument(id: number): Promise<Document | undefined>;
  getDocumentsByProject(projectId: number): Promise<Document[]>;
  createDocument(doc: InsertDocument): Promise<Document>;
  updateDocument(id: number, updates: Partial<InsertDocument>): Promise<Document | undefined>;
  deleteDocument(id: number): Promise<void>;
  
  getRun(id: number): Promise<Run | undefined>;
  getRunsByProject(projectId: number): Promise<Run[]>;
  createRun(run: InsertRun): Promise<Run>;
  updateRun(id: number, updates: Partial<InsertRun>): Promise<Run | undefined>;
  
  getArtifact(id: number): Promise<Artifact | undefined>;
  getArtifactByRun(runId: number): Promise<Artifact | undefined>;
  getArtifactsByProject(projectId: number): Promise<Artifact[]>;
  createArtifact(artifact: InsertArtifact): Promise<Artifact>;
  updateArtifact(id: number, updates: Partial<InsertArtifact>): Promise<Artifact | undefined>;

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

  getIbkrOrders(limit?: number): Promise<IbkrOrder[]>;
  createIbkrOrder(order: InsertIbkrOrder): Promise<IbkrOrder>;
  updateIbkrOrder(id: number, updates: Partial<InsertIbkrOrder>): Promise<IbkrOrder | undefined>;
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

  async getProject(id: number): Promise<Project | undefined> {
    const [project] = await db.select().from(projects).where(eq(projects.id, id));
    return project || undefined;
  }

  async getAllProjects(tenantId: string = "default"): Promise<Project[]> {
    return db.select().from(projects)
      .where(eq(projects.tenantId, tenantId))
      .orderBy(desc(projects.createdAt));
  }

  async createProject(project: InsertProject): Promise<Project> {
    const [created] = await db.insert(projects).values(project).returning();
    return created;
  }

  async updateProject(id: number, updates: Partial<InsertProject>): Promise<Project | undefined> {
    const [updated] = await db.update(projects)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();
    return updated || undefined;
  }

  async deleteProject(id: number): Promise<void> {
    await db.delete(projects).where(eq(projects.id, id));
  }

  async getDocument(id: number): Promise<Document | undefined> {
    const [doc] = await db.select().from(documents).where(eq(documents.id, id));
    return doc || undefined;
  }

  async getDocumentsByProject(projectId: number): Promise<Document[]> {
    return db.select().from(documents)
      .where(eq(documents.projectId, projectId))
      .orderBy(desc(documents.createdAt));
  }

  async createDocument(doc: InsertDocument): Promise<Document> {
    const [created] = await db.insert(documents).values(doc).returning();
    return created;
  }

  async updateDocument(id: number, updates: Partial<InsertDocument>): Promise<Document | undefined> {
    const [updated] = await db.update(documents)
      .set(updates)
      .where(eq(documents.id, id))
      .returning();
    return updated || undefined;
  }

  async deleteDocument(id: number): Promise<void> {
    await db.delete(documents).where(eq(documents.id, id));
  }

  async getRun(id: number): Promise<Run | undefined> {
    const [run] = await db.select().from(runs).where(eq(runs.id, id));
    return run || undefined;
  }

  async getRunsByProject(projectId: number): Promise<Run[]> {
    return db.select().from(runs)
      .where(eq(runs.projectId, projectId))
      .orderBy(desc(runs.createdAt));
  }

  async createRun(run: InsertRun): Promise<Run> {
    const [created] = await db.insert(runs).values(run).returning();
    return created;
  }

  async updateRun(id: number, updates: Partial<InsertRun>): Promise<Run | undefined> {
    const [updated] = await db.update(runs)
      .set(updates)
      .where(eq(runs.id, id))
      .returning();
    return updated || undefined;
  }

  async getArtifact(id: number): Promise<Artifact | undefined> {
    const [artifact] = await db.select().from(artifacts).where(eq(artifacts.id, id));
    return artifact || undefined;
  }

  async getArtifactByRun(runId: number): Promise<Artifact | undefined> {
    const [artifact] = await db.select().from(artifacts).where(eq(artifacts.runId, runId));
    return artifact || undefined;
  }

  async getArtifactsByProject(projectId: number): Promise<Artifact[]> {
    return db.select().from(artifacts)
      .where(eq(artifacts.projectId, projectId))
      .orderBy(desc(artifacts.createdAt));
  }

  async createArtifact(artifact: InsertArtifact): Promise<Artifact> {
    const [created] = await db.insert(artifacts).values(artifact).returning();
    return created;
  }

  async updateArtifact(id: number, updates: Partial<InsertArtifact>): Promise<Artifact | undefined> {
    const [updated] = await db.update(artifacts)
      .set(updates)
      .where(eq(artifacts.id, id))
      .returning();
    return updated || undefined;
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
}

export const storage = new DatabaseStorage();
