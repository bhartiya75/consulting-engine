import type { AgentOutput, RiskFeatures, SignalDirection } from "./types";
import type { PriceHistory } from "@shared/schema";

export function calculateRiskFeatures(priceData: PriceHistory[]): RiskFeatures {
  const sorted = [...priceData]
    .filter(p => p.close != null && p.close > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  const closes = sorted.map(p => p.close!);
  const highs = sorted.map(p => p.high ?? p.close!);
  const lows = sorted.map(p => p.low ?? p.close!);

  const returns: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  }

  const meanReturn = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
  const variance = returns.length > 1
    ? returns.reduce((sum, r) => sum + Math.pow(r - meanReturn, 2), 0) / (returns.length - 1)
    : 0;
  const dailyVolatility = Math.sqrt(variance);
  const annualizedVolatility = dailyVolatility * Math.sqrt(252);

  let maxDrawdown = 0;
  let peak = closes[0] || 0;
  for (const price of closes) {
    if (price > peak) peak = price;
    const drawdown = (peak - price) / peak;
    if (drawdown > maxDrawdown) maxDrawdown = drawdown;
  }

  const riskFreeRate = 0.05 / 252;
  const excessReturns = returns.map(r => r - riskFreeRate);
  const avgExcess = excessReturns.length > 0 ? excessReturns.reduce((a, b) => a + b, 0) / excessReturns.length : 0;
  const sharpeProxy = dailyVolatility > 0 ? (avgExcess / dailyVolatility) * Math.sqrt(252) : 0;

  const negativeReturns = returns.filter(r => r < 0);
  const downVariance = negativeReturns.length > 0
    ? negativeReturns.reduce((sum, r) => sum + Math.pow(r, 2), 0) / negativeReturns.length
    : variance;
  const downDev = Math.sqrt(downVariance);
  const sortinoProxy = downDev > 0 ? (avgExcess / downDev) * Math.sqrt(252) : 0;

  const valueAtRisk95 = returns.length > 20
    ? (() => {
        const sortedReturns = [...returns].sort((a, b) => a - b);
        return Math.abs(sortedReturns[Math.floor(sortedReturns.length * 0.05)]);
      })()
    : dailyVolatility * 1.65;

  const trueRanges: number[] = [];
  for (let i = 1; i < highs.length; i++) {
    const tr = Math.max(
      highs[i] - lows[i],
      Math.abs(highs[i] - closes[i - 1]),
      Math.abs(lows[i] - closes[i - 1])
    );
    trueRanges.push(tr);
  }
  const atr = trueRanges.length >= 14
    ? trueRanges.slice(-14).reduce((a, b) => a + b, 0) / 14
    : trueRanges.length > 0
    ? trueRanges.reduce((a, b) => a + b, 0) / trueRanges.length
    : 0;

  let riskScore = 50;
  if (annualizedVolatility > 0.5) riskScore += 20;
  else if (annualizedVolatility > 0.3) riskScore += 10;
  else if (annualizedVolatility < 0.15) riskScore -= 10;

  if (maxDrawdown > 0.3) riskScore += 15;
  else if (maxDrawdown > 0.2) riskScore += 5;

  if (sharpeProxy < 0) riskScore += 10;
  else if (sharpeProxy > 1) riskScore -= 10;

  riskScore = Math.max(0, Math.min(100, riskScore));

  let maxPositionPct = 5;
  if (riskScore > 80) maxPositionPct = 1;
  else if (riskScore > 60) maxPositionPct = 2;
  else if (riskScore > 40) maxPositionPct = 3;

  const currentPrice = closes[closes.length - 1] || 0;
  const suggestedStopDistance = currentPrice > 0 ? Math.max(atr * 2, currentPrice * 0.03) : 0;

  return {
    dailyVolatility,
    annualizedVolatility,
    maxDrawdown,
    sharpeProxy,
    sortinoProxy,
    beta: null,
    valueAtRisk95,
    averageTrueRange: atr,
    riskScore,
    maxPositionPct,
    suggestedStopDistance,
  };
}

export function generateRiskSignal(ticker: string, features: RiskFeatures, currentPrice: number): AgentOutput {
  const bullets: string[] = [];
  const riskFlags: string[] = [];

  bullets.push(`Annualized volatility: ${(features.annualizedVolatility * 100).toFixed(1)}%`);
  bullets.push(`Max drawdown: ${(features.maxDrawdown * 100).toFixed(1)}%`);
  bullets.push(`Sharpe ratio (proxy): ${features.sharpeProxy.toFixed(2)}`);
  bullets.push(`Value at Risk (95%): ${(features.valueAtRisk95 * 100).toFixed(2)}% daily`);
  bullets.push(`ATR: $${features.averageTrueRange.toFixed(2)}`);
  bullets.push(`Suggested stop distance: $${features.suggestedStopDistance.toFixed(2)}`);
  bullets.push(`Max position size: ${features.maxPositionPct}% of portfolio`);

  if (features.annualizedVolatility > 0.5) riskFlags.push("High volatility");
  if (features.maxDrawdown > 0.3) riskFlags.push("Severe historical drawdown");
  if (features.sharpeProxy < 0) riskFlags.push("Negative risk-adjusted returns");
  if (features.riskScore > 70) riskFlags.push("Elevated overall risk");

  let score = 0;
  if (features.riskScore < 30) score = 0.3;
  else if (features.riskScore < 50) score = 0.1;
  else if (features.riskScore > 70) score = -0.3;
  else score = -0.1;

  const confidence = 0.6;

  let signal: SignalDirection;
  if (features.riskScore > 80) {
    signal = "NO_TRADE";
    bullets.push("Risk too high for new positions");
  } else if (features.riskScore > 65) {
    signal = "WATCH";
    bullets.push("Elevated risk - reduce position sizing");
  } else {
    signal = "HOLD";
    bullets.push("Risk within acceptable parameters");
  }

  return {
    ticker,
    asOf: new Date().toISOString().split("T")[0],
    agent: "risk_assessor",
    version: "1.0.0",
    signal,
    score,
    confidence,
    timeHorizonDays: 20,
    keyFeatures: features as unknown as Record<string, unknown>,
    rationaleBullets: bullets,
    riskFlags,
    dataQuality: {
      complete: true,
      missingPct: 0,
      issues: []
    }
  };
}
