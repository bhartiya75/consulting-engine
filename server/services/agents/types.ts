export type SignalDirection = "BUY" | "SELL" | "HOLD" | "WATCH" | "NO_TRADE";

export interface AgentOutput {
  ticker: string;
  asOf: string;
  agent: string;
  version: string;
  signal: SignalDirection;
  score: number;
  confidence: number;
  timeHorizonDays: number;
  keyFeatures: Record<string, unknown>;
  rationaleBullets: string[];
  riskFlags: string[];
  dataQuality: { complete: boolean; missingPct: number; issues: string[] };
}

export interface DataHealthReport {
  ticker: string;
  asOf: string;
  overallHealth: "good" | "fair" | "poor" | "critical";
  healthScore: number;
  checks: DataCheck[];
  hasPriceData: boolean;
  hasFinancials: boolean;
  hasRatios: boolean;
  hasTranscripts: boolean;
  priceDataDays: number;
  financialYears: number;
  blocksAnalysis: boolean;
  blockReasons: string[];
}

export interface DataCheck {
  name: string;
  passed: boolean;
  severity: "info" | "warning" | "error" | "critical";
  message: string;
}

export interface TechnicalFeatures {
  sma20: number | null;
  sma50: number | null;
  sma200: number | null;
  ema12: number | null;
  ema26: number | null;
  rsi14: number;
  macdLine: number;
  macdSignal: number;
  macdHistogram: number;
  bollingerUpper: number;
  bollingerMiddle: number;
  bollingerLower: number;
  atr14: number;
  supportLevel: number;
  resistanceLevel: number;
  currentPrice: number;
  priceVsSma50: number;
  priceVsSma200: number;
  sma50VsSma200: string;
  volumeAvg20: number;
  volumeLatest: number;
  volumeRatio: number;
}

export interface FundamentalFeatures {
  peRatio: number | null;
  pbRatio: number | null;
  psRatio: number | null;
  evToEbitda: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  revenueGrowth: number | null;
  netIncomeGrowth: number | null;
  grossMargin: number | null;
  operatingMargin: number | null;
  netMargin: number | null;
  roe: number | null;
  roa: number | null;
  roic: number | null;
  freeCashFlowYield: number | null;
  dividendYield: number | null;
  dcfValue: number | null;
  currentPrice: number;
  dcfGap: number | null;
  earningsQuality: number;
  overallScore: number;
}

export interface RiskFeatures {
  dailyVolatility: number;
  annualizedVolatility: number;
  maxDrawdown: number;
  sharpeProxy: number;
  sortinoProxy: number;
  beta: number | null;
  valueAtRisk95: number;
  averageTrueRange: number;
  riskScore: number;
  maxPositionPct: number;
  suggestedStopDistance: number;
}

export type MarketRegime = "trending_up" | "trending_down" | "ranging" | "high_volatility" | "low_volatility";

export interface RegimeFeatures {
  regime: MarketRegime;
  trendStrength: number;
  volatilityLevel: "low" | "medium" | "high";
  momentum: "bullish" | "bearish" | "neutral";
  weights: {
    technical: number;
    fundamental: number;
    sentiment: number;
    risk: number;
  };
}

export interface OrchestratorResult {
  ticker: string;
  asOf: string;
  signal: SignalDirection;
  confidence: number;
  regime: RegimeFeatures;
  entryPrice: number | null;
  targetPrice: number | null;
  stopLoss: number | null;
  riskRewardRatio: number | null;
  positionSizePct: number;
  timeHorizonDays: number;
  agentOutputs: {
    technical: AgentOutput;
    fundamental: AgentOutput;
    sentiment: AgentOutput;
    risk: AgentOutput;
  };
  guardrails: GuardrailResult;
  auditLog: AuditEntry[];
}

export interface GuardrailResult {
  passed: boolean;
  checks: GuardrailCheck[];
  adjustments: string[];
}

export interface GuardrailCheck {
  rule: string;
  passed: boolean;
  detail: string;
}

export interface AuditEntry {
  timestamp: string;
  agent: string;
  action: string;
  detail: string;
}
