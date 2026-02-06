import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertProjectSchema, insertDocumentSchema, insertRunSchema, insertTickerSchema, insertTradingSignalSchema, insertIbkrOrderSchema } from "@shared/schema";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import * as fmp from "./services/fmp";
import { spawn, ChildProcess } from "child_process";

// Track Langflow server process
let langflowProcess: ChildProcess | null = null;
let langflowStarting = false;

// Track OpenClaw gateway process
let openclawProcess: ChildProcess | null = null;
let openclawStarting = false;
const OPENCLAW_PORT = 18789;

// Validation middleware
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

// Rate limiting (simple in-memory)
const requestCounts = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 100;
const RATE_WINDOW = 60000; // 1 minute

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
  // Apply rate limiting to all API routes
  app.use("/api", rateLimit);

  // ==================== PROJECTS ====================
  
  // Get all projects
  app.get("/api/projects", async (req: Request, res: Response) => {
    try {
      const tenantId = (req.query.tenantId as string) || "default";
      const projects = await storage.getAllProjects(tenantId);
      res.json(projects);
    } catch (error) {
      console.error("Error fetching projects:", error);
      res.status(500).json({ error: "Failed to fetch projects" });
    }
  });

  // Get single project
  app.get("/api/projects/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const project = await storage.getProject(id);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }
      res.json(project);
    } catch (error) {
      console.error("Error fetching project:", error);
      res.status(500).json({ error: "Failed to fetch project" });
    }
  });

  // Create project
  app.post("/api/projects", validateBody(insertProjectSchema), async (req: Request, res: Response) => {
    try {
      const project = await storage.createProject(req.body);
      res.status(201).json(project);
    } catch (error) {
      console.error("Error creating project:", error);
      res.status(500).json({ error: "Failed to create project" });
    }
  });

  // Update project - with field validation
  const updateProjectSchema = z.object({
    name: z.string().optional(),
    clientName: z.string().optional(),
    industry: z.string().optional(),
    description: z.string().optional(),
    mode: z.enum(["pre", "deep"]).optional(),
    status: z.enum(["draft", "analyzing", "review", "complete"]).optional(),
  });

  app.patch("/api/projects/:id", validateBody(updateProjectSchema), async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const tenantId = (req.query.tenantId as string) || "default";
      
      // Verify tenant ownership
      const existing = await storage.getProject(id);
      if (!existing) {
        return res.status(404).json({ error: "Project not found" });
      }
      if (existing.tenantId !== tenantId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const project = await storage.updateProject(id, req.body);
      res.json(project);
    } catch (error) {
      console.error("Error updating project:", error);
      res.status(500).json({ error: "Failed to update project" });
    }
  });

  // Delete project - with tenant verification
  app.delete("/api/projects/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const tenantId = (req.query.tenantId as string) || "default";
      
      // Verify tenant ownership
      const existing = await storage.getProject(id);
      if (!existing) {
        return res.status(404).json({ error: "Project not found" });
      }
      if (existing.tenantId !== tenantId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      await storage.deleteProject(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting project:", error);
      res.status(500).json({ error: "Failed to delete project" });
    }
  });

  // ==================== DOCUMENTS ====================
  
  // Get documents for a project
  app.get("/api/projects/:id/documents", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const documents = await storage.getDocumentsByProject(projectId);
      res.json(documents);
    } catch (error) {
      console.error("Error fetching documents:", error);
      res.status(500).json({ error: "Failed to fetch documents" });
    }
  });

  // Add document to project
  app.post("/api/projects/:id/documents", validateBody(insertDocumentSchema.omit({ projectId: true })), async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const document = await storage.createDocument({ ...req.body, projectId });
      res.status(201).json(document);
    } catch (error) {
      console.error("Error creating document:", error);
      res.status(500).json({ error: "Failed to create document" });
    }
  });

  // Update document - with validation
  const updateDocumentSchema = z.object({
    name: z.string().optional(),
    status: z.enum(["pending", "processing", "ready", "error"]).optional(),
    content: z.string().optional(),
    extractedText: z.string().optional(),
  });

  app.patch("/api/documents/:id", validateBody(updateDocumentSchema), async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const document = await storage.updateDocument(id, req.body);
      if (!document) {
        return res.status(404).json({ error: "Document not found" });
      }
      res.json(document);
    } catch (error) {
      console.error("Error updating document:", error);
      res.status(500).json({ error: "Failed to update document" });
    }
  });

  // Delete document
  app.delete("/api/documents/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteDocument(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting document:", error);
      res.status(500).json({ error: "Failed to delete document" });
    }
  });

  // ==================== RUNS ====================
  
  // Get runs for a project
  app.get("/api/projects/:id/runs", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const runs = await storage.getRunsByProject(projectId);
      res.json(runs);
    } catch (error) {
      console.error("Error fetching runs:", error);
      res.status(500).json({ error: "Failed to fetch runs" });
    }
  });

  // Get single run
  app.get("/api/runs/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const run = await storage.getRun(id);
      if (!run) {
        return res.status(404).json({ error: "Run not found" });
      }
      res.json(run);
    } catch (error) {
      console.error("Error fetching run:", error);
      res.status(500).json({ error: "Failed to fetch run" });
    }
  });

  // Start a new run (analysis) - with validation
  const createRunSchema = z.object({
    mode: z.enum(["pre", "deep"]).optional().default("pre"),
  });

  app.post("/api/projects/:id/runs", validateBody(createRunSchema), async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const { mode = "pre" } = req.body;
      
      // Create run with pending status
      const run = await storage.createRun({
        projectId,
        mode,
        status: "pending",
        progress: 0,
        progressMessage: "Initializing analysis...",
      });

      // Update project status
      await storage.updateProject(projectId, { status: "analyzing" });

      // Start async analysis (non-blocking)
      runAnalysis(run.id, projectId, mode).catch(console.error);

      res.status(201).json(run);
    } catch (error) {
      console.error("Error starting run:", error);
      res.status(500).json({ error: "Failed to start analysis" });
    }
  });

  // Get artifact for a run
  app.get("/api/runs/:id/artifact", async (req: Request, res: Response) => {
    try {
      const runId = parseInt(req.params.id);
      const artifact = await storage.getArtifactByRun(runId);
      if (!artifact) {
        return res.status(404).json({ error: "Artifact not found" });
      }
      res.json(artifact);
    } catch (error) {
      console.error("Error fetching artifact:", error);
      res.status(500).json({ error: "Failed to fetch artifact" });
    }
  });

  // ==================== ARTIFACTS ====================
  
  // Get artifacts for a project
  app.get("/api/projects/:id/artifacts", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const artifacts = await storage.getArtifactsByProject(projectId);
      res.json(artifacts);
    } catch (error) {
      console.error("Error fetching artifacts:", error);
      res.status(500).json({ error: "Failed to fetch artifacts" });
    }
  });

  // Get single artifact
  app.get("/api/artifacts/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const artifact = await storage.getArtifact(id);
      if (!artifact) {
        return res.status(404).json({ error: "Artifact not found" });
      }
      res.json(artifact);
    } catch (error) {
      console.error("Error fetching artifact:", error);
      res.status(500).json({ error: "Failed to fetch artifact" });
    }
  });

  // Update artifact (for human review) - with validation
  const updateArtifactSchema = z.object({
    humanReviewed: z.boolean().optional(),
    clientReady: z.boolean().optional(),
    reviewNotes: z.string().optional(),
  });

  app.patch("/api/artifacts/:id", validateBody(updateArtifactSchema), async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const artifact = await storage.updateArtifact(id, req.body);
      if (!artifact) {
        return res.status(404).json({ error: "Artifact not found" });
      }
      res.json(artifact);
    } catch (error) {
      console.error("Error updating artifact:", error);
      res.status(500).json({ error: "Failed to update artifact" });
    }
  });

  // ==================== LANGFLOW ====================
  
  // Check Langflow health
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

  // Start Langflow server
  app.post("/api/langflow/start", async (req: Request, res: Response) => {
    try {
      // In Docker mode, Langflow runs as a separate container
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

      // Check if already running
      if (langflowProcess && !langflowProcess.killed) {
        return res.json({ success: true, message: "Langflow server is already running" });
      }

      if (langflowStarting) {
        return res.json({ success: true, message: "Langflow server is starting" });
      }

      langflowStarting = true;

      // Start the Langflow server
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

      // Wait a moment for the process to start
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

  // Stop Langflow server
  app.post("/api/langflow/stop", async (req: Request, res: Response) => {
    try {
      // In Docker mode, Langflow is managed by Docker Compose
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
      
      // Wait a moment for graceful shutdown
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

  // List available Langflow flows
  app.get("/api/langflow/flows", async (req: Request, res: Response) => {
    try {
      const flows = await langflow.listFlows();
      res.json(flows);
    } catch (error) {
      console.error("Error listing flows:", error);
      res.status(500).json({ error: "Failed to list flows" });
    }
  });

  // Execute a Langflow flow
  const flowRunSchema = z.object({
    input_value: z.string().min(1, "Input value is required"),
    output_type: z.string().optional(),
    input_type: z.string().optional(),
    tweaks: z.record(z.any()).optional(),
  });

  app.post("/api/langflow/flows/:flowId/run", async (req: Request, res: Response) => {
    try {
      const { flowId } = req.params;
      
      // Validate request body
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

  // Check Ollama health and list models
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

  // Check OpenClaw health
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

  // Start OpenClaw gateway
  app.post("/api/openclaw/start", async (req: Request, res: Response) => {
    try {
      if (openclawProcess && !openclawProcess.killed) {
        return res.json({ success: true, message: "OpenClaw gateway is already running" });
      }

      if (openclawStarting) {
        return res.json({ success: true, message: "OpenClaw gateway is starting" });
      }

      openclawStarting = true;

      // Start OpenClaw gateway using npx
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

  // Stop OpenClaw gateway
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

  // Webhook for OpenClaw to trigger Langflow analysis
  // Requires X-Webhook-Secret header for authentication
  const WEBHOOK_SECRET = process.env.OPENCLAW_WEBHOOK_SECRET || "consulting-engine-webhook-secret";
  
  const ALLOWED_FLOWS = ["consulting-analysis", "hypothesis-generator", "value-lever-identifier", "executive-synthesizer"];
  
  const webhookSchema = z.object({
    action: z.string(),
    input: z.string().max(10000, "Input too long"),
    flow: z.string().optional(),
    projectId: z.number().optional(),
  });

  app.post("/api/openclaw/webhook", async (req: Request, res: Response) => {
    try {
      // Verify webhook secret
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

      const { action, input, flow, projectId } = parseResult.data;
      
      // Validate flow ID if provided
      if (flow && !ALLOWED_FLOWS.includes(flow)) {
        return res.status(400).json({ error: "Invalid flow ID. Allowed flows: " + ALLOWED_FLOWS.join(", ") });
      }

      if (action === "analyze") {
        // Trigger Langflow multi-agent analysis
        const isLangflowHealthy = await langflow.checkHealth();

        if (isLangflowHealthy && flow) {
          // Use Langflow if available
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
          // Fallback to direct OpenAI analysis
          const result = await runConsultingAnalysis(input);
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
        marketCap: profile?.mktCap || null,
        price: profile?.price || null,
        changesPercentage: profile ? parseFloat(profile.changesPercentage) : null,
        isActive: true,
        lastDataPull: null,
      });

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

      if (data.incomeStatements.length > 0) {
        for (const stmt of data.incomeStatements) {
          await storage.createFinancialData({
            tickerId,
            dataType: "income_statement",
            period: "annual",
            fiscalYear: stmt.calendarYear || stmt.date?.substring(0, 4),
            fiscalQuarter: null,
            data: stmt,
          });
        }
      }

      if (data.balanceSheets.length > 0) {
        for (const stmt of data.balanceSheets) {
          await storage.createFinancialData({
            tickerId,
            dataType: "balance_sheet",
            period: "annual",
            fiscalYear: stmt.calendarYear || stmt.date?.substring(0, 4),
            fiscalQuarter: null,
            data: stmt,
          });
        }
      }

      if (data.cashFlows.length > 0) {
        for (const stmt of data.cashFlows) {
          await storage.createFinancialData({
            tickerId,
            dataType: "cash_flow",
            period: "annual",
            fiscalYear: stmt.calendarYear || stmt.date?.substring(0, 4),
            fiscalQuarter: null,
            data: stmt,
          });
        }
      }

      if (data.keyMetrics.length > 0) {
        for (const item of data.keyMetrics) {
          await storage.createFinancialData({
            tickerId,
            dataType: "key_metrics",
            period: "annual",
            fiscalYear: item.calendarYear || item.date?.substring(0, 4),
            fiscalQuarter: null,
            data: item,
          });
        }
      }

      if (data.ratios.length > 0) {
        for (const item of data.ratios) {
          await storage.createFinancialData({
            tickerId,
            dataType: "ratios",
            period: "annual",
            fiscalYear: item.calendarYear || item.date?.substring(0, 4),
            fiscalQuarter: null,
            data: item,
          });
        }
      }

      if (data.earnings.length > 0) {
        for (const item of data.earnings) {
          await storage.createFinancialData({
            tickerId,
            dataType: "earnings",
            period: null,
            fiscalYear: item.date?.substring(0, 4) || null,
            fiscalQuarter: null,
            data: item,
          });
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

      await storage.updateTicker(tickerId, {
        lastDataPull: new Date(),
        price: data.profile?.price || ticker.price,
        marketCap: data.profile?.mktCap || ticker.marketCap,
        changesPercentage: data.profile ? parseFloat(data.profile.changesPercentage) : ticker.changesPercentage,
      } as any);

      res.json({
        success: true,
        counts: {
          incomeStatements: data.incomeStatements.length,
          balanceSheets: data.balanceSheets.length,
          cashFlows: data.cashFlows.length,
          keyMetrics: data.keyMetrics.length,
          ratios: data.ratios.length,
          earnings: data.earnings.length,
          priceHistory: data.prices.length,
        },
      });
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

  // ==================== AI ANALYSIS (TRADING) ====================

  app.post("/api/trading/analyze", async (req: Request, res: Response) => {
    try {
      const { tickerIds, question } = req.body;
      if (!tickerIds?.length) return res.status(400).json({ error: "Provide at least one ticker ID" });

      let context = "";
      for (const tickerId of tickerIds) {
        const ticker = await storage.getTicker(tickerId);
        if (!ticker) continue;

        context += `\n\n=== ${ticker.symbol} (${ticker.companyName}) ===\n`;
        context += `Sector: ${ticker.sector || "N/A"} | Industry: ${ticker.industry || "N/A"}\n`;
        context += `Price: $${ticker.price || "N/A"} | Market Cap: $${ticker.marketCap ? (ticker.marketCap / 1e9).toFixed(1) + "B" : "N/A"}\n`;

        const financials = await storage.getFinancialDataByTicker(tickerId);
        const incomeStmts = financials.filter(f => f.dataType === "income_statement").slice(0, 3);
        const keyMetrics = financials.filter(f => f.dataType === "key_metrics").slice(0, 2);
        const ratios = financials.filter(f => f.dataType === "ratios").slice(0, 2);

        if (incomeStmts.length > 0) {
          context += "\nIncome Statements (recent):\n";
          for (const stmt of incomeStmts) {
            const d = stmt.data as any;
            context += `  ${d.date || stmt.fiscalYear}: Revenue=$${(d.revenue/1e6).toFixed(0)}M, Net Income=$${(d.netIncome/1e6).toFixed(0)}M, EPS=$${d.eps}\n`;
          }
        }

        if (keyMetrics.length > 0) {
          context += "\nKey Metrics:\n";
          for (const m of keyMetrics) {
            const d = m.data as any;
            context += `  ${d.date || m.fiscalYear}: P/E=${d.peRatio?.toFixed(1)}, ROE=${(d.roe * 100)?.toFixed(1)}%, Debt/Equity=${d.debtToEquity?.toFixed(2)}\n`;
          }
        }

        if (ratios.length > 0) {
          context += "\nFinancial Ratios:\n";
          for (const r of ratios) {
            const d = r.data as any;
            context += `  ${d.date || r.fiscalYear}: Gross Margin=${(d.grossProfitMargin * 100)?.toFixed(1)}%, Net Margin=${(d.netProfitMargin * 100)?.toFixed(1)}%, Current Ratio=${d.currentRatio?.toFixed(2)}\n`;
          }
        }

        const prices = await storage.getPriceHistory(tickerId, 30);
        if (prices.length > 0) {
          const latest = prices[0];
          const oldest = prices[prices.length - 1];
          context += `\nPrice (30 days): $${oldest?.close?.toFixed(2)} -> $${latest?.close?.toFixed(2)}\n`;
        }
      }

      const prompt = question || "Provide a comprehensive analysis of these companies including investment thesis, risks, and trading recommendations.";

      const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
      let analysis = "";

      try {
        const ollamaResponse = await fetch(`${OLLAMA_URL}/api/generate`, {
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
        const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        const completion = await openai.chat.completions.create({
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

  return httpServer;
}

// ==================== AI ANALYSIS ENGINE ====================

import OpenAI from "openai";
import * as langflow from "./services/langflow";

// Using user's own OpenAI API key
const openai = new OpenAI({ 
  apiKey: process.env.OPENAI_API_KEY 
});

// Ollama URL for local model inference
const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";

// Check if Ollama is available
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

// Get available Ollama models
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

// Run analysis using local Ollama model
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

// Quick consulting analysis for webhook calls
// Tries: 1) Ollama (local, free) 2) OpenAI (cloud, paid)
async function runConsultingAnalysis(input: string): Promise<any> {
  // Try local Ollama first (free, no API costs)
  const ollamaAvailable = await checkOllamaHealth();
  if (ollamaAvailable) {
    try {
      const models = await getOllamaModels();
      // Prefer larger models for better analysis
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

  // Fallback to OpenAI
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

async function runAnalysis(runId: number, projectId: number, mode: string) {
  try {
    // Update to running
    await storage.updateRun(runId, {
      status: "running",
      startedAt: new Date(),
      progress: 5,
      progressMessage: "Starting document analysis...",
    });

    // Get project and documents
    const project = await storage.getProject(projectId);
    const documents = await storage.getDocumentsByProject(projectId);

    // Simulate document content (in production, this would be from Google Drive)
    const documentContent = documents.length > 0 
      ? documents.map(d => d.content || `Document: ${d.name}`).join("\n\n")
      : getSampleDocumentContent(project?.clientName || "Sample Company");

    // Step 1: Extract and analyze (15%)
    await storage.updateRun(runId, { 
      progress: 15, 
      progressMessage: "Extracting document content..." 
    });

    // Check if Langflow is available for multi-agent processing
    const langflowAvailable = await langflow.checkHealth();
    
    if (langflowAvailable) {
      // Use Langflow multi-agent system
      await storage.updateRun(runId, { 
        progress: 25, 
        progressMessage: "Langflow agents analyzing document..." 
      });
      
      try {
        const result = await langflow.runConsultingAnalysis(documentContent, {
          clientName: project?.clientName || "Unknown",
          industry: project?.industry || "Unknown",
          projectName: project?.name || "Pre-Diagnostic Analysis",
        });

        // Step 4: Create executive summary (75%)
        await storage.updateRun(runId, { 
          progress: 75, 
          progressMessage: "Creating executive summary..." 
        });

        // Step 5: Finalize (90%)
        await storage.updateRun(runId, { 
          progress: 90, 
          progressMessage: "Finalizing artifacts..." 
        });

        // Create artifact from Langflow results
        const artifact = await storage.createArtifact({
          runId,
          projectId,
          executiveSummary: result.executiveSummary,
          hypotheses: result.hypotheses,
          valueLevers: result.valueLevers,
          roadmap: [],
          risks: result.risks,
          assumptions: result.assumptions,
          evidenceMap: result.evidenceMap,
          slideOutline: result.slideOutline,
          overallConfidence: result.overallConfidence,
          humanReviewed: false,
          clientReady: false,
        });

        // Complete run
        await storage.updateRun(runId, {
          status: "completed",
          progress: 100,
          progressMessage: "Analysis complete (Langflow agents)",
          completedAt: new Date(),
        });

        await storage.updateProject(projectId, { status: "review" });
        console.log(`Analysis completed via Langflow for run ${runId}, artifact ${artifact.id}`);
        return;
      } catch (langflowError) {
        console.log("Langflow execution failed, falling back to direct OpenAI:", langflowError);
        await storage.updateRun(runId, { 
          progressMessage: "Falling back to direct AI analysis..." 
        });
      }
    }

    // Fallback: Try Ollama (local) first, then OpenAI
    const ollamaAvailable = await checkOllamaHealth();
    const aiSource = ollamaAvailable ? "Ollama (local)" : "OpenAI";
    
    // Step 2: Generate hypotheses (35%)
    await storage.updateRun(runId, { 
      progress: 35, 
      progressMessage: `Generating business hypotheses via ${aiSource}...` 
    });

    // Step 3: Identify value levers (55%)
    await storage.updateRun(runId, { 
      progress: 55, 
      progressMessage: `Identifying value levers via ${aiSource}...` 
    });

    // Call AI for comprehensive analysis
    const analysisPrompt = `You are a senior management consultant analyzing company documents for a pre-diagnostic assessment.

COMPANY: ${project?.clientName || "Unknown"}
INDUSTRY: ${project?.industry || "Unknown"}
PROJECT: ${project?.name || "Pre-Diagnostic Analysis"}

DOCUMENT CONTENT:
${documentContent}

Generate a comprehensive consulting diagnostic with the following structure (respond in valid JSON):

{
  "executiveSummary": "A 2-3 paragraph executive summary of key findings and strategic implications",
  
  "hypotheses": [
    {
      "id": "H1",
      "statement": "Clear, testable hypothesis statement",
      "category": "Revenue|Cost|Operations|Strategy|Organization",
      "confidence": 65,
      "evidence": ["Evidence point 1", "Evidence point 2"],
      "assumptions": ["Key assumption 1", "Key assumption 2"]
    }
  ],
  
  "valueLevers": [
    {
      "id": "L1",
      "name": "Lever name",
      "category": "Revenue Growth|Cost Reduction|Working Capital|Operational Excellence",
      "potentialImpact": "Description of potential impact",
      "impactRange": { "low": 1000000, "high": 5000000 },
      "timeToValue": "0-6 months|6-12 months|12-24 months",
      "complexity": "low|medium|high",
      "confidence": 70,
      "evidence": ["Supporting evidence"]
    }
  ],
  
  "evidenceMap": [
    {
      "id": "E1",
      "source": "Document name or section",
      "excerpt": "Relevant quote or data point",
      "relevance": "Why this matters",
      "linkedHypotheses": ["H1"],
      "linkedLevers": ["L1"]
    }
  ],
  
  "slideOutline": [
    {
      "slideNumber": 1,
      "title": "Slide title",
      "keyPoints": ["Point 1", "Point 2", "Point 3"],
      "visualSuggestion": "Chart type or visual element suggestion"
    }
  ],
  
  "assumptions": [
    {
      "id": "A1",
      "statement": "Assumption statement",
      "category": "Financial|Market|Operational",
      "validated": false,
      "validationMethod": "How to validate",
      "source": "Source of assumption"
    }
  ],
  
  "risks": [
    {
      "id": "R1",
      "description": "Risk description",
      "category": "Execution|Market|Financial|Regulatory",
      "likelihood": "low|medium|high",
      "impact": "low|medium|high",
      "mitigation": "Mitigation approach"
    }
  ],
  
  "overallConfidence": 65
}

Generate 4-6 hypotheses, 4-6 value levers, 8-10 evidence items, and a 10-slide outline.
Focus on actionable, evidence-based insights appropriate for a consulting engagement.`;

    let analysisResult: any;
    
    if (ollamaAvailable) {
      // Try Ollama first (free, local)
      try {
        const models = await getOllamaModels();
        const preferredModel = models.find(m => m.includes("70b")) 
          || models.find(m => m.includes("llama")) 
          || models[0];
        
        if (preferredModel) {
          console.log(`Running analysis with local Ollama model: ${preferredModel}`);
          const ollamaResponse = await fetch(`${OLLAMA_URL}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: preferredModel,
              messages: [
                { role: "system", content: "You are an expert management consultant. Always respond with valid JSON only, no markdown formatting." },
                { role: "user", content: analysisPrompt }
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
        console.log("Ollama analysis failed, falling back to OpenAI:", ollamaErr);
        const completion = await openai.chat.completions.create({
          model: "gpt-4o",
          messages: [
            { role: "system", content: "You are an expert management consultant. Always respond with valid JSON only, no markdown formatting." },
            { role: "user", content: analysisPrompt }
          ],
          response_format: { type: "json_object" },
          max_completion_tokens: 4096,
        });
        analysisResult = JSON.parse(completion.choices[0]?.message?.content || "{}");
      }
    } else {
      // Use OpenAI directly
      const completion = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: "You are an expert management consultant. Always respond with valid JSON only, no markdown formatting." },
          { role: "user", content: analysisPrompt }
        ],
        response_format: { type: "json_object" },
        max_completion_tokens: 4096,
      });
      analysisResult = JSON.parse(completion.choices[0]?.message?.content || "{}");
    }

    // Step 4: Create executive summary (75%)
    await storage.updateRun(runId, { 
      progress: 75, 
      progressMessage: "Creating executive summary..." 
    });

    // Step 5: Finalize (90%)
    await storage.updateRun(runId, { 
      progress: 90, 
      progressMessage: "Finalizing artifacts..." 
    });

    // Create artifact
    const artifact = await storage.createArtifact({
      runId,
      projectId,
      executiveSummary: analysisResult.executiveSummary || "Analysis complete. Key findings require human review.",
      hypotheses: analysisResult.hypotheses || [],
      valueLevers: analysisResult.valueLevers || [],
      roadmap: analysisResult.roadmap || [],
      risks: analysisResult.risks || [],
      assumptions: analysisResult.assumptions || [],
      evidenceMap: analysisResult.evidenceMap || [],
      slideOutline: analysisResult.slideOutline || [],
      overallConfidence: analysisResult.overallConfidence || 60,
      humanReviewed: false,
      clientReady: false,
    });

    // Complete run
    await storage.updateRun(runId, {
      status: "completed",
      progress: 100,
      progressMessage: "Analysis complete",
      completedAt: new Date(),
    });

    // Update project status
    await storage.updateProject(projectId, { status: "review" });

    console.log(`Analysis completed for run ${runId}, artifact ${artifact.id}`);
  } catch (error) {
    console.error("Analysis failed:", error);
    
    await storage.updateRun(runId, {
      status: "failed",
      progressMessage: error instanceof Error ? error.message : "Analysis failed",
    });

    await storage.updateProject(projectId, { status: "draft" });
  }
}

// Sample document content for demo purposes
function getSampleDocumentContent(companyName: string): string {
  return `
ANNUAL REPORT - ${companyName}

EXECUTIVE SUMMARY
${companyName} reported revenue of $2.4 billion for the fiscal year, representing 8% year-over-year growth. 
Operating margins improved to 15.2% from 13.8% in the prior year, driven by cost optimization initiatives.

KEY FINANCIAL HIGHLIGHTS
- Revenue: $2.4B (+8% YoY)
- Gross Margin: 42.3% (vs 40.1% prior year)
- Operating Income: $365M (+18% YoY)
- Free Cash Flow: $280M
- R&D Investment: $180M (7.5% of revenue)

STRATEGIC PRIORITIES
1. Digital Transformation: Investing $50M in cloud infrastructure and AI capabilities
2. Market Expansion: Entering 3 new geographic markets in APAC region
3. Operational Excellence: Target 200bps margin improvement over 3 years
4. Sustainability: Net-zero commitment by 2030

OPERATIONAL METRICS
- Customer retention rate: 92%
- New customer acquisition: 450 enterprise accounts
- Average contract value: $125K (up 15%)
- Employee headcount: 4,200 (up 12%)

CHALLENGES AND RISKS
- Supply chain disruptions impacted Q3 deliveries
- Talent acquisition in engineering remains competitive
- Currency headwinds from EUR/USD fluctuations
- Regulatory changes in key markets

OUTLOOK
Management expects 10-12% revenue growth in the coming fiscal year, with continued margin expansion 
through operational leverage and pricing optimization. Investment in digital capabilities 
expected to drive long-term competitive advantages.
`;
}
