import type { DataHealthReport, DataCheck } from "./types";
import type { FinancialData, PriceHistory } from "@shared/schema";

export function assessDataQuality(
  ticker: string,
  financials: FinancialData[],
  prices: PriceHistory[]
): DataHealthReport {
  const checks: DataCheck[] = [];
  const blockReasons: string[] = [];
  const now = new Date().toISOString().split("T")[0];

  const hasIncomeStatement = financials.some(f => f.dataType === "income_statement");
  const hasBalanceSheet = financials.some(f => f.dataType === "balance_sheet");
  const hasCashFlow = financials.some(f => f.dataType === "cash_flow");
  const hasRatios = financials.some(f => f.dataType === "ratios" || f.dataType === "ratios_ttm");
  const hasKeyMetrics = financials.some(f => f.dataType === "key_metrics" || f.dataType === "key_metrics_ttm");
  const hasTranscripts = financials.some(f => f.dataType === "earnings_transcripts");
  const hasDcf = financials.some(f => f.dataType === "dcf");
  const hasEstimates = financials.some(f => f.dataType === "analyst_estimates");

  checks.push({
    name: "price_data_available",
    passed: prices.length > 0,
    severity: prices.length === 0 ? "critical" : "info",
    message: prices.length > 0 ? `${prices.length} price records available` : "No price data"
  });

  if (prices.length === 0) blockReasons.push("No price data available");

  checks.push({
    name: "minimum_price_history",
    passed: prices.length >= 50,
    severity: prices.length < 50 ? "error" : "info",
    message: prices.length >= 50 ? `Sufficient price history (${prices.length} days)` : `Only ${prices.length} days of prices (need 50+ for indicators)`
  });

  if (prices.length < 20) blockReasons.push("Insufficient price history for technical analysis");

  checks.push({
    name: "income_statement",
    passed: hasIncomeStatement,
    severity: hasIncomeStatement ? "info" : "warning",
    message: hasIncomeStatement ? "Income statement data available" : "Missing income statement data"
  });

  checks.push({
    name: "balance_sheet",
    passed: hasBalanceSheet,
    severity: hasBalanceSheet ? "info" : "warning",
    message: hasBalanceSheet ? "Balance sheet data available" : "Missing balance sheet data"
  });

  checks.push({
    name: "cash_flow",
    passed: hasCashFlow,
    severity: hasCashFlow ? "info" : "warning",
    message: hasCashFlow ? "Cash flow data available" : "Missing cash flow data"
  });

  checks.push({
    name: "ratios",
    passed: hasRatios,
    severity: hasRatios ? "info" : "warning",
    message: hasRatios ? "Financial ratios available" : "Missing ratio data"
  });

  checks.push({
    name: "key_metrics",
    passed: hasKeyMetrics,
    severity: hasKeyMetrics ? "info" : "warning",
    message: hasKeyMetrics ? "Key metrics available" : "Missing key metrics"
  });

  checks.push({
    name: "dcf_valuation",
    passed: hasDcf,
    severity: hasDcf ? "info" : "warning",
    message: hasDcf ? "DCF valuation available" : "Missing DCF valuation"
  });

  checks.push({
    name: "analyst_estimates",
    passed: hasEstimates,
    severity: hasEstimates ? "info" : "info",
    message: hasEstimates ? "Analyst estimates available" : "No analyst estimates (optional)"
  });

  checks.push({
    name: "earnings_transcripts",
    passed: hasTranscripts,
    severity: hasTranscripts ? "info" : "info",
    message: hasTranscripts ? "Earnings transcripts available" : "No earnings transcripts (optional)"
  });

  if (prices.length > 0) {
    const nullCloses = prices.filter(p => p.close == null).length;
    const nullPct = nullCloses / prices.length;
    checks.push({
      name: "price_data_completeness",
      passed: nullPct < 0.05,
      severity: nullPct >= 0.1 ? "error" : nullPct >= 0.05 ? "warning" : "info",
      message: nullPct < 0.01 ? "Price data complete" : `${(nullPct * 100).toFixed(1)}% of price data missing`
    });
  }

  if (prices.length > 1) {
    const sortedPrices = [...prices].sort((a, b) => a.date.localeCompare(b.date));
    const validPrices = sortedPrices.filter(p => p.close != null && p.close > 0);
    let hasOutlier = false;
    for (let i = 1; i < validPrices.length; i++) {
      const pctChange = Math.abs((validPrices[i].close! - validPrices[i - 1].close!) / validPrices[i - 1].close!);
      if (pctChange > 0.5) {
        hasOutlier = true;
        break;
      }
    }
    checks.push({
      name: "price_outlier_check",
      passed: !hasOutlier,
      severity: hasOutlier ? "warning" : "info",
      message: hasOutlier ? "Potential price outlier detected (>50% daily move)" : "No price outliers detected"
    });
  }

  const financialCount = financials.filter(f =>
    ["income_statement", "balance_sheet", "cash_flow"].includes(f.dataType)
  ).length;
  const hasFinancials = financialCount >= 3;

  if (!hasFinancials && !hasRatios) {
    blockReasons.push("Insufficient financial data for fundamental analysis");
  }

  const criticalFails = checks.filter(c => c.severity === "critical" && !c.passed).length;
  const errorFails = checks.filter(c => c.severity === "error" && !c.passed).length;
  const warningFails = checks.filter(c => c.severity === "warning" && !c.passed).length;

  let healthScore = 100;
  healthScore -= criticalFails * 30;
  healthScore -= errorFails * 15;
  healthScore -= warningFails * 5;
  healthScore = Math.max(0, Math.min(100, healthScore));

  let overallHealth: DataHealthReport["overallHealth"];
  if (healthScore >= 80) overallHealth = "good";
  else if (healthScore >= 60) overallHealth = "fair";
  else if (healthScore >= 30) overallHealth = "poor";
  else overallHealth = "critical";

  const incomeYears = financials.filter(f => f.dataType === "income_statement").length;

  return {
    ticker,
    asOf: now,
    overallHealth,
    healthScore,
    checks,
    hasPriceData: prices.length > 0,
    hasFinancials,
    hasRatios,
    hasTranscripts,
    priceDataDays: prices.length,
    financialYears: incomeYears,
    blocksAnalysis: blockReasons.length > 0,
    blockReasons
  };
}
