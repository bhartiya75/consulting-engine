import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertTickerSchema, insertTradingSignalSchema, insertIbkrOrderSchema, insertAnalysisSchema } from "@shared/schema";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import * as fmp from "./services/fmp";
import { runMultiAgentAnalysis } from "./services/agents/orchestrator";
import { runScreener } from "./services/screener";
import { spawn, ChildProcess, execSync } from "child_process";
import { checkIbkrStatus, placeIbkrOrder, getIbkrPositions, cancelIbkrOrder } from "./services/ibkr";

let langflowProcess: ChildProcess | null = null;
let langflowStarting = false;

let openclawProcess: ChildProcess | null = null;
let openclawStarting = false;
const OPENCLAW_PORT = 18789;

function validateBody<T extends z.ZodSchema>(schema: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const error = fromZodError(result.error);
      return res.status(400).json({ error: error.message });
    }
    req.body = result.data;
    next();
  };
}

const requestCounts = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 100;
const RATE_WINDOW = 60000;

function rateLimit(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || "unknown";
  const now = Date.now();
  const record = requestCounts.get(ip);
  
  if (!record || now > record.resetAt) {
    requestCounts.set(ip, { count: 1, resetAt: now + RATE_WINDOW });
    return next();
  }
  
  if (record.count >= RATE_LIMIT) {
    return res.status(429).json({ error: "Too many requests" });
  }
  
  record.count++;
  next();
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.use("/api", rateLimit);

  // ==================== HEALTH / VERSION ====================

  const startedAt = new Date().toISOString();
  let gitCommit = "unknown";
  let gitBranch = "unknown";
  let gitDate = "unknown";
  try {
    gitCommit = execSync("git rev-parse --short HEAD", { encoding: "utf-8" }).trim();
    gitBranch = execSync("git rev-parse --abbrev-ref HEAD", { encoding: "utf-8" }).trim();
    gitDate = execSync("git log -1 --format=%ci", { encoding: "utf-8" }).trim();
  } catch {}

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      version: gitCommit,
      branch: gitBranch,
      lastCommitDate: gitDate,
      serverStartedAt: startedAt,
      environment: process.env.NODE_ENV || "development",
      uptime: Math.floor(process.uptime()) + "s",
    });
  });

  // ==================== TICKERS ====================

  app.get("/api/tickers", async (_req: Request, res: Response) => {
    try {
      const allTickers = await storage.getAllTickers();
      res.json(allTickers);
    } catch (error) {
      console.error("Error fetching tickers:", error);
      res.status(500).json({ error: "Failed to fetch tickers" });
    }
  });

  app.get("/api/tickers/search", async (req: Request, res: Response) => {
    try {
      const query = req.query.q as string;
      if (!query) return res.status(400).json({ error: "Query parameter 'q' is required" });
      const results = await fmp.searchTickers(query);
      res.json(results);
    } catch (error) {
      console.error("Error searching tickers:", error);
      res.status(500).json({ error: "Failed to search tickers" });
    }
  });

  app.get("/api/tickers/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const ticker = await storage.getTicker(id);
      if (!ticker) return res.status(404).json({ error: "Ticker not found" });
      res.json(ticker);
    } catch (error) {
      console.error("Error fetching ticker:", error);
      res.status(500).json({ error: "Failed to fetch ticker" });
    }
  });

  app.post("/api/tickers", async (req: Request, res: Response) => {
    try {
      const { symbol } = req.body;
      if (!symbol) return res.status(400).json({ error: "Symbol is required" });

      const existing = await storage.getTickerBySymbol(symbol);
      if (existing) return res.status(409).json({ error: "Ticker already exists", ticker: existing });

      let profile: fmp.FMPProfile | null = null;
      try {
        profile = await fmp.getCompanyProfile(symbol.toUpperCase());
      } catch (e) {
        console.warn(`Could not fetch FMP profile for ${symbol}:`, (e as Error).message);
      }

      const ticker = await storage.createTicker({
        symbol: symbol.toUpperCase(),
        companyName: profile?.companyName || req.body.companyName || symbol.toUpperCase(),
        exchange: profile?.exchange || null,
        sector: profile?.sector || null,
        industry: profile?.industry || null,
        marketCap: profile?.marketCap || null,
        price: profile?.price || null,
        changesPercentage: profile?.changePercentage || null,
        isActive: true,
        dataStatus: "fetching",
        lastDataPull: null,
      });

      fetchTickerDataInBackground(ticker.id, ticker.symbol).catch(console.error);

      res.status(201).json(ticker);
    } catch (error) {
      console.error("Error creating ticker:", error);
      res.status(500).json({ error: "Failed to create ticker" });
    }
  });

  app.delete("/api/tickers/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteTicker(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting ticker:", error);
      res.status(500).json({ error: "Failed to delete ticker" });
    }
  });

  // ==================== FINANCIAL DATA ====================

  app.post("/api/tickers/:id/pull-data", async (req: Request, res: Response) => {
    try {
      const tickerId = parseInt(req.params.id);
      const ticker = await storage.getTicker(tickerId);
      if (!ticker) return res.status(404).json({ error: "Ticker not found" });

      const data = await fmp.pullAllFinancialData(ticker.symbol);

      await storage.deleteFinancialDataByTicker(tickerId);
      await storage.deletePriceHistoryByTicker(tickerId);

      const counts = await storeAllFinancialData(tickerId, data);

      await storage.updateTicker(tickerId, {
        lastDataPull: new Date(),
        dataStatus: "ready",
        price: data.profile?.price || ticker.price,
        marketCap: data.profile?.marketCap || ticker.marketCap,
        changesPercentage: data.profile?.changePercentage || ticker.changesPercentage,
      } as any);

      res.json({ success: true, counts });
    } catch (error) {
      console.error("Error pulling financial data:", error);
      res.status(500).json({ error: "Failed to pull financial data" });
    }
  });

  app.get("/api/tickers/:id/financials", async (req: Request, res: Response) => {
    try {
      const tickerId = parseInt(req.params.id);
      const dataType = req.query.type as string | undefined;
      const data = await storage.getFinancialDataByTicker(tickerId, dataType);
      res.json(data);
    } catch (error) {
      console.error("Error fetching financials:", error);
      res.status(500).json({ error: "Failed to fetch financials" });
    }
  });

  app.get("/api/tickers/:id/prices", async (req: Request, res: Response) => {
    try {
      const tickerId = parseInt(req.params.id);
      const limit = parseInt(req.query.limit as string) || 365;
      const prices = await storage.getPriceHistory(tickerId, limit);
      res.json(prices);
    } catch (error) {
      console.error("Error fetching prices:", error);
      res.status(500).json({ error: "Failed to fetch prices" });
    }
  });

  app.get("/api/tickers/:id/quote", async (req: Request, res: Response) => {
    try {
      const tickerId = parseInt(req.params.id);
      const ticker = await storage.getTicker(tickerId);
      if (!ticker) return res.status(404).json({ error: "Ticker not found" });
      const quote = await fmp.getQuote(ticker.symbol);
      res.json(quote);
    } catch (error) {
      console.error("Error fetching quote:", error);
      res.status(500).json({ error: "Failed to fetch quote" });
    }
  });

  // ==================== TRADING SIGNALS ====================

  app.get("/api/trading/signals", async (_req: Request, res: Response) => {
    try {
      const signals = await storage.getAllTradingSignals();
      res.json(signals);
    } catch (error) {
      console.error("Error fetching signals:", error);
      res.status(500).json({ error: "Failed to fetch signals" });
    }
  });

  app.get("/api/tickers/:id/signals", async (req: Request, res: Response) => {
    try {
      const tickerId = parseInt(req.params.id);
      const signals = await storage.getTradingSignalsByTicker(tickerId);
      res.json(signals);
    } catch (error) {
      console.error("Error fetching signals:", error);
      res.status(500).json({ error: "Failed to fetch signals" });
    }
  });

  app.post("/api/trading/signals", async (req: Request, res: Response) => {
    try {
      const signal = await storage.createTradingSignal(req.body);
      res.status(201).json(signal);
    } catch (error) {
      console.error("Error creating signal:", error);
      res.status(500).json({ error: "Failed to create signal" });
    }
  });

  // ==================== IBKR ORDERS ====================

  app.get("/api/trading/orders", async (_req: Request, res: Response) => {
    try {
      const orders = await storage.getIbkrOrders();
      res.json(orders);
    } catch (error) {
      console.error("Error fetching orders:", error);
      res.status(500).json({ error: "Failed to fetch orders" });
    }
  });

  app.post("/api/trading/orders", async (req: Request, res: Response) => {
    try {
      const order = await storage.createIbkrOrder(req.body);
      res.status(201).json(order);
    } catch (error) {
      console.error("Error creating order:", error);
      res.status(500).json({ error: "Failed to create order" });
    }
  });

  app.patch("/api/trading/orders/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const updated = await storage.updateIbkrOrder(id, req.body);
      if (!updated) return res.status(404).json({ error: "Order not found" });
      res.json(updated);
    } catch (error) {
      console.error("Error updating order:", error);
      res.status(500).json({ error: "Failed to update order" });
    }
  });

  // ==================== ANALYSES ====================

  app.get("/api/analyses", async (req: Request, res: Response) => {
    try {
      const tickerId = req.query.tickerId ? parseInt(req.query.tickerId as string) : undefined;
      if (tickerId) {
        const analyses = await storage.getAnalysesByTicker(tickerId);
        res.json(analyses);
      } else {
        const limit = req.query.limit ? parseInt(req.query.limit as string) : undefined;
        const analyses = await storage.getAllAnalyses(limit);
        res.json(analyses);
      }
    } catch (error) {
      console.error("Error fetching analyses:", error);
      res.status(500).json({ error: "Failed to fetch analyses" });
    }
  });

  app.get("/api/analyses/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const analysis = await storage.getAnalysis(id);
      if (!analysis) return res.status(404).json({ error: "Analysis not found" });
      res.json(analysis);
    } catch (error) {
      console.error("Error fetching analysis:", error);
      res.status(500).json({ error: "Failed to fetch analysis" });
    }
  });

  const createAnalysisSchema = z.object({
    tickerId: z.number(),
    analysisType: z.enum(["consulting", "trading"]),
    question: z.string().optional(),
  });

  app.post("/api/analyses", validateBody(createAnalysisSchema), async (req: Request, res: Response) => {
    try {
      const { tickerId, analysisType, question } = req.body;

      const ticker = await storage.getTicker(tickerId);
      if (!ticker) return res.status(404).json({ error: "Ticker not found" });

      const analysis = await storage.createAnalysis({
        tickerId,
        analysisType,
        question: question || null,
        result: null,
        status: "pending",
        confidence: null,
      });

      runTickerAnalysis(analysis.id, ticker.id, ticker.symbol, analysisType, question).catch(console.error);

      res.status(201).json(analysis);
    } catch (error) {
      console.error("Error creating analysis:", error);
      res.status(500).json({ error: "Failed to create analysis" });
    }
  });

  // ==================== LANGFLOW ====================
  
  app.get("/api/langflow/health", async (req: Request, res: Response) => {
    try {
      const isHealthy = await langflow.checkHealth();
      res.json({ 
        status: isHealthy ? "connected" : "disconnected",
        url: process.env.LANGFLOW_URL || "http://127.0.0.1:7860",
        processRunning: langflowProcess !== null && !langflowProcess.killed,
        starting: langflowStarting,
      });
    } catch (error) {
      res.json({ 
        status: "disconnected", 
        error: "Langflow not available",
        processRunning: langflowProcess !== null && !langflowProcess.killed,
        starting: langflowStarting,
      });
    }
  });

  app.post("/api/langflow/start", async (req: Request, res: Response) => {
    try {
      if (process.env.LANGFLOW_DOCKER_MODE === "true") {
        const isHealthy = await langflow.checkHealth();
        return res.json({ 
          success: true, 
          message: isHealthy 
            ? "Langflow is running as a Docker service" 
            : "Langflow Docker container is not responding. Check 'docker compose logs langflow'",
          dockerMode: true,
        });
      }

      if (langflowProcess && !langflowProcess.killed) {
        return res.json({ success: true, message: "Langflow server is already running" });
      }

      if (langflowStarting) {
        return res.json({ success: true, message: "Langflow server is starting" });
      }

      langflowStarting = true;

      langflowProcess = spawn("python", ["langflow_server.py"], {
        cwd: process.cwd(),
        detached: false,
        stdio: ["ignore", "pipe", "pipe"],
      });

      let startupOutput = "";

      langflowProcess.stdout?.on("data", (data) => {
        startupOutput += data.toString();
        console.log("[Langflow]", data.toString().trim());
      });

      langflowProcess.stderr?.on("data", (data) => {
        console.error("[Langflow Error]", data.toString().trim());
      });

      langflowProcess.on("close", (code) => {
        console.log(`Langflow process exited with code ${code}`);
        langflowProcess = null;
        langflowStarting = false;
      });

      langflowProcess.on("error", (err) => {
        console.error("Failed to start Langflow:", err);
        langflowProcess = null;
        langflowStarting = false;
      });

      await new Promise(resolve => setTimeout(resolve, 2000));
      langflowStarting = false;

      res.json({ 
        success: true, 
        message: "Langflow server starting. It may take 30-60 seconds to fully initialize.",
        pid: langflowProcess?.pid 
      });
    } catch (error) {
      langflowStarting = false;
      console.error("Error starting Langflow:", error);
      res.status(500).json({ error: "Failed to start Langflow server" });
    }
  });

  app.post("/api/langflow/stop", async (req: Request, res: Response) => {
    try {
      if (process.env.LANGFLOW_DOCKER_MODE === "true") {
        return res.json({ 
          success: false, 
          message: "Langflow runs as a Docker service. Use 'docker compose stop langflow' to stop it.",
          dockerMode: true,
        });
      }

      if (!langflowProcess || langflowProcess.killed) {
        return res.json({ success: true, message: "Langflow server is not running" });
      }

      langflowProcess.kill("SIGTERM");
      
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      if (langflowProcess && !langflowProcess.killed) {
        langflowProcess.kill("SIGKILL");
      }

      langflowProcess = null;
      langflowStarting = false;

      res.json({ success: true, message: "Langflow server stopped" });
    } catch (error) {
      console.error("Error stopping Langflow:", error);
      res.status(500).json({ error: "Failed to stop Langflow server" });
    }
  });

  app.get("/api/langflow/flows", async (req: Request, res: Response) => {
    try {
      const flows = await langflow.listFlows();
      res.json(flows);
    } catch (error) {
      console.error("Error listing flows:", error);
      res.status(500).json({ error: "Failed to list flows" });
    }
  });

  const flowRunSchema = z.object({
    input_value: z.string().min(1, "Input value is required"),
    output_type: z.string().optional(),
    input_type: z.string().optional(),
    tweaks: z.record(z.any()).optional(),
  });

  app.post("/api/langflow/flows/:flowId/run", async (req: Request, res: Response) => {
    try {
      const { flowId } = req.params;
      
      const parseResult = flowRunSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ 
          error: "Invalid request body", 
          details: parseResult.error.issues 
        });
      }
      
      const { input_value, output_type, input_type, tweaks } = parseResult.data;
      
      const result = await langflow.executeFlow(flowId, {
        input_value,
        output_type,
        input_type,
        tweaks,
      });
      
      res.json(result);
    } catch (error) {
      console.error("Error executing flow:", error);
      res.status(500).json({ error: "Failed to execute flow" });
    }
  });

  // ==================== OLLAMA ====================

  app.get("/api/ollama/health", async (req: Request, res: Response) => {
    try {
      const isHealthy = await checkOllamaHealth();
      const models = isHealthy ? await getOllamaModels() : [];
      res.json({
        status: isHealthy ? "running" : "stopped",
        url: OLLAMA_URL,
        models,
      });
    } catch (error) {
      res.json({ status: "stopped", models: [] });
    }
  });

  // ==================== OPENCLAW ====================

  app.get("/api/openclaw/health", async (req: Request, res: Response) => {
    try {
      const isRunning = openclawProcess !== null && !openclawProcess.killed;
      res.json({
        status: isRunning ? "running" : "stopped",
        port: isRunning ? OPENCLAW_PORT : undefined,
        processRunning: isRunning,
        starting: openclawStarting,
      });
    } catch (error) {
      res.json({ status: "stopped", error: "OpenClaw not available" });
    }
  });

  app.post("/api/openclaw/start", async (req: Request, res: Response) => {
    try {
      if (openclawProcess && !openclawProcess.killed) {
        return res.json({ success: true, message: "OpenClaw gateway is already running" });
      }

      if (openclawStarting) {
        return res.json({ success: true, message: "OpenClaw gateway is starting" });
      }

      openclawStarting = true;

      openclawProcess = spawn("npx", ["openclaw", "gateway", "--port", String(OPENCLAW_PORT), "--verbose"], {
        cwd: process.cwd(),
        detached: false,
        stdio: ["ignore", "pipe", "pipe"],
      });

      openclawProcess.stdout?.on("data", (data) => {
        console.log("[OpenClaw]", data.toString().trim());
      });

      openclawProcess.stderr?.on("data", (data) => {
        console.error("[OpenClaw Error]", data.toString().trim());
      });

      openclawProcess.on("close", (code) => {
        console.log(`OpenClaw process exited with code ${code}`);
        openclawProcess = null;
        openclawStarting = false;
      });

      openclawProcess.on("error", (err) => {
        console.error("Failed to start OpenClaw:", err);
        openclawProcess = null;
        openclawStarting = false;
      });

      await new Promise(resolve => setTimeout(resolve, 2000));
      openclawStarting = false;

      res.json({
        success: true,
        message: "OpenClaw gateway starting. Run 'openclaw onboard' to configure.",
        port: OPENCLAW_PORT,
        pid: openclawProcess?.pid,
      });
    } catch (error) {
      openclawStarting = false;
      console.error("Error starting OpenClaw:", error);
      res.status(500).json({ error: "Failed to start OpenClaw gateway" });
    }
  });

  app.post("/api/openclaw/stop", async (req: Request, res: Response) => {
    try {
      if (!openclawProcess || openclawProcess.killed) {
        return res.json({ success: true, message: "OpenClaw gateway is not running" });
      }

      openclawProcess.kill("SIGTERM");
      await new Promise(resolve => setTimeout(resolve, 1000));

      if (openclawProcess && !openclawProcess.killed) {
        openclawProcess.kill("SIGKILL");
      }

      openclawProcess = null;
      openclawStarting = false;

      res.json({ success: true, message: "OpenClaw gateway stopped" });
    } catch (error) {
      console.error("Error stopping OpenClaw:", error);
      res.status(500).json({ error: "Failed to stop OpenClaw gateway" });
    }
  });

  const WEBHOOK_SECRET = process.env.OPENCLAW_WEBHOOK_SECRET || "consulting-engine-webhook-secret";
  
  const ALLOWED_FLOWS = ["consulting-analysis", "hypothesis-generator", "value-lever-identifier", "executive-synthesizer"];
  
  const webhookSchema = z.object({
    action: z.string(),
    input: z.string().max(10000, "Input too long"),
    flow: z.string().optional(),
    tickerId: z.number().optional(),
  });

  app.post("/api/openclaw/webhook", async (req: Request, res: Response) => {
    try {
      const providedSecret = req.headers["x-webhook-secret"];
      if (providedSecret !== WEBHOOK_SECRET) {
        return res.status(401).json({ error: "Unauthorized: Invalid webhook secret" });
      }

      const parseResult = webhookSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({
          error: "Invalid webhook payload",
          details: parseResult.error.issues,
        });
      }

      const { action, input, flow, tickerId } = parseResult.data;
      
      if (flow && !ALLOWED_FLOWS.includes(flow)) {
        return res.status(400).json({ error: "Invalid flow ID. Allowed flows: " + ALLOWED_FLOWS.join(", ") });
      }

      if (action === "analyze") {
        const isLangflowHealthy = await langflow.checkHealth();

        if (isLangflowHealthy && flow) {
          const result = await langflow.executeFlow(flow, {
            input_value: input,
            output_type: "chat",
            input_type: "chat",
          });
          return res.json({
            success: true,
            source: "langflow",
            result,
          });
        } else {
          const result = await runConsultingAnalysis(input);

          if (tickerId) {
            const ticker = await storage.getTicker(tickerId);
            if (ticker) {
              await storage.createAnalysis({
                tickerId,
                analysisType: "consulting",
                question: input.substring(0, 500),
                result: JSON.stringify(result),
                status: "completed",
                confidence: result.overallConfidence || 60,
              });
            }
          }

          return res.json({
            success: true,
            source: "openai-direct",
            result,
          });
        }
      }

      res.json({ success: true, message: "Webhook received", action });
    } catch (error) {
      console.error("Error processing webhook:", error);
      res.status(500).json({ error: "Failed to process webhook" });
    }
  });

  // ==================== AI ANALYSIS (TRADING) ====================

  app.post("/api/trading/analyze", async (req: Request, res: Response) => {
    try {
      const { tickerIds, question } = req.body;
      if (!tickerIds?.length) return res.status(400).json({ error: "Provide at least one ticker ID" });

      let context = "";
      for (const tickerId of tickerIds) {
        const tickerContext = await buildTickerContext(tickerId);
        if (tickerContext) context += "\n\n" + tickerContext;
      }

      const prompt = question || "Provide a comprehensive analysis of these companies including investment thesis, risks, and trading recommendations.";

      const OLLAMA_URL_LOCAL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
      let analysis = "";

      try {
        const ollamaResponse = await fetch(`${OLLAMA_URL_LOCAL}/api/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "llama3.1:8b",
            prompt: `You are an expert financial analyst and trading advisor. Analyze the following financial data and answer the user's question.\n\nFINANCIAL DATA:\n${context}\n\nUSER QUESTION: ${prompt}\n\nProvide detailed analysis with specific data points, actionable insights, and risk assessment.`,
            stream: false,
          }),
        });

        if (ollamaResponse.ok) {
          const ollamaData = await ollamaResponse.json() as any;
          analysis = ollamaData.response;
        }
      } catch (e) {
        // Ollama not available, fall back to OpenAI
      }

      if (!analysis && process.env.OPENAI_API_KEY) {
        const openaiLocal = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        const completion = await openaiLocal.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: "You are an expert financial analyst and trading advisor. Provide detailed analysis with specific data points, actionable insights, and risk assessment." },
            { role: "user", content: `FINANCIAL DATA:\n${context}\n\nQUESTION: ${prompt}` },
          ],
          max_tokens: 2000,
        });
        analysis = completion.choices[0]?.message?.content || "Unable to generate analysis";
      }

      if (!analysis) {
        return res.status(503).json({ error: "No AI model available. Please ensure Ollama is running or OPENAI_API_KEY is set." });
      }

      res.json({ analysis, tickerIds });
    } catch (error) {
      console.error("Error analyzing:", error);
      res.status(500).json({ error: "Failed to analyze" });
    }
  });

  // ==================== MULTI-AGENT ANALYSIS ====================

  const multiAgentSchema = z.object({ tickerId: z.number().int().positive() });

  app.post("/api/trading/multi-agent", validateBody(multiAgentSchema), async (req: Request, res: Response) => {
    try {
      const { tickerId } = req.body;

      const ticker = await storage.getTicker(tickerId);
      if (!ticker) return res.status(404).json({ error: "Ticker not found" });

      const financials = await storage.getFinancialDataByTicker(tickerId);
      const prices = await storage.getPriceHistory(tickerId);

      const result = await runMultiAgentAnalysis(ticker.symbol, financials, prices);

      const signal = await storage.createTradingSignal({
        tickerId,
        signalType: result.signal,
        confidence: result.confidence,
        reasoning: JSON.stringify({
          regime: result.regime,
          agentSummary: {
            technical: { signal: result.agentOutputs.technical.signal, score: result.agentOutputs.technical.score, confidence: result.agentOutputs.technical.confidence },
            fundamental: { signal: result.agentOutputs.fundamental.signal, score: result.agentOutputs.fundamental.score, confidence: result.agentOutputs.fundamental.confidence },
            sentiment: { signal: result.agentOutputs.sentiment.signal, score: result.agentOutputs.sentiment.score, confidence: result.agentOutputs.sentiment.confidence },
            risk: { signal: result.agentOutputs.risk.signal, score: result.agentOutputs.risk.score, confidence: result.agentOutputs.risk.confidence },
          },
        }),
        priceAtSignal: result.entryPrice,
        entryPrice: result.entryPrice,
        targetPrice: result.targetPrice,
        stopLoss: result.stopLoss,
        riskRewardRatio: result.riskRewardRatio,
        positionSizePct: result.positionSizePct,
        timeframe: `${result.timeHorizonDays} days`,
        regime: result.regime.regime,
        agentOutputs: result.agentOutputs as any,
        guardrails: result.guardrails as any,
        auditLog: result.auditLog as any,
        status: "active",
      });

      res.json({ signal, fullResult: result });
    } catch (error) {
      console.error("Multi-agent analysis error:", error);
      res.status(500).json({ error: "Multi-agent analysis failed" });
    }
  });

  app.get("/api/trading/signals/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid signal ID" });

      const signals = await storage.getAllTradingSignals();
      const signal = signals.find(s => s.id === id);
      if (!signal) return res.status(404).json({ error: "Signal not found" });

      res.json(signal);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch signal" });
    }
  });

  // ==================== SCREENER ====================

  const screenerFilterSchema = z.object({
    name: z.string().optional(),
    exchange: z.string().optional(),
    sector: z.string().optional(),
    industry: z.string().optional(),
    marketCapMoreThan: z.number().optional(),
    marketCapLowerThan: z.number().optional(),
    priceMoreThan: z.number().optional(),
    priceLowerThan: z.number().optional(),
    volumeMoreThan: z.number().optional(),
    betaMoreThan: z.number().optional(),
    betaLowerThan: z.number().optional(),
    limit: z.number().min(5).max(100).optional(),
  });

  app.post("/api/screener/run", validateBody(screenerFilterSchema), async (req: Request, res: Response) => {
    try {
      const body = req.body;
      const name = body.name || `Screen ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`;
      const filters = { ...body };
      delete filters.name;

      const run = await storage.createScreenerRun({
        name,
        status: "pending",
        filters,
        totalStocks: 0,
        processedStocks: 0,
        topBuyCount: 0,
        topSellCount: 0,
      });

      runScreener(run.id, filters).catch(err => {
        console.error(`Screener run ${run.id} background error:`, err);
      });

      res.json(run);
    } catch (error) {
      console.error("Screener run error:", error);
      res.status(500).json({ error: "Failed to start screener" });
    }
  });

  app.get("/api/screener/runs", async (_req: Request, res: Response) => {
    try {
      const runs = await storage.getAllScreenerRuns();
      res.json(runs);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch screener runs" });
    }
  });

  app.get("/api/screener/runs/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid run ID" });
      const run = await storage.getScreenerRun(id);
      if (!run) return res.status(404).json({ error: "Screener run not found" });
      res.json(run);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch screener run" });
    }
  });

  app.get("/api/screener/runs/:id/results", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid run ID" });
      const results = await storage.getScreenerResults(id);
      res.json(results);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch screener results" });
    }
  });

  app.delete("/api/screener/runs/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid run ID" });
      await storage.deleteScreenerRun(id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete screener run" });
    }
  });

  // ==================== DAY TRADING ====================

  const morningScanSchema = z.object({
    exchange: z.string().optional(),
    sector: z.string().optional(),
    marketCapMoreThan: z.number().optional(),
    limit: z.number().min(5).max(100).optional(),
  });

  app.post("/api/day-trading/morning-scan", validateBody(morningScanSchema), async (req: Request, res: Response) => {
    try {
      const body = req.body;
      const today = new Date().toLocaleDateString();
      const filters = {
        exchange: body.exchange || "NYSE",
        sector: body.sector,
        marketCapMoreThan: body.marketCapMoreThan || 10000000000,
        limit: body.limit || 15,
      };

      const run = await storage.createScreenerRun({
        name: `Morning Scan ${today}`,
        status: "pending",
        filters,
        totalStocks: 0,
        processedStocks: 0,
        topBuyCount: 0,
        topSellCount: 0,
      });

      runScreener(run.id, filters).catch(err => {
        console.error(`Morning scan ${run.id} background error:`, err);
      });

      res.json(run);
    } catch (error) {
      console.error("Morning scan error:", error);
      res.status(500).json({ error: "Failed to start morning scan" });
    }
  });

  app.get("/api/day-trading/ibkr/status", async (_req: Request, res: Response) => {
    try {
      const status = await checkIbkrStatus();
      res.json(status);
    } catch (error) {
      console.error("Error checking IBKR status:", error);
      res.status(500).json({ error: "Failed to check IBKR status" });
    }
  });

  const placeOrderSchema = z.object({
    symbol: z.string().min(1),
    side: z.enum(["BUY", "SELL"]),
    quantity: z.number().int().positive(),
    orderType: z.enum(["MKT", "LMT", "STP"]),
    limitPrice: z.number().positive().optional(),
    stopPrice: z.number().positive().optional(),
    tickerId: z.number().int().optional(),
    signalId: z.number().int().optional(),
  });

  app.post("/api/day-trading/place-order", validateBody(placeOrderSchema), async (req: Request, res: Response) => {
    try {
      const { symbol, side, quantity, orderType, limitPrice, stopPrice, tickerId, signalId } = req.body;

      const ibkrResult = await placeIbkrOrder({ symbol, side, quantity, orderType, limitPrice, stopPrice });

      const order = await storage.createIbkrOrder({
        symbol: symbol.toUpperCase(),
        side,
        quantity,
        orderType,
        limitPrice: limitPrice || null,
        stopPrice: stopPrice || null,
        tickerId: tickerId || null,
        signalId: signalId || null,
        ibkrOrderId: ibkrResult.orderId || null,
        status: ibkrResult.orderId ? "submitted" : "error",
        filledPrice: null,
        filledQuantity: null,
        notes: ibkrResult.status,
      });

      res.status(201).json(order);
    } catch (error) {
      console.error("Error placing order:", error);
      res.status(500).json({ error: "Failed to place order" });
    }
  });

  app.get("/api/day-trading/positions", async (_req: Request, res: Response) => {
    try {
      const positions = await getIbkrPositions();
      res.json(positions);
    } catch (error) {
      console.error("Error fetching positions:", error);
      res.status(500).json({ error: "Failed to fetch positions" });
    }
  });

  const cancelOrderSchema = z.object({
    orderId: z.number().int().positive(),
  });

  app.post("/api/day-trading/cancel-order", validateBody(cancelOrderSchema), async (req: Request, res: Response) => {
    try {
      const { orderId } = req.body;

      const order = await storage.getIbkrOrder(orderId);
      if (!order) {
        return res.status(404).json({ error: "Order not found" });
      }

      if (!order.ibkrOrderId) {
        return res.status(400).json({ error: "Order has no IBKR order ID" });
      }

      const cancelResult = await cancelIbkrOrder(order.ibkrOrderId);

      const updated = await storage.updateIbkrOrder(orderId, {
        status: "cancelled",
        notes: cancelResult.message,
      });

      res.json(updated);
    } catch (error) {
      console.error("Error cancelling order:", error);
      res.status(500).json({ error: "Failed to cancel order" });
    }
  });

  return httpServer;
}

// ==================== AI ANALYSIS ENGINE ====================

import OpenAI from "openai";
import * as langflow from "./services/langflow";

const openai = new OpenAI({ 
  apiKey: process.env.OPENAI_API_KEY 
});

const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";

async function checkOllamaHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`, {
      method: "GET",
      signal: AbortSignal.timeout(3000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function getOllamaModels(): Promise<string[]> {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`);
    if (!response.ok) return [];
    const data = await response.json();
    return (data.models || []).map((m: any) => m.name);
  } catch {
    return [];
  }
}

async function runOllamaAnalysis(input: string, model: string = "llama3.1:8b"): Promise<any> {
  const response = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content: `You are a consulting analyst. Analyze the provided information and generate:
1. Key hypotheses with confidence scores (0-100%)
2. Value levers with impact ranges
3. A brief executive summary

IMPORTANT: Respond ONLY with valid JSON with keys: hypotheses, valueLevers, executiveSummary`
        },
        {
          role: "user",
          content: input
        }
      ],
      stream: false,
      format: "json",
    }),
  });

  if (!response.ok) {
    throw new Error(`Ollama request failed: ${response.statusText}`);
  }

  const data = await response.json();
  const content = data.message?.content || "{}";
  return JSON.parse(content);
}

async function runConsultingAnalysis(input: string): Promise<any> {
  const ollamaAvailable = await checkOllamaHealth();
  if (ollamaAvailable) {
    try {
      const models = await getOllamaModels();
      const preferredModel = models.find(m => m.includes("70b")) 
        || models.find(m => m.includes("llama")) 
        || models[0];
      
      if (preferredModel) {
        console.log(`Using local Ollama model: ${preferredModel}`);
        return await runOllamaAnalysis(input, preferredModel);
      }
    } catch (ollamaError) {
      console.log("Ollama analysis failed, falling back to OpenAI:", ollamaError);
    }
  }

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `You are a consulting analyst. Analyze the provided information and generate:
1. Key hypotheses with confidence scores (0-100%)
2. Value levers with impact ranges
3. A brief executive summary

Format your response as JSON with keys: hypotheses, valueLevers, executiveSummary`
      },
      {
        role: "user",
        content: input
      }
    ],
    response_format: { type: "json_object" },
    max_tokens: 2000,
  });

  const content = response.choices[0]?.message?.content || "{}";
  return JSON.parse(content);
}

async function storeFinancialItems(tickerId: number, items: any[], dataType: string, period: string | null = "annual") {
  for (const item of items) {
    await storage.createFinancialData({
      tickerId,
      dataType,
      period,
      fiscalYear: item.fiscalYear || item.calendarYear || item.date?.substring(0, 4) || null,
      fiscalQuarter: null,
      data: item,
    });
  }
}

async function storeAllFinancialData(tickerId: number, data: Awaited<ReturnType<typeof fmp.pullAllFinancialData>>) {
  const dataMap: Array<[string, any[], string | null]> = [
    ["income_statement", data.incomeStatements, "annual"],
    ["balance_sheet", data.balanceSheets, "annual"],
    ["cash_flow", data.cashFlows, "annual"],
    ["key_metrics", data.keyMetrics, "annual"],
    ["ratios", data.ratios, "annual"],
    ["earnings", data.earnings, null],
    ["key_metrics_ttm", data.keyMetricsTTM, "ttm"],
    ["ratios_ttm", data.ratiosTTM, "ttm"],
    ["enterprise_values", data.enterpriseValues, "annual"],
    ["owner_earnings", data.ownerEarnings, "annual"],
    ["dcf", data.dcf, null],
    ["company_rating", data.companyRating, null],
    ["historical_rating", data.historicalRating, null],
    ["financial_score", data.financialScore, null],
    ["analyst_estimates", data.analystEstimates, "annual"],
    ["price_target", data.priceTarget, null],
    ["analyst_recommendations", data.analystRecommendations, null],
    ["earnings_calendar", data.earningsCalendar, null],
    ["institutional_ownership", data.institutionalOwnership, null],
    ["dividends", data.dividends, null],
    ["stock_news", data.stockNews, null],
    ["press_releases", data.pressReleases, null],
    ["social_sentiment", data.socialSentiment, null],
    ["esg_ratings", data.esgRatings, null],
    ["sec_filings", data.secFilings, null],
    ["full_financial_statement", data.fullFinancialStatement, "annual"],
    ["earnings_transcripts", data.earningsTranscripts, null],
  ];

  const counts: Record<string, number> = {};
  for (const [dataType, items, period] of dataMap) {
    if (items && items.length > 0) {
      await storeFinancialItems(tickerId, items, dataType, period);
      counts[dataType] = items.length;
    }
  }

  for (const p of data.prices) {
    await storage.createPriceHistory({
      tickerId,
      date: p.date,
      open: p.open,
      high: p.high,
      low: p.low,
      close: p.close,
      volume: p.volume,
      adjClose: p.adjClose,
    });
  }
  counts["price_history"] = data.prices.length;

  return counts;
}

async function fetchTickerDataInBackground(tickerId: number, symbol: string) {
  try {
    await storage.updateTicker(tickerId, { dataStatus: "fetching" } as any);

    const data = await fmp.pullAllFinancialData(symbol);

    await storage.deleteFinancialDataByTicker(tickerId);
    await storage.deletePriceHistoryByTicker(tickerId);

    const counts = await storeAllFinancialData(tickerId, data);

    await storage.updateTicker(tickerId, {
      lastDataPull: new Date(),
      dataStatus: "ready",
      price: data.profile?.price || undefined,
      marketCap: data.profile?.marketCap || undefined,
      changesPercentage: data.profile?.changePercentage || undefined,
    } as any);

    console.log(`Background data fetch complete for ticker ${symbol} (id: ${tickerId}):`, counts);
  } catch (error) {
    console.error(`Background data fetch failed for ticker ${symbol}:`, error);
    await storage.updateTicker(tickerId, { dataStatus: "error" } as any);
  }
}

function safeNum(val: any, decimals = 1): string {
  if (val === null || val === undefined || isNaN(val)) return "N/A";
  return typeof val === "number" ? val.toFixed(decimals) : String(val);
}

function safeMil(val: any): string {
  if (val === null || val === undefined || isNaN(val)) return "N/A";
  return `$${(val / 1e6).toFixed(0)}M`;
}

async function buildTickerContext(tickerId: number): Promise<string> {
  const ticker = await storage.getTicker(tickerId);
  if (!ticker) return "";

  let context = `=== ${ticker.symbol} (${ticker.companyName}) ===\n`;
  context += `Sector: ${ticker.sector || "N/A"} | Industry: ${ticker.industry || "N/A"}\n`;
  context += `Price: $${ticker.price || "N/A"} | Market Cap: $${ticker.marketCap ? (ticker.marketCap / 1e9).toFixed(1) + "B" : "N/A"}\n`;

  const financials = await storage.getFinancialDataByTicker(tickerId);

  const getItems = (type: string, limit = 3) => financials.filter(f => f.dataType === type).slice(0, limit);

  const incomeStmts = getItems("income_statement", 3);
  if (incomeStmts.length > 0) {
    context += "\nIncome Statements (recent):\n";
    for (const stmt of incomeStmts) {
      const d = stmt.data as any;
      context += `  ${d.date || stmt.fiscalYear}: Revenue=${safeMil(d.revenue)}, Net Income=${safeMil(d.netIncome)}, EPS=$${safeNum(d.eps, 2)}, Gross Profit=${safeMil(d.grossProfit)}\n`;
    }
  }

  const balanceSheets = getItems("balance_sheet", 3);
  if (balanceSheets.length > 0) {
    context += "\nBalance Sheets (recent):\n";
    for (const stmt of balanceSheets) {
      const d = stmt.data as any;
      context += `  ${d.date || stmt.fiscalYear}: Total Assets=${safeMil(d.totalAssets)}, Total Debt=${safeMil(d.totalDebt)}, Cash=${safeMil(d.cashAndCashEquivalents)}\n`;
    }
  }

  const cashFlows = getItems("cash_flow", 3);
  if (cashFlows.length > 0) {
    context += "\nCash Flows (recent):\n";
    for (const stmt of cashFlows) {
      const d = stmt.data as any;
      context += `  ${d.date || stmt.fiscalYear}: Operating CF=${safeMil(d.operatingCashFlow)}, CapEx=${safeMil(d.capitalExpenditure)}, Free CF=${safeMil(d.freeCashFlow)}\n`;
    }
  }

  const keyMetrics = getItems("key_metrics", 2);
  if (keyMetrics.length > 0) {
    context += "\nKey Metrics:\n";
    for (const m of keyMetrics) {
      const d = m.data as any;
      context += `  ${d.date || m.fiscalYear}: P/E=${safeNum(d.peRatio)}, ROE=${safeNum(d.roe ? d.roe * 100 : null)}%, Debt/Equity=${safeNum(d.debtToEquity, 2)}\n`;
    }
  }

  const ratios = getItems("ratios", 2);
  if (ratios.length > 0) {
    context += "\nFinancial Ratios:\n";
    for (const r of ratios) {
      const d = r.data as any;
      context += `  ${d.date || r.fiscalYear}: Gross Margin=${safeNum(d.grossProfitMargin ? d.grossProfitMargin * 100 : null)}%, Net Margin=${safeNum(d.netProfitMargin ? d.netProfitMargin * 100 : null)}%, Current Ratio=${safeNum(d.currentRatio, 2)}\n`;
    }
  }

  const earnings = getItems("earnings", 5);
  if (earnings.length > 0) {
    context += "\nEarnings Surprises:\n";
    for (const e of earnings) {
      const d = e.data as any;
      context += `  ${d.date}: Actual EPS=$${safeNum(d.actualEarningResult, 2)}, Estimated=$${safeNum(d.estimatedEarning, 2)}\n`;
    }
  }

  const dcf = getItems("dcf", 1);
  if (dcf.length > 0) {
    const d = dcf[0].data as any;
    context += `\nDCF Valuation: Intrinsic Value=$${safeNum(d.dcf, 2)}, Stock Price=$${safeNum(d.stockPrice, 2)}\n`;
  }

  const rating = getItems("company_rating", 1);
  if (rating.length > 0) {
    const d = rating[0].data as any;
    context += `\nCompany Rating: ${d.rating || "N/A"} (Score: ${d.ratingScore || "N/A"}) - DCF: ${d.ratingDetailsDCFRecommendation || "N/A"}, ROE: ${d.ratingDetailsROERecommendation || "N/A"}, P/E: ${d.ratingDetailsPERecommendation || "N/A"}\n`;
  }

  const score = getItems("financial_score", 1);
  if (score.length > 0) {
    const d = score[0].data as any;
    context += `\nFinancial Score: Altman=${safeNum(d.altmanZScore, 2)}, Piotroski=${safeNum(d.piotroskiScore, 0)}\n`;
  }

  const ev = getItems("enterprise_values", 2);
  if (ev.length > 0) {
    context += "\nEnterprise Values:\n";
    for (const item of ev) {
      const d = item.data as any;
      context += `  ${d.date || item.fiscalYear}: EV=${safeMil(d.enterpriseValue)}, EV/Revenue=${safeNum(d.evToRevenue, 2)}, EV/EBITDA=${safeNum(d.evToEbitda, 2)}\n`;
    }
  }

  const estimates = getItems("analyst_estimates", 3);
  if (estimates.length > 0) {
    context += "\nAnalyst Estimates:\n";
    for (const item of estimates) {
      const d = item.data as any;
      context += `  ${d.date || item.fiscalYear}: Est. Revenue=${safeMil(d.estimatedRevenueAvg)}, Est. EPS=$${safeNum(d.estimatedEpsAvg, 2)}\n`;
    }
  }

  const targets = getItems("price_target", 5);
  if (targets.length > 0) {
    context += "\nAnalyst Price Targets (recent):\n";
    for (const item of targets) {
      const d = item.data as any;
      context += `  ${d.publishedDate || "N/A"}: ${d.analystName || "Analyst"} (${d.analystCompany || "N/A"}) - Target=$${safeNum(d.priceTarget, 2)} (was $${safeNum(d.adjPriceTarget || d.priceWhenPosted, 2)})\n`;
    }
  }

  const recs = getItems("analyst_recommendations", 3);
  if (recs.length > 0) {
    context += "\nAnalyst Recommendations:\n";
    for (const item of recs) {
      const d = item.data as any;
      context += `  ${d.date || "N/A"}: Buy=${d.analystRatingsBuy || 0}, Hold=${d.analystRatingsHold || 0}, Sell=${d.analystRatingsSell || 0}, Strong Buy=${d.analystRatingsStrongBuy || 0}\n`;
    }
  }

  const ownership = getItems("institutional_ownership", 5);
  if (ownership.length > 0) {
    context += "\nTop Institutional Owners:\n";
    for (const item of ownership) {
      const d = item.data as any;
      context += `  ${d.investorName || d.holder || "Unknown"}: ${safeNum(d.ownershipPercent ? d.ownershipPercent * 100 : d.weight, 2)}% (${d.sharesNumber ? (d.sharesNumber / 1e6).toFixed(1) + "M shares" : "N/A"})\n`;
    }
  }

  const divs = getItems("dividends", 5);
  if (divs.length > 0) {
    context += "\nRecent Dividends:\n";
    for (const item of divs) {
      const d = item.data as any;
      context += `  ${d.date || d.paymentDate || "N/A"}: $${safeNum(d.dividend || d.adjDividend, 4)} per share\n`;
    }
  }

  const esg = getItems("esg_ratings", 1);
  if (esg.length > 0) {
    const d = esg[0].data as any;
    context += `\nESG Rating: Environment=${safeNum(d.environmentalScore, 0)}, Social=${safeNum(d.socialScore, 0)}, Governance=${safeNum(d.governanceScore, 0)}, Total=${safeNum(d.ESGScore || d.totalEsg, 0)}\n`;
  }

  const news = getItems("stock_news", 5);
  if (news.length > 0) {
    context += "\nRecent News Headlines:\n";
    for (const item of news) {
      const d = item.data as any;
      context += `  ${d.publishedDate?.substring(0, 10) || "N/A"}: ${d.title || "N/A"}\n`;
    }
  }

  const transcripts = getItems("earnings_transcripts", 1);
  if (transcripts.length > 0) {
    const d = transcripts[0].data as any;
    context += `\nLatest Earnings Call Transcript (${d.date || "N/A"}, Q${d.period || "?"} ${d.year || ""}):\n`;
    context += `  ${d.content?.substring(0, 2000) || "N/A"}\n`;
  }

  const ownerEarn = getItems("owner_earnings", 2);
  if (ownerEarn.length > 0) {
    context += "\nOwner Earnings:\n";
    for (const item of ownerEarn) {
      const d = item.data as any;
      context += `  ${d.date || item.fiscalYear}: Owner Earnings=${safeMil(d.ownerEarnings)}, Growth Rate=${safeNum(d.growthCapex ? d.growthCapex * 100 : null)}%\n`;
    }
  }

  const prices = await storage.getPriceHistory(tickerId, 60);
  if (prices.length > 0) {
    const latest = prices[0];
    const oldest = prices[prices.length - 1];
    const highPrice = Math.max(...prices.map(p => p.high || 0));
    const lowPrice = Math.min(...prices.filter(p => p.low && p.low > 0).map(p => p.low!));
    context += `\nPrice History (${prices.length} days): $${oldest?.close?.toFixed(2)} -> $${latest?.close?.toFixed(2)}\n`;
    context += `  Period High: $${highPrice.toFixed(2)}, Low: $${lowPrice.toFixed(2)}\n`;
  }

  return context;
}

function parseConfidence(raw: unknown): number {
  if (raw == null) return 60;
  if (typeof raw === "number") return Math.max(0, Math.min(100, Math.round(raw)));
  if (typeof raw !== "string") return 60;

  const s = raw.trim();

  const numMatch = s.match(/(\d+)/);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    if (num >= 0 && num <= 100) return num;
  }

  const textMap: Record<string, number> = {
    "very low": 15, "low": 25,
    "medium-low": 35, "moderate-low": 35, "below average": 35,
    "medium": 50, "moderate": 50, "neutral": 50, "average": 50,
    "medium-high": 65, "moderate-high": 65, "above average": 65,
    "high": 75, "strong": 85,
    "very high": 90, "very strong": 95,
  };
  const lower = s.toLowerCase().replace(/\s*confidence\s*/gi, "").replace(/[^a-z\s-]/g, "").trim();
  return textMap[lower] ?? 50;
}

async function runTickerAnalysis(analysisId: number, tickerId: number, symbol: string, analysisType: string, question?: string) {
  try {
    await storage.updateAnalysis(analysisId, { status: "running" });

    const context = await buildTickerContext(tickerId);

    if (!context) {
      await storage.updateAnalysis(analysisId, {
        status: "failed",
        result: "No financial data available for this ticker. Please pull data first.",
      });
      return;
    }

    let systemPrompt: string;
    let userPrompt: string;

    if (analysisType === "consulting") {
      systemPrompt = `You are a senior management consultant performing a company diagnostic. Analyze the financial data and provide:
1. Executive Summary (2-3 paragraphs)
2. Key Hypotheses with confidence scores (0-100%)
3. Value Levers with potential impact ranges
4. Risks and mitigations
5. Strategic recommendations

Format your response as JSON with keys: executiveSummary, hypotheses, valueLevers, risks, overallConfidence`;

      userPrompt = question
        ? `FINANCIAL DATA:\n${context}\n\nSPECIFIC QUESTION: ${question}\n\nProvide a comprehensive consulting diagnostic.`
        : `FINANCIAL DATA:\n${context}\n\nProvide a comprehensive consulting diagnostic for this company.`;
    } else {
      systemPrompt = `You are an expert financial analyst and trading advisor. Analyze the financial data and provide:
1. Investment Thesis (bull and bear case)
2. Buy/Sell/Hold recommendation with confidence
3. Price targets (base, bull, bear scenarios)
4. Key risks and catalysts
5. Technical analysis observations

Format your response as JSON with keys: investmentThesis, recommendation, priceTargets, risks, catalysts, technicalAnalysis, overallConfidence`;

      userPrompt = question
        ? `FINANCIAL DATA:\n${context}\n\nSPECIFIC QUESTION: ${question}\n\nProvide detailed trading analysis.`
        : `FINANCIAL DATA:\n${context}\n\nProvide a comprehensive trading analysis with buy/sell signals and price targets.`;
    }

    let analysisResult: any;
    const ollamaAvailable = await checkOllamaHealth();

    if (ollamaAvailable) {
      try {
        const models = await getOllamaModels();
        const preferredModel = models.find(m => m.includes("70b")) 
          || models.find(m => m.includes("llama")) 
          || models[0];
        
        if (preferredModel) {
          console.log(`Running ${analysisType} analysis for ${symbol} with Ollama model: ${preferredModel}`);
          const ollamaResponse = await fetch(`${OLLAMA_URL}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: preferredModel,
              messages: [
                { role: "system", content: systemPrompt + "\nAlways respond with valid JSON only, no markdown formatting." },
                { role: "user", content: userPrompt }
              ],
              stream: false,
              format: "json",
            }),
          });
          
          if (ollamaResponse.ok) {
            const ollamaData = await ollamaResponse.json();
            analysisResult = JSON.parse(ollamaData.message?.content || "{}");
          } else {
            throw new Error("Ollama response not OK");
          }
        } else {
          throw new Error("No Ollama models available");
        }
      } catch (ollamaErr) {
        console.log(`Ollama ${analysisType} analysis failed for ${symbol}, falling back to OpenAI:`, ollamaErr);
      }
    }

    if (!analysisResult) {
      if (!process.env.OPENAI_API_KEY) {
        await storage.updateAnalysis(analysisId, {
          status: "failed",
          result: "No AI model available. Please ensure Ollama is running or OPENAI_API_KEY is set.",
        });
        return;
      }

      console.log(`Running ${analysisType} analysis for ${symbol} with OpenAI`);
      const completion = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt + "\nAlways respond with valid JSON only, no markdown formatting." },
          { role: "user", content: userPrompt }
        ],
        response_format: { type: "json_object" },
        max_completion_tokens: 4096,
      });
      analysisResult = JSON.parse(completion.choices[0]?.message?.content || "{}");
    }

    const confidence = parseConfidence(analysisResult.overallConfidence ?? analysisResult.confidence);

    await storage.updateAnalysis(analysisId, {
      status: "completed",
      result: JSON.stringify(analysisResult),
      confidence,
    });

    console.log(`${analysisType} analysis completed for ${symbol} (analysis id: ${analysisId})`);
  } catch (error) {
    console.error(`Analysis failed for ${symbol}:`, error);
    await storage.updateAnalysis(analysisId, {
      status: "failed",
      result: error instanceof Error ? error.message : "Analysis failed",
    });
  }
}
