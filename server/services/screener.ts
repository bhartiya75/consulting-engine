import type { FinancialData, PriceHistory, ScreenerFilters, InsertScreenerResult } from "@shared/schema";
import type { FMPScreenerResult } from "./fmp";
import { getStockScreener, getHistoricalPricesLight, getKeyMetricsTTMBatch, getFinancialRatios, getBatchQuotes } from "./fmp";
import { calculateTechnicalFeatures, generateTechnicalSignal } from "./agents/technical";
import { calculateFundamentalFeatures, generateFundamentalSignal } from "./agents/fundamental";
import { calculateRiskFeatures, generateRiskSignal } from "./agents/risk";
import { detectRegime } from "./agents/regime";
import type { AgentOutput, RegimeFeatures, SignalDirection } from "./agents/types";
import { storage } from "../storage";

const CONCURRENCY = 3;

async function processInBatches<T, R>(
  items: T[],
  concurrency: number,
  processor: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    const batchResults = await Promise.allSettled(
      batch.map((item, idx) => processor(item, i + idx))
    );
    for (const r of batchResults) {
      if (r.status === "fulfilled") {
        results.push(r.value);
      }
    }
  }
  return results;
}

function combineScreenerSignals(
  agents: AgentOutput[],
  regime: RegimeFeatures
): { score: number; signal: SignalDirection; confidence: number } {
  const agentWeightMap: Record<string, number> = {
    technical_analyst: regime.weights.technical,
    fundamental_analyst: regime.weights.fundamental,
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

  let signal: SignalDirection;
  if (finalScore > 0.3) signal = "BUY";
  else if (finalScore > 0.1) signal = "WATCH";
  else if (finalScore < -0.3) signal = "SELL";
  else if (finalScore < -0.1) signal = "WATCH";
  else signal = "HOLD";

  const avgConfidence = agents.reduce((sum, a) => sum + a.confidence, 0) / agents.length;
  const confidence = Math.min(100, avgConfidence * 100);

  return { score: finalScore, signal, confidence };
}

function calculateLevelsForScreener(
  currentPrice: number,
  signal: SignalDirection,
  atr: number | null
): { entryPrice: number | null; targetPrice: number | null; stopLoss: number | null } {
  if (signal === "HOLD" || signal === "NO_TRADE" || signal === "WATCH") {
    return { entryPrice: null, targetPrice: null, stopLoss: null };
  }

  const atrVal = atr || currentPrice * 0.02;

  if (signal === "BUY") {
    return {
      entryPrice: currentPrice,
      targetPrice: Math.round((currentPrice + atrVal * 3) * 100) / 100,
      stopLoss: Math.round((currentPrice - atrVal * 1.5) * 100) / 100,
    };
  }
  return {
    entryPrice: currentPrice,
    targetPrice: Math.round((currentPrice - atrVal * 3) * 100) / 100,
    stopLoss: Math.round((currentPrice + atrVal * 1.5) * 100) / 100,
  };
}

async function analyzeStock(
  stock: FMPScreenerResult,
  runId: number
): Promise<InsertScreenerResult | null> {
  try {
    const [prices, keyMetrics, ratios] = await Promise.all([
      getHistoricalPricesLight(stock.symbol, 200),
      getKeyMetricsTTMBatch(stock.symbol),
      getFinancialRatios(stock.symbol, "annual", 3),
    ]);

    if (!prices || prices.length < 20) {
      return null;
    }

    const priceData: PriceHistory[] = prices.map((p, i) => ({
      id: i,
      tickerId: 0,
      date: p.date,
      open: p.open,
      high: p.high,
      low: p.low,
      close: p.close,
      volume: p.volume,
      adjClose: p.adjClose,
    }));

    const financials: FinancialData[] = [];
    if (keyMetrics) {
      financials.push({
        id: 0, tickerId: 0, dataType: "key_metrics_ttm",
        period: "ttm", fiscalYear: null, fiscalQuarter: null,
        data: keyMetrics, createdAt: new Date(),
      });
    }
    if (ratios && Array.isArray(ratios)) {
      financials.push({
        id: 0, tickerId: 0, dataType: "ratios_ttm",
        period: "ttm", fiscalYear: null, fiscalQuarter: null,
        data: ratios[0] || {}, createdAt: new Date(),
      });
      ratios.forEach((r: any, i: number) => {
        financials.push({
          id: i + 1, tickerId: 0, dataType: "ratios",
          period: "annual", fiscalYear: r.calendarYear || null, fiscalQuarter: null,
          data: r, createdAt: new Date(),
        });
      });
    }

    const techFeatures = calculateTechnicalFeatures(priceData);
    const technicalSignal = generateTechnicalSignal(stock.symbol, techFeatures);
    const fundamentalFeatures = calculateFundamentalFeatures(financials, techFeatures.currentPrice);
    const fundamentalSignal = generateFundamentalSignal(stock.symbol, fundamentalFeatures);
    const riskFeatures = calculateRiskFeatures(priceData);
    const riskSignal = generateRiskSignal(stock.symbol, riskFeatures, techFeatures.currentPrice);
    const regime = detectRegime(priceData);

    const combined = combineScreenerSignals(
      [technicalSignal, fundamentalSignal, riskSignal],
      regime
    );

    const levels = calculateLevelsForScreener(
      techFeatures.currentPrice,
      combined.signal,
      techFeatures.atr14
    );

    const riskRewardRatio = levels.entryPrice && levels.targetPrice && levels.stopLoss
      ? Math.abs(levels.targetPrice - levels.entryPrice) / Math.abs(levels.entryPrice - levels.stopLoss)
      : null;

    return {
      runId,
      symbol: stock.symbol,
      companyName: stock.companyName,
      sector: stock.sector,
      industry: stock.industry,
      exchange: stock.exchangeShortName || stock.exchange,
      marketCap: stock.marketCap,
      price: techFeatures.currentPrice,
      volume: stock.volume,
      beta: stock.beta,
      signal: combined.signal,
      confidence: Math.round(combined.confidence),
      compositeScore: Math.round(combined.score * 1000) / 1000,
      technicalScore: Math.round(technicalSignal.score * 1000) / 1000,
      fundamentalScore: Math.round(fundamentalSignal.score * 1000) / 1000,
      riskScore: Math.round(riskSignal.score * 1000) / 1000,
      entryPrice: levels.entryPrice,
      targetPrice: levels.targetPrice,
      stopLoss: levels.stopLoss,
      riskRewardRatio: riskRewardRatio ? Math.round(riskRewardRatio * 100) / 100 : null,
      regime: regime.regime,
      agentSummary: {
        technical: { signal: technicalSignal.signal, score: technicalSignal.score, confidence: technicalSignal.confidence, rationale: technicalSignal.rationaleBullets },
        fundamental: { signal: fundamentalSignal.signal, score: fundamentalSignal.score, confidence: fundamentalSignal.confidence, rationale: fundamentalSignal.rationaleBullets },
        risk: { signal: riskSignal.signal, score: riskSignal.score, confidence: riskSignal.confidence, rationale: riskSignal.rationaleBullets },
        regime: { regime: regime.regime, momentum: regime.momentum, volatilityLevel: regime.volatilityLevel },
      },
    };
  } catch (err) {
    console.warn(`Screener: Failed to analyze ${stock.symbol}:`, (err as Error).message);
    return null;
  }
}

export async function runScreener(
  runId: number,
  filters: ScreenerFilters
): Promise<void> {
  try {
    await storage.updateScreenerRun(runId, { status: "fetching" } as any);

    const screenerParams: any = {
      ...filters,
      isEtf: false,
      isFund: false,
      isActivelyTrading: true,
    };
    if (!screenerParams.exchange) screenerParams.exchange = "NYSE,NASDAQ";
    if (!screenerParams.limit) screenerParams.limit = 50;
    if (!screenerParams.volumeMoreThan) screenerParams.volumeMoreThan = 100000;

    const universe = await getStockScreener(screenerParams);

    if (!universe || universe.length === 0) {
      await storage.updateScreenerRun(runId, {
        status: "completed",
        totalStocks: 0,
        processedStocks: 0,
      } as any);
      return;
    }

    await storage.updateScreenerRun(runId, {
      status: "screening",
      totalStocks: universe.length,
      processedStocks: 0,
    } as any);

    let processed = 0;
    const allResults: InsertScreenerResult[] = [];

    const results = await processInBatches(
      universe,
      CONCURRENCY,
      async (stock, idx) => {
        const result = await analyzeStock(stock, runId);
        processed++;
        if (processed % 5 === 0 || processed === universe.length) {
          await storage.updateScreenerRun(runId, { processedStocks: processed } as any);
        }
        return result;
      }
    );

    for (const r of results) {
      if (r) allResults.push(r);
    }

    if (allResults.length > 0) {
      await storage.createScreenerResults(allResults);
    }

    const buyCount = allResults.filter(r => r.signal === "BUY").length;
    const sellCount = allResults.filter(r => r.signal === "SELL").length;

    await storage.updateScreenerRun(runId, {
      status: "completed",
      processedStocks: universe.length,
      topBuyCount: buyCount,
      topSellCount: sellCount,
    } as any);
  } catch (err) {
    console.error("Screener run failed:", err);
    await storage.updateScreenerRun(runId, { status: "error" } as any);
  }
}
