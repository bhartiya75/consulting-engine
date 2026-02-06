import type {
  OrchestratorResult, AgentOutput, SignalDirection,
  AuditEntry, DataHealthReport, RiskFeatures, RegimeFeatures
} from "./types";
import type { FinancialData, PriceHistory } from "@shared/schema";

import { assessDataQuality } from "./data-quality";
import { calculateTechnicalFeatures, generateTechnicalSignal } from "./technical";
import { calculateFundamentalFeatures, generateFundamentalSignal } from "./fundamental";
import { calculateRiskFeatures, generateRiskSignal } from "./risk";
import { detectRegime } from "./regime";
import { generateSentimentSignal } from "./sentiment";
import { runGuardrails, applyGuardrailsToSignal } from "./guardrails";

export async function runMultiAgentAnalysis(
  ticker: string,
  financials: FinancialData[],
  prices: PriceHistory[]
): Promise<OrchestratorResult> {
  const auditLog: AuditEntry[] = [];
  const now = new Date().toISOString();

  auditLog.push({ timestamp: now, agent: "orchestrator", action: "start", detail: `Multi-agent analysis started for ${ticker}` });

  const dataHealth = assessDataQuality(ticker, financials, prices);
  auditLog.push({
    timestamp: new Date().toISOString(),
    agent: "data_quality",
    action: "assessment",
    detail: `Data health: ${dataHealth.overallHealth} (${dataHealth.healthScore}/100). Price days: ${dataHealth.priceDataDays}. Financials: ${dataHealth.hasFinancials}`
  });

  if (dataHealth.blocksAnalysis) {
    auditLog.push({
      timestamp: new Date().toISOString(),
      agent: "data_quality",
      action: "block",
      detail: `Analysis blocked: ${dataHealth.blockReasons.join(", ")}`
    });

    return buildBlockedResult(ticker, dataHealth, auditLog);
  }

  const techFeatures = calculateTechnicalFeatures(prices);
  const technicalSignal = generateTechnicalSignal(ticker, techFeatures);
  auditLog.push({
    timestamp: new Date().toISOString(),
    agent: "technical_analyst",
    action: "signal",
    detail: `Signal: ${technicalSignal.signal}, Score: ${technicalSignal.score.toFixed(3)}, Confidence: ${technicalSignal.confidence.toFixed(2)}`
  });

  const fundamentalFeatures = calculateFundamentalFeatures(financials, techFeatures.currentPrice);
  const fundamentalSignal = generateFundamentalSignal(ticker, fundamentalFeatures);
  auditLog.push({
    timestamp: new Date().toISOString(),
    agent: "fundamental_analyst",
    action: "signal",
    detail: `Signal: ${fundamentalSignal.signal}, Score: ${fundamentalSignal.score.toFixed(3)}, Confidence: ${fundamentalSignal.confidence.toFixed(2)}`
  });

  const riskFeatures = calculateRiskFeatures(prices);
  const riskSignal = generateRiskSignal(ticker, riskFeatures, techFeatures.currentPrice);
  auditLog.push({
    timestamp: new Date().toISOString(),
    agent: "risk_assessor",
    action: "signal",
    detail: `Risk score: ${riskFeatures.riskScore}/100, Max position: ${riskFeatures.maxPositionPct}%`
  });

  const sentimentSignal = generateSentimentSignal(ticker, financials);
  auditLog.push({
    timestamp: new Date().toISOString(),
    agent: "sentiment_analyst",
    action: "signal",
    detail: `Signal: ${sentimentSignal.signal}, Score: ${sentimentSignal.score.toFixed(3)}, Confidence: ${sentimentSignal.confidence.toFixed(2)}`
  });

  const regime = detectRegime(prices);
  auditLog.push({
    timestamp: new Date().toISOString(),
    agent: "regime_engine",
    action: "detection",
    detail: `Regime: ${regime.regime}, Momentum: ${regime.momentum}, Volatility: ${regime.volatilityLevel}. Weights: T=${regime.weights.technical} F=${regime.weights.fundamental} S=${regime.weights.sentiment} R=${regime.weights.risk}`
  });

  const combinedScore = combineSignals(
    [technicalSignal, fundamentalSignal, sentimentSignal, riskSignal],
    regime
  );
  auditLog.push({
    timestamp: new Date().toISOString(),
    agent: "orchestrator",
    action: "combine",
    detail: `Combined score: ${combinedScore.score.toFixed(3)}, Raw signal: ${combinedScore.signal}`
  });

  const { entryPrice, targetPrice, stopLoss } = calculateLevels(
    techFeatures.currentPrice,
    combinedScore.signal,
    techFeatures,
    riskFeatures
  );

  const riskRewardRatio = entryPrice && targetPrice && stopLoss
    ? Math.abs(targetPrice - entryPrice) / Math.abs(entryPrice - stopLoss)
    : null;

  const guardrails = runGuardrails({
    signal: combinedScore.signal,
    entryPrice,
    targetPrice,
    stopLoss,
    positionSizePct: riskFeatures.maxPositionPct,
    riskFeatures,
    dataHealth,
    currentPrice: techFeatures.currentPrice,
    volumeAvg20: techFeatures.volumeAvg20,
  });

  const finalSignal = applyGuardrailsToSignal(combinedScore.signal, guardrails);

  if (finalSignal !== combinedScore.signal) {
    auditLog.push({
      timestamp: new Date().toISOString(),
      agent: "guardrails",
      action: "override",
      detail: `Signal changed from ${combinedScore.signal} to ${finalSignal} due to guardrail violations`
    });
  }

  for (const adj of guardrails.adjustments) {
    auditLog.push({
      timestamp: new Date().toISOString(),
      agent: "guardrails",
      action: "adjustment",
      detail: adj
    });
  }

  auditLog.push({
    timestamp: new Date().toISOString(),
    agent: "orchestrator",
    action: "complete",
    detail: `Final signal: ${finalSignal}, Confidence: ${combinedScore.confidence.toFixed(0)}%`
  });

  return {
    ticker,
    asOf: new Date().toISOString().split("T")[0],
    signal: finalSignal,
    confidence: Math.round(combinedScore.confidence),
    regime,
    entryPrice,
    targetPrice,
    stopLoss,
    riskRewardRatio,
    positionSizePct: riskFeatures.maxPositionPct,
    timeHorizonDays: 20,
    agentOutputs: {
      technical: technicalSignal,
      fundamental: fundamentalSignal,
      sentiment: sentimentSignal,
      risk: riskSignal,
    },
    guardrails,
    auditLog,
  };
}

function combineSignals(
  agents: AgentOutput[],
  regime: RegimeFeatures
): { score: number; signal: SignalDirection; confidence: number } {
  const agentWeightMap: Record<string, number> = {
    technical_analyst: regime.weights.technical,
    fundamental_analyst: regime.weights.fundamental,
    sentiment_analyst: regime.weights.sentiment,
    risk_assessor: regime.weights.risk,
  };

  let weightedSum = 0;
  let totalWeight = 0;
  let maxConfidence = 0;

  for (const agent of agents) {
    const baseWeight = agentWeightMap[agent.agent] ?? 0.25;
    const adjustedWeight = baseWeight * agent.confidence;
    weightedSum += agent.score * adjustedWeight;
    totalWeight += adjustedWeight;
    maxConfidence = Math.max(maxConfidence, agent.confidence);
  }

  const finalScore = totalWeight > 0 ? weightedSum / totalWeight : 0;

  const hasNoTrade = agents.some(a => a.signal === "NO_TRADE");
  if (hasNoTrade) {
    return { score: finalScore, signal: "NO_TRADE", confidence: maxConfidence * 100 };
  }

  const disagreement = agents.some(a => a.signal === "BUY") && agents.some(a => a.signal === "SELL");
  if (disagreement && Math.abs(finalScore) < 0.15) {
    return { score: finalScore, signal: "WATCH", confidence: Math.max(30, maxConfidence * 60) };
  }

  let signal: SignalDirection;
  if (finalScore > 0.15) signal = "BUY";
  else if (finalScore < -0.15) signal = "SELL";
  else if (Math.abs(finalScore) > 0.05) signal = "WATCH";
  else signal = "HOLD";

  const confidence = Math.min(95, Math.max(20, Math.abs(finalScore) * 200 * maxConfidence));

  return { score: finalScore, signal, confidence };
}

function calculateLevels(
  currentPrice: number,
  signal: SignalDirection,
  tech: { supportLevel: number; resistanceLevel: number; atr14: number },
  risk: RiskFeatures
): { entryPrice: number | null; targetPrice: number | null; stopLoss: number | null } {
  if (signal !== "BUY" && signal !== "SELL") {
    return { entryPrice: currentPrice, targetPrice: null, stopLoss: null };
  }

  const atr = tech.atr14 > 0 ? tech.atr14 : currentPrice * 0.02;

  if (signal === "BUY") {
    const entry = currentPrice;
    const stop = Math.max(
      tech.supportLevel > 0 ? tech.supportLevel - atr * 0.5 : entry - atr * 2,
      entry * 0.85
    );
    const stopDist = entry - stop;
    const target = Math.min(
      tech.resistanceLevel > entry ? tech.resistanceLevel + atr : entry + stopDist * 2.5,
      entry * 1.3
    );
    return { entryPrice: round2(entry), targetPrice: round2(target), stopLoss: round2(stop) };
  } else {
    const entry = currentPrice;
    const stop = Math.min(
      tech.resistanceLevel > 0 ? tech.resistanceLevel + atr * 0.5 : entry + atr * 2,
      entry * 1.15
    );
    const stopDist = stop - entry;
    const target = Math.max(
      tech.supportLevel > 0 && tech.supportLevel < entry ? tech.supportLevel - atr : entry - stopDist * 2.5,
      entry * 0.7
    );
    return { entryPrice: round2(entry), targetPrice: round2(target), stopLoss: round2(stop) };
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function buildBlockedResult(ticker: string, dataHealth: DataHealthReport, auditLog: AuditEntry[]): OrchestratorResult {
  const emptyAgent: AgentOutput = {
    ticker, asOf: new Date().toISOString().split("T")[0],
    agent: "none", version: "1.0.0", signal: "NO_TRADE",
    score: 0, confidence: 0, timeHorizonDays: 0,
    keyFeatures: {}, rationaleBullets: ["Analysis blocked due to insufficient data"],
    riskFlags: ["Data quality gate failed"], dataQuality: { complete: false, missingPct: 1, issues: dataHealth.blockReasons }
  };

  return {
    ticker, asOf: new Date().toISOString().split("T")[0],
    signal: "NO_TRADE", confidence: 0,
    regime: { regime: "ranging", trendStrength: 0, volatilityLevel: "medium", momentum: "neutral", weights: { technical: 0.25, fundamental: 0.25, sentiment: 0.25, risk: 0.25 } },
    entryPrice: null, targetPrice: null, stopLoss: null, riskRewardRatio: null,
    positionSizePct: 0, timeHorizonDays: 0,
    agentOutputs: { technical: emptyAgent, fundamental: emptyAgent, sentiment: emptyAgent, risk: emptyAgent },
    guardrails: { passed: false, checks: [{ rule: "data_quality_gate", passed: false, detail: dataHealth.blockReasons.join(", ") }], adjustments: [] },
    auditLog,
  };
}
