import type { AgentOutput, FundamentalFeatures, SignalDirection } from "./types";
import type { FinancialData } from "@shared/schema";

function getLatestData(financials: FinancialData[], dataType: string): Record<string, unknown> | null {
  const items = financials.filter(f => f.dataType === dataType);
  if (items.length === 0) return null;
  const data = items[0].data as Record<string, unknown>;
  return data;
}

function getDataArray(financials: FinancialData[], dataType: string): Record<string, unknown>[] {
  return financials
    .filter(f => f.dataType === dataType)
    .map(f => f.data as Record<string, unknown>);
}

function safeNum(val: unknown): number | null {
  if (val == null) return null;
  const n = Number(val);
  return isNaN(n) || !isFinite(n) ? null : n;
}

export function calculateFundamentalFeatures(financials: FinancialData[], currentPrice: number): FundamentalFeatures {
  const ratiosTTM = getLatestData(financials, "ratios_ttm");
  const metricsTTM = getLatestData(financials, "key_metrics_ttm");
  const dcfData = getLatestData(financials, "dcf");
  const incomeStatements = getDataArray(financials, "income_statement");
  const ratiosAnnual = getDataArray(financials, "ratios");

  const peRatio = safeNum(ratiosTTM?.peRatioTTM ?? ratiosTTM?.priceEarningsRatioTTM ?? metricsTTM?.peRatioTTM);
  const pbRatio = safeNum(ratiosTTM?.priceToBookRatioTTM ?? metricsTTM?.pbRatioTTM);
  const psRatio = safeNum(ratiosTTM?.priceToSalesRatioTTM ?? metricsTTM?.priceToSalesRatioTTM);
  const evToEbitda = safeNum(metricsTTM?.enterpriseValueOverEBITDATTM ?? ratiosTTM?.enterpriseValueMultipleTTM);
  const debtToEquity = safeNum(ratiosTTM?.debtEquityRatioTTM ?? ratiosTTM?.debtToEquityTTM);
  const currentRatio = safeNum(ratiosTTM?.currentRatioTTM);
  const grossMargin = safeNum(ratiosTTM?.grossProfitMarginTTM);
  const operatingMargin = safeNum(ratiosTTM?.operatingProfitMarginTTM);
  const netMargin = safeNum(ratiosTTM?.netProfitMarginTTM);
  const roe = safeNum(ratiosTTM?.returnOnEquityTTM);
  const roa = safeNum(ratiosTTM?.returnOnAssetsTTM);
  const roic = safeNum(metricsTTM?.roicTTM ?? ratiosTTM?.returnOnCapitalEmployedTTM);
  const freeCashFlowYield = safeNum(metricsTTM?.freeCashFlowYieldTTM);
  const dividendYield = safeNum(ratiosTTM?.dividendYieldTTM ?? ratiosTTM?.dividendYielTTM);
  const dcfValue = safeNum(dcfData?.dcf ?? dcfData?.intrinsicValue);

  let revenueGrowth: number | null = null;
  let netIncomeGrowth: number | null = null;
  if (incomeStatements.length >= 2) {
    const rev0 = safeNum(incomeStatements[0]?.revenue);
    const rev1 = safeNum(incomeStatements[1]?.revenue);
    if (rev0 != null && rev1 != null && rev1 !== 0) {
      revenueGrowth = (rev0 - rev1) / Math.abs(rev1);
    }
    const ni0 = safeNum(incomeStatements[0]?.netIncome);
    const ni1 = safeNum(incomeStatements[1]?.netIncome);
    if (ni0 != null && ni1 != null && ni1 !== 0) {
      netIncomeGrowth = (ni0 - ni1) / Math.abs(ni1);
    }
  }

  const dcfGap = dcfValue != null && currentPrice > 0
    ? ((dcfValue - currentPrice) / currentPrice) * 100
    : null;

  let earningsQuality = 50;
  if (grossMargin != null && grossMargin > 0.4) earningsQuality += 10;
  if (operatingMargin != null && operatingMargin > 0.15) earningsQuality += 10;
  if (roe != null && roe > 0.15) earningsQuality += 10;
  if (freeCashFlowYield != null && freeCashFlowYield > 0.03) earningsQuality += 10;
  if (debtToEquity != null && debtToEquity < 1) earningsQuality += 10;
  earningsQuality = Math.min(100, earningsQuality);

  let overallScore = 50;
  if (peRatio != null) {
    if (peRatio > 0 && peRatio < 15) overallScore += 10;
    else if (peRatio > 30) overallScore -= 5;
  }
  if (dcfGap != null) {
    if (dcfGap > 20) overallScore += 15;
    else if (dcfGap > 0) overallScore += 5;
    else if (dcfGap < -20) overallScore -= 10;
  }
  if (revenueGrowth != null) {
    if (revenueGrowth > 0.1) overallScore += 10;
    else if (revenueGrowth < -0.05) overallScore -= 10;
  }
  if (roe != null && roe > 0.2) overallScore += 5;
  if (debtToEquity != null && debtToEquity > 2) overallScore -= 10;
  overallScore = Math.max(0, Math.min(100, overallScore));

  return {
    peRatio, pbRatio, psRatio, evToEbitda, debtToEquity, currentRatio,
    revenueGrowth, netIncomeGrowth, grossMargin, operatingMargin, netMargin,
    roe, roa, roic, freeCashFlowYield, dividendYield,
    dcfValue, currentPrice, dcfGap, earningsQuality, overallScore
  };
}

export function generateFundamentalSignal(ticker: string, features: FundamentalFeatures): AgentOutput {
  let score = 0;
  const bullets: string[] = [];
  const riskFlags: string[] = [];

  if (features.dcfGap != null) {
    if (features.dcfGap > 30) {
      score += 0.25;
      bullets.push(`Undervalued by DCF: ${features.dcfGap.toFixed(1)}% upside to fair value $${features.dcfValue?.toFixed(2)}`);
    } else if (features.dcfGap > 10) {
      score += 0.1;
      bullets.push(`Modest DCF upside: ${features.dcfGap.toFixed(1)}% to fair value`);
    } else if (features.dcfGap < -20) {
      score -= 0.2;
      riskFlags.push("Overvalued relative to DCF");
      bullets.push(`Overvalued by DCF: ${Math.abs(features.dcfGap).toFixed(1)}% above fair value`);
    }
  }

  if (features.peRatio != null) {
    if (features.peRatio > 0 && features.peRatio < 15) {
      score += 0.1;
      bullets.push(`Attractive P/E ratio: ${features.peRatio.toFixed(1)}x`);
    } else if (features.peRatio > 35) {
      score -= 0.1;
      bullets.push(`Expensive P/E ratio: ${features.peRatio.toFixed(1)}x`);
    } else if (features.peRatio > 0) {
      bullets.push(`P/E ratio: ${features.peRatio.toFixed(1)}x`);
    }
  }

  if (features.revenueGrowth != null) {
    if (features.revenueGrowth > 0.15) {
      score += 0.15;
      bullets.push(`Strong revenue growth: ${(features.revenueGrowth * 100).toFixed(1)}% YoY`);
    } else if (features.revenueGrowth > 0) {
      score += 0.05;
      bullets.push(`Positive revenue growth: ${(features.revenueGrowth * 100).toFixed(1)}% YoY`);
    } else {
      score -= 0.1;
      riskFlags.push("Revenue declining");
      bullets.push(`Revenue declining: ${(features.revenueGrowth * 100).toFixed(1)}% YoY`);
    }
  }

  if (features.roe != null) {
    if (features.roe > 0.2) {
      score += 0.1;
      bullets.push(`High ROE: ${(features.roe * 100).toFixed(1)}%`);
    } else if (features.roe < 0) {
      score -= 0.1;
      riskFlags.push("Negative ROE");
    }
  }

  if (features.grossMargin != null) {
    if (features.grossMargin > 0.5) {
      score += 0.05;
      bullets.push(`Strong gross margin: ${(features.grossMargin * 100).toFixed(1)}%`);
    } else if (features.grossMargin < 0.2) {
      score -= 0.05;
      riskFlags.push("Low gross margin");
    }
  }

  if (features.debtToEquity != null) {
    if (features.debtToEquity > 2) {
      score -= 0.1;
      riskFlags.push(`High leverage: D/E ${features.debtToEquity.toFixed(2)}`);
      bullets.push(`High debt-to-equity: ${features.debtToEquity.toFixed(2)}x`);
    } else if (features.debtToEquity < 0.5) {
      score += 0.05;
      bullets.push(`Conservative leverage: D/E ${features.debtToEquity.toFixed(2)}x`);
    }
  }

  if (features.freeCashFlowYield != null && features.freeCashFlowYield > 0.05) {
    score += 0.05;
    bullets.push(`Attractive FCF yield: ${(features.freeCashFlowYield * 100).toFixed(1)}%`);
  }

  score = Math.max(-1, Math.min(1, score));

  let dataCompleteness = 0;
  const fields = [features.peRatio, features.roe, features.revenueGrowth, features.dcfGap, features.grossMargin, features.debtToEquity];
  dataCompleteness = fields.filter(f => f != null).length / fields.length;
  const confidence = Math.min(0.9, 0.2 + dataCompleteness * 0.5 + Math.abs(score) * 0.2);

  let signal: SignalDirection;
  if (score > 0.15) signal = "BUY";
  else if (score < -0.15) signal = "SELL";
  else signal = "HOLD";

  return {
    ticker,
    asOf: new Date().toISOString().split("T")[0],
    agent: "fundamental_analyst",
    version: "1.0.0",
    signal,
    score,
    confidence,
    timeHorizonDays: 60,
    keyFeatures: features as unknown as Record<string, unknown>,
    rationaleBullets: bullets,
    riskFlags,
    dataQuality: {
      complete: dataCompleteness > 0.7,
      missingPct: 1 - dataCompleteness,
      issues: dataCompleteness < 0.5 ? ["Limited financial data available"] : []
    }
  };
}
