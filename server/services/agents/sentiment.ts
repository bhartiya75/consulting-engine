import type { AgentOutput, SignalDirection } from "./types";
import type { FinancialData } from "@shared/schema";

interface SentimentFeatures {
  hasTranscripts: boolean;
  hasEstimates: boolean;
  hasEsg: boolean;
  transcriptThemes: string[];
  analystConsensus: string | null;
  estimateRevisions: string | null;
  esgTrend: string | null;
  overallSentiment: number;
}

function extractTranscriptInsights(transcripts: FinancialData[]): { themes: string[]; sentiment: number } {
  if (transcripts.length === 0) return { themes: [], sentiment: 0 };

  const themes: string[] = [];
  let sentimentScore = 0;

  for (const t of transcripts) {
    const data = t.data as Record<string, unknown>;
    const content = String(data?.content ?? data?.transcript ?? JSON.stringify(data)).toLowerCase();

    const positiveWords = ["growth", "strong", "record", "exceeded", "optimistic", "momentum", "innovation", "expanding", "outperformed", "confident", "accelerating", "improving"];
    const negativeWords = ["decline", "challenging", "headwind", "weakness", "concern", "uncertain", "pressure", "slowdown", "risk", "disappointing", "restructuring", "impairment"];

    let posCount = 0, negCount = 0;
    for (const w of positiveWords) {
      const matches = content.split(w).length - 1;
      posCount += matches;
    }
    for (const w of negativeWords) {
      const matches = content.split(w).length - 1;
      negCount += matches;
    }

    const total = posCount + negCount;
    if (total > 0) {
      sentimentScore += (posCount - negCount) / total;
    }

    if (content.includes("guidance")) themes.push("Forward guidance discussed");
    if (content.includes("margin") && content.includes("expan")) themes.push("Margin expansion mentioned");
    if (content.includes("buyback") || content.includes("repurchase")) themes.push("Share buyback program");
    if (content.includes("dividend")) themes.push("Dividend discussion");
    if (content.includes("acquisition") || content.includes("merger")) themes.push("M&A activity");
    if (content.includes("ai") || content.includes("artificial intelligence")) themes.push("AI/technology focus");
    if (content.includes("cost cut") || content.includes("efficiency")) themes.push("Cost optimization initiatives");
    if (content.includes("new product") || content.includes("launch")) themes.push("New product launches");
  }

  sentimentScore = sentimentScore / Math.max(1, transcripts.length);
  return { themes: [...new Set(themes)].slice(0, 8), sentiment: Math.max(-1, Math.min(1, sentimentScore)) };
}

function analyzeEstimates(estimates: FinancialData[]): { consensus: string | null; revisions: string | null; score: number } {
  if (estimates.length < 2) return { consensus: null, revisions: null, score: 0 };

  const sorted = estimates.sort((a, b) => {
    const ya = String(a.fiscalYear ?? "");
    const yb = String(b.fiscalYear ?? "");
    return yb.localeCompare(ya);
  });

  const latest = sorted[0].data as Record<string, unknown>;
  const epsEst = Number(latest?.estimatedEpsAvg ?? latest?.estimatedEarningsAvg ?? 0);
  const epsHigh = Number(latest?.estimatedEpsHigh ?? 0);
  const epsLow = Number(latest?.estimatedEpsLow ?? 0);
  const revEst = Number(latest?.estimatedRevenueAvg ?? 0);

  let consensus = null;
  if (epsEst > 0 && epsHigh > 0) {
    consensus = `EPS estimate: $${epsEst.toFixed(2)} (range: $${epsLow.toFixed(2)} - $${epsHigh.toFixed(2)})`;
  }

  let score = 0;
  if (sorted.length >= 2) {
    const prev = sorted[1].data as Record<string, unknown>;
    const prevEps = Number(prev?.estimatedEpsAvg ?? prev?.estimatedEarningsAvg ?? 0);
    if (prevEps > 0 && epsEst > 0) {
      const growth = (epsEst - prevEps) / Math.abs(prevEps);
      score = Math.max(-1, Math.min(1, growth * 2));
    }
  }

  const revisions = score > 0.1 ? "Upward revisions" : score < -0.1 ? "Downward revisions" : "Stable estimates";

  return { consensus, revisions, score };
}

function analyzeEsg(esgData: FinancialData[]): { trend: string | null; score: number } {
  if (esgData.length === 0) return { trend: null, score: 0 };

  const latest = esgData[0].data as Record<string, unknown>;
  const esgScore = Number(latest?.ESGScore ?? latest?.totalEsg ?? latest?.esgScore ?? 0);

  if (esgScore > 0) {
    if (esgScore > 70) return { trend: `Strong ESG score: ${esgScore.toFixed(0)}`, score: 0.1 };
    if (esgScore > 50) return { trend: `Average ESG score: ${esgScore.toFixed(0)}`, score: 0 };
    return { trend: `Below-average ESG score: ${esgScore.toFixed(0)}`, score: -0.05 };
  }
  return { trend: null, score: 0 };
}

export function generateSentimentSignal(ticker: string, financials: FinancialData[]): AgentOutput {
  const transcripts = financials.filter(f => f.dataType === "earnings_transcripts");
  const estimates = financials.filter(f => f.dataType === "analyst_estimates");
  const esgData = financials.filter(f => f.dataType === "esg_ratings");

  const transcriptResult = extractTranscriptInsights(transcripts);
  const estimateResult = analyzeEstimates(estimates);
  const esgResult = analyzeEsg(esgData);

  const bullets: string[] = [];
  const riskFlags: string[] = [];

  let score = 0;
  let dataPoints = 0;

  if (transcripts.length > 0) {
    score += transcriptResult.sentiment * 0.4;
    dataPoints++;
    if (transcriptResult.sentiment > 0.3) {
      bullets.push("Earnings call sentiment is positive");
    } else if (transcriptResult.sentiment < -0.3) {
      bullets.push("Earnings call sentiment is negative");
      riskFlags.push("Negative management tone");
    } else {
      bullets.push("Earnings call sentiment is neutral");
    }
    for (const theme of transcriptResult.themes.slice(0, 5)) {
      bullets.push(theme);
    }
  } else {
    bullets.push("No earnings transcripts available for analysis");
  }

  if (estimates.length > 0) {
    score += estimateResult.score * 0.4;
    dataPoints++;
    if (estimateResult.consensus) bullets.push(estimateResult.consensus);
    if (estimateResult.revisions) bullets.push(`Estimate trend: ${estimateResult.revisions}`);
    if (estimateResult.score < -0.2) riskFlags.push("Downward estimate revisions");
  }

  if (esgData.length > 0) {
    score += esgResult.score * 0.2;
    dataPoints++;
    if (esgResult.trend) bullets.push(esgResult.trend);
  }

  score = Math.max(-1, Math.min(1, score));

  const confidence = Math.min(0.8, 0.15 + (dataPoints / 3) * 0.5 + Math.abs(score) * 0.15);

  let signal: SignalDirection;
  if (score > 0.2) signal = "BUY";
  else if (score < -0.2) signal = "SELL";
  else signal = "HOLD";

  const features: SentimentFeatures = {
    hasTranscripts: transcripts.length > 0,
    hasEstimates: estimates.length > 0,
    hasEsg: esgData.length > 0,
    transcriptThemes: transcriptResult.themes,
    analystConsensus: estimateResult.consensus,
    estimateRevisions: estimateResult.revisions,
    esgTrend: esgResult.trend,
    overallSentiment: score,
  };

  return {
    ticker,
    asOf: new Date().toISOString().split("T")[0],
    agent: "sentiment_analyst",
    version: "1.0.0",
    signal,
    score,
    confidence,
    timeHorizonDays: 30,
    keyFeatures: features as unknown as Record<string, unknown>,
    rationaleBullets: bullets,
    riskFlags,
    dataQuality: {
      complete: dataPoints >= 2,
      missingPct: 1 - (dataPoints / 3),
      issues: dataPoints === 0 ? ["No sentiment data available"] : []
    }
  };
}
