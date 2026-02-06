import type { RegimeFeatures, MarketRegime } from "./types";
import type { PriceHistory } from "@shared/schema";

export function detectRegime(priceData: PriceHistory[]): RegimeFeatures {
  const sorted = [...priceData]
    .filter(p => p.close != null && p.close > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  const closes = sorted.map(p => p.close!);

  if (closes.length < 20) {
    return {
      regime: "ranging",
      trendStrength: 0,
      volatilityLevel: "medium",
      momentum: "neutral",
      weights: { technical: 0.25, fundamental: 0.30, sentiment: 0.20, risk: 0.25 },
    };
  }

  const returns: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  }

  const recentReturns = returns.slice(-20);
  const dailyVol = Math.sqrt(
    recentReturns.reduce((sum, r) => sum + Math.pow(r - recentReturns.reduce((a, b) => a + b, 0) / recentReturns.length, 2), 0) / recentReturns.length
  );
  const annualVol = dailyVol * Math.sqrt(252);

  let volatilityLevel: "low" | "medium" | "high";
  if (annualVol < 0.15) volatilityLevel = "low";
  else if (annualVol > 0.35) volatilityLevel = "high";
  else volatilityLevel = "medium";

  const sma20 = closes.slice(-20).reduce((a, b) => a + b, 0) / 20;
  const sma50 = closes.length >= 50 ? closes.slice(-50).reduce((a, b) => a + b, 0) / 50 : sma20;

  const currentPrice = closes[closes.length - 1];
  const price20ago = closes[Math.max(0, closes.length - 21)];
  const price50ago = closes.length >= 50 ? closes[closes.length - 50] : closes[0];

  const shortReturn = (currentPrice - price20ago) / price20ago;
  const medReturn = (currentPrice - price50ago) / price50ago;

  let trendStrength = 0;
  if (currentPrice > sma20 && sma20 > sma50) trendStrength = Math.min(1, Math.abs(shortReturn) * 5);
  else if (currentPrice < sma20 && sma20 < sma50) trendStrength = -Math.min(1, Math.abs(shortReturn) * 5);

  const absTrend = Math.abs(trendStrength);

  let momentum: "bullish" | "bearish" | "neutral";
  if (shortReturn > 0.03) momentum = "bullish";
  else if (shortReturn < -0.03) momentum = "bearish";
  else momentum = "neutral";

  let regime: MarketRegime;
  if (volatilityLevel === "high") {
    regime = "high_volatility";
  } else if (volatilityLevel === "low" && absTrend < 0.2) {
    regime = "low_volatility";
  } else if (absTrend > 0.3 && trendStrength > 0) {
    regime = "trending_up";
  } else if (absTrend > 0.3 && trendStrength < 0) {
    regime = "trending_down";
  } else {
    regime = "ranging";
  }

  let weights: RegimeFeatures["weights"];
  switch (regime) {
    case "trending_up":
      weights = { technical: 0.35, fundamental: 0.25, sentiment: 0.20, risk: 0.20 };
      break;
    case "trending_down":
      weights = { technical: 0.30, fundamental: 0.25, sentiment: 0.15, risk: 0.30 };
      break;
    case "ranging":
      weights = { technical: 0.25, fundamental: 0.35, sentiment: 0.20, risk: 0.20 };
      break;
    case "high_volatility":
      weights = { technical: 0.20, fundamental: 0.20, sentiment: 0.15, risk: 0.45 };
      break;
    case "low_volatility":
      weights = { technical: 0.25, fundamental: 0.35, sentiment: 0.20, risk: 0.20 };
      break;
  }

  return { regime, trendStrength, volatilityLevel, momentum, weights };
}
