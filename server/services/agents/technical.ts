import type { AgentOutput, TechnicalFeatures, SignalDirection } from "./types";
import type { PriceHistory } from "@shared/schema";

function calcSMA(prices: number[], period: number): number | null {
  if (prices.length < period) return null;
  const slice = prices.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function calcEMA(prices: number[], period: number): number | null {
  if (prices.length < period) return null;
  const k = 2 / (period + 1);
  let ema = prices.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < prices.length; i++) {
    ema = prices[i] * k + ema * (1 - k);
  }
  return ema;
}

function calcRSI(prices: number[], period: number = 14): number {
  if (prices.length < period + 1) return 50;
  const changes: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    changes.push(prices[i] - prices[i - 1]);
  }
  const recent = changes.slice(-period);
  let avgGain = 0, avgLoss = 0;
  for (const c of recent) {
    if (c > 0) avgGain += c;
    else avgLoss += Math.abs(c);
  }
  avgGain /= period;
  avgLoss /= period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

function calcMACD(prices: number[]): { line: number; signal: number; histogram: number } {
  const ema12 = calcEMA(prices, 12);
  const ema26 = calcEMA(prices, 26);
  if (ema12 == null || ema26 == null) return { line: 0, signal: 0, histogram: 0 };
  const macdLine = ema12 - ema26;

  const macdHistory: number[] = [];
  const k12 = 2 / 13;
  const k26 = 2 / 27;
  let e12 = prices.slice(0, 12).reduce((a, b) => a + b, 0) / 12;
  let e26 = prices.slice(0, 26).reduce((a, b) => a + b, 0) / 26;
  for (let i = 26; i < prices.length; i++) {
    e12 = prices[i] * k12 + e12 * (1 - k12);
    e26 = prices[i] * k26 + e26 * (1 - k26);
    macdHistory.push(e12 - e26);
  }

  const signalLine = macdHistory.length >= 9
    ? calcEMA(macdHistory, 9) ?? 0
    : 0;

  return { line: macdLine, signal: signalLine, histogram: macdLine - signalLine };
}

function calcBollingerBands(prices: number[], period: number = 20): { upper: number; middle: number; lower: number } {
  if (prices.length < period) return { upper: 0, middle: 0, lower: 0 };
  const slice = prices.slice(-period);
  const mean = slice.reduce((a, b) => a + b, 0) / period;
  const variance = slice.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / period;
  const stdDev = Math.sqrt(variance);
  return { upper: mean + 2 * stdDev, middle: mean, lower: mean - 2 * stdDev };
}

function calcATR(highs: number[], lows: number[], closes: number[], period: number = 14): number {
  if (highs.length < period + 1) return 0;
  const trueRanges: number[] = [];
  for (let i = 1; i < highs.length; i++) {
    const tr = Math.max(
      highs[i] - lows[i],
      Math.abs(highs[i] - closes[i - 1]),
      Math.abs(lows[i] - closes[i - 1])
    );
    trueRanges.push(tr);
  }
  const recent = trueRanges.slice(-period);
  return recent.reduce((a, b) => a + b, 0) / recent.length;
}

function findSupportResistance(prices: number[], period: number = 50): { support: number; resistance: number } {
  const slice = prices.slice(-period);
  const sorted = [...slice].sort((a, b) => a - b);
  const lowerQuartile = sorted[Math.floor(sorted.length * 0.1)];
  const upperQuartile = sorted[Math.floor(sorted.length * 0.9)];
  return { support: lowerQuartile, resistance: upperQuartile };
}

export function calculateTechnicalFeatures(priceData: PriceHistory[]): TechnicalFeatures {
  const sorted = [...priceData]
    .filter(p => p.close != null && p.close > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  const closes = sorted.map(p => p.close!);
  const highs = sorted.map(p => p.high ?? p.close!);
  const lows = sorted.map(p => p.low ?? p.close!);
  const volumes = sorted.map(p => p.volume ?? 0);

  const currentPrice = closes[closes.length - 1] || 0;
  const sma20 = calcSMA(closes, 20);
  const sma50 = calcSMA(closes, 50);
  const sma200 = calcSMA(closes, 200);
  const ema12 = calcEMA(closes, 12);
  const ema26 = calcEMA(closes, 26);
  const rsi14 = calcRSI(closes, 14);
  const macd = calcMACD(closes);
  const bollinger = calcBollingerBands(closes, 20);
  const atr14 = calcATR(highs, lows, closes, 14);
  const sr = findSupportResistance(closes, Math.min(50, closes.length));
  const volumeAvg20 = calcSMA(volumes, 20) ?? 0;
  const volumeLatest = volumes[volumes.length - 1] || 0;

  return {
    sma20,
    sma50,
    sma200,
    ema12,
    ema26,
    rsi14,
    macdLine: macd.line,
    macdSignal: macd.signal,
    macdHistogram: macd.histogram,
    bollingerUpper: bollinger.upper,
    bollingerMiddle: bollinger.middle,
    bollingerLower: bollinger.lower,
    atr14,
    supportLevel: sr.support,
    resistanceLevel: sr.resistance,
    currentPrice,
    priceVsSma50: sma50 ? ((currentPrice - sma50) / sma50) * 100 : 0,
    priceVsSma200: sma200 ? ((currentPrice - sma200) / sma200) * 100 : 0,
    sma50VsSma200: sma50 && sma200 ? (sma50 > sma200 ? "bullish" : "bearish") : "unknown",
    volumeAvg20,
    volumeLatest,
    volumeRatio: volumeAvg20 > 0 ? volumeLatest / volumeAvg20 : 1,
  };
}

export function generateTechnicalSignal(ticker: string, features: TechnicalFeatures): AgentOutput {
  let score = 0;
  const bullets: string[] = [];
  const riskFlags: string[] = [];

  if (features.sma50 && features.sma200) {
    if (features.sma50VsSma200 === "bullish") {
      score += 0.15;
      bullets.push("Golden cross: 50-day MA above 200-day MA");
    } else {
      score -= 0.15;
      bullets.push("Death cross: 50-day MA below 200-day MA");
    }
  }

  if (features.priceVsSma50 > 2) {
    score += 0.1;
    bullets.push(`Price ${features.priceVsSma50.toFixed(1)}% above 50-day MA`);
  } else if (features.priceVsSma50 < -2) {
    score -= 0.1;
    bullets.push(`Price ${Math.abs(features.priceVsSma50).toFixed(1)}% below 50-day MA`);
  }

  if (features.priceVsSma200 > 5) {
    score += 0.1;
    bullets.push(`Price ${features.priceVsSma200.toFixed(1)}% above 200-day MA`);
  } else if (features.priceVsSma200 < -5) {
    score -= 0.1;
    bullets.push(`Price ${Math.abs(features.priceVsSma200).toFixed(1)}% below 200-day MA`);
  }

  if (features.rsi14 < 30) {
    score += 0.15;
    bullets.push(`RSI oversold at ${features.rsi14.toFixed(1)}`);
  } else if (features.rsi14 > 70) {
    score -= 0.15;
    riskFlags.push("RSI overbought");
    bullets.push(`RSI overbought at ${features.rsi14.toFixed(1)}`);
  } else {
    bullets.push(`RSI neutral at ${features.rsi14.toFixed(1)}`);
  }

  if (features.macdHistogram > 0) {
    score += 0.1;
    bullets.push("MACD histogram positive (bullish momentum)");
  } else {
    score -= 0.1;
    bullets.push("MACD histogram negative (bearish momentum)");
  }

  if (features.currentPrice < features.bollingerLower && features.bollingerLower > 0) {
    score += 0.1;
    bullets.push("Price below lower Bollinger Band (potential bounce)");
  } else if (features.currentPrice > features.bollingerUpper && features.bollingerUpper > 0) {
    score -= 0.1;
    riskFlags.push("Price above upper Bollinger Band");
    bullets.push("Price above upper Bollinger Band (extended)");
  }

  if (features.volumeRatio > 1.5) {
    bullets.push(`Volume ${features.volumeRatio.toFixed(1)}x above average (high interest)`);
    if (score > 0) score += 0.05;
  } else if (features.volumeRatio < 0.5) {
    bullets.push("Volume below average (low conviction)");
    riskFlags.push("Low volume");
  }

  score = Math.max(-1, Math.min(1, score));
  const confidence = Math.min(0.95, 0.3 + Math.abs(score) * 0.5 + (features.sma200 ? 0.15 : 0));

  let signal: SignalDirection;
  if (score > 0.2) signal = "BUY";
  else if (score < -0.2) signal = "SELL";
  else signal = "HOLD";

  return {
    ticker,
    asOf: new Date().toISOString().split("T")[0],
    agent: "technical_analyst",
    version: "1.0.0",
    signal,
    score,
    confidence,
    timeHorizonDays: 20,
    keyFeatures: features as unknown as Record<string, unknown>,
    rationaleBullets: bullets,
    riskFlags,
    dataQuality: {
      complete: features.sma200 != null,
      missingPct: features.sma200 == null ? 0.2 : 0,
      issues: features.sma200 == null ? ["Insufficient data for 200-day MA"] : []
    }
  };
}
