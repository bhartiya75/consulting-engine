const FMP_BASE_URL = "https://financialmodelingprep.com/stable";

function getApiKey(): string {
  const key = process.env.FMP_API_KEY;
  if (!key) throw new Error("FMP_API_KEY is not set");
  return key;
}

async function fmpFetch<T>(endpoint: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${FMP_BASE_URL}${endpoint}`);
  url.searchParams.set("apikey", getApiKey());
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`FMP API error: ${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<T>;
}

async function fmpFetchSafe<T>(endpoint: string, params: Record<string, string> = {}, fallback: T): Promise<T> {
  try {
    return await fmpFetch<T>(endpoint, params);
  } catch (e) {
    console.warn(`FMP endpoint ${endpoint} failed:`, (e as Error).message);
    return fallback;
  }
}

export interface FMPProfile {
  symbol: string;
  companyName: string;
  exchange: string;
  sector: string;
  industry: string;
  marketCap: number;
  mktCap?: number;
  price: number;
  change: number;
  changePercentage: number;
  description: string;
  ceo: string;
  country: string;
  fullTimeEmployees: string;
  website: string;
}

export interface FMPQuote {
  symbol: string;
  name: string;
  price: number;
  changePercentage: number;
  change: number;
  dayLow: number;
  dayHigh: number;
  yearHigh: number;
  yearLow: number;
  marketCap: number;
  volume: number;
  avgVolume: number;
  open: number;
  previousClose: number;
  eps: number;
  pe: number;
  exchange: string;
}

export interface FMPHistoricalPrice {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  adjClose: number;
  volume: number;
}

export async function searchTickers(query: string): Promise<Array<{ symbol: string; name: string; exchange: string }>> {
  const [symbolResults, nameResults] = await Promise.all([
    fmpFetchSafe<Array<{ symbol: string; name: string; exchangeFullName: string; exchange: string }>>(`/search-symbol`, { query, limit: "5" }, []),
    fmpFetchSafe<Array<{ symbol: string; name: string; exchangeFullName: string; exchange: string }>>(`/search-name`, { query, limit: "5" }, []),
  ]);

  const seen = new Set<string>();
  const combined: Array<{ symbol: string; name: string; exchange: string }> = [];

  for (const r of [...(symbolResults || []), ...(nameResults || [])]) {
    if (!seen.has(r.symbol)) {
      seen.add(r.symbol);
      combined.push({
        symbol: r.symbol,
        name: r.name,
        exchange: r.exchange || r.exchangeFullName || "",
      });
    }
  }

  return combined.slice(0, 10);
}

export async function getCompanyProfile(symbol: string): Promise<FMPProfile | null> {
  const data = await fmpFetch<FMPProfile[]>(`/profile`, { symbol });
  return data?.[0] || null;
}

export async function getQuote(symbol: string): Promise<FMPQuote | null> {
  const data = await fmpFetch<FMPQuote[]>(`/quote`, { symbol });
  return data?.[0] || null;
}

export async function getBatchQuotes(symbols: string[]): Promise<FMPQuote[]> {
  if (symbols.length === 0) return [];
  return fmpFetch<FMPQuote[]>(`/quote`, { symbol: symbols.join(",") });
}

// ==================== CORE FINANCIAL STATEMENTS ====================

export async function getIncomeStatement(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetchSafe(`/income-statement`, { symbol, period, limit: limit.toString() }, []);
}

export async function getBalanceSheet(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetchSafe(`/balance-sheet-statement`, { symbol, period, limit: limit.toString() }, []);
}

export async function getCashFlow(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetchSafe(`/cash-flow-statement`, { symbol, period, limit: limit.toString() }, []);
}

export async function getFullFinancialStatement(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetchSafe(`/financial-statement-full-as-reported`, { symbol, period, limit: limit.toString() }, []);
}

// ==================== METRICS & RATIOS ====================

export async function getKeyMetrics(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetchSafe(`/key-metrics`, { symbol, period, limit: limit.toString() }, []);
}

export async function getKeyMetricsTTM(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/key-metrics-ttm`, { symbol }, []);
}

export async function getFinancialRatios(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetchSafe(`/ratios`, { symbol, period, limit: limit.toString() }, []);
}

export async function getRatiosTTM(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/ratios-ttm`, { symbol }, []);
}

export async function getEnterpriseValues(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetchSafe(`/enterprise-values`, { symbol, period, limit: limit.toString() }, []);
}

export async function getOwnerEarnings(symbol: string, limit = 5): Promise<any[]> {
  return fmpFetchSafe(`/owner-earnings`, { symbol, limit: limit.toString() }, []);
}

// ==================== VALUATION & RATINGS ====================

export async function getDiscountedCashFlow(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/discounted-cash-flow`, { symbol }, []);
}

export async function getCompanyRating(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/rating`, { symbol }, []);
}

export async function getHistoricalRating(symbol: string, limit = 10): Promise<any[]> {
  return fmpFetchSafe(`/historical-rating`, { symbol, limit: limit.toString() }, []);
}

export async function getFinancialScore(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/financial-score`, { symbol }, []);
}

// ==================== ANALYST DATA ====================

export async function getAnalystEstimates(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetchSafe(`/analyst-estimates`, { symbol, period, limit: limit.toString() }, []);
}

export async function getPriceTarget(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/price-target`, { symbol }, []);
}

export async function getAnalystRecommendations(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/analyst-stock-recommendations`, { symbol }, []);
}

// ==================== EARNINGS ====================

export async function getEarnings(symbol: string, limit = 10): Promise<any[]> {
  return fmpFetchSafe(`/earnings-surprises`, { symbol, limit: limit.toString() }, []);
}

export async function getEarningsCalendar(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/historical-earnings-calendar`, { symbol }, []);
}

// ==================== INSTITUTIONAL & OWNERSHIP ====================

export async function getInstitutionalOwnership(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/institutional-ownership/symbol-ownership`, { symbol, limit: "20" }, []);
}

// ==================== DIVIDENDS ====================

export async function getDividends(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/dividends-company`, { symbol }, []);
}

// ==================== NEWS & SENTIMENT ====================

export async function getStockNews(symbol: string, limit = 20): Promise<any[]> {
  return fmpFetchSafe(`/stock-news`, { tickers: symbol, limit: limit.toString() }, []);
}

export async function getPressReleases(symbol: string, limit = 10): Promise<any[]> {
  return fmpFetchSafe(`/press-releases`, { symbol, limit: limit.toString() }, []);
}

export async function getSocialSentiment(symbol: string, limit = 20): Promise<any[]> {
  return fmpFetchSafe(`/social-sentiment`, { symbol, limit: limit.toString() }, []);
}

// ==================== ESG ====================

export async function getESGRatings(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/esg-ratings`, { symbol }, []);
}

// ==================== SEC FILINGS ====================

export async function getSECFilings(symbol: string, type?: string, limit = 20): Promise<any[]> {
  const params: Record<string, string> = { symbol, limit: limit.toString() };
  if (type) params.type = type;
  return fmpFetchSafe(`/sec-filings`, params, []);
}

// ==================== EARNINGS TRANSCRIPTS ====================

export async function getEarningsTranscriptDates(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/earning-call-transcript-dates`, { symbol }, []);
}

export async function getEarningsTranscript(symbol: string, year: number, quarter: number): Promise<any[]> {
  return fmpFetchSafe(`/earning-call-transcript`, { symbol, year: year.toString(), quarter: quarter.toString() }, []);
}

export async function getRecentEarningsTranscripts(symbol: string, count = 4): Promise<any[]> {
  const dates = await getEarningsTranscriptDates(symbol);
  if (!dates || dates.length === 0) return [];

  const recentDates = dates.slice(0, count);
  const transcripts: any[] = [];

  for (const d of recentDates) {
    const t = await fmpFetchSafe(`/earning-call-transcript`, {
      symbol,
      year: d.fiscalYear?.toString() || d.year?.toString(),
      quarter: d.quarter?.toString(),
    }, []);
    if (t && t.length > 0) {
      const transcript = t[0];
      transcripts.push({
        ...transcript,
        content: transcript.content?.substring(0, 3000) + (transcript.content?.length > 3000 ? "... [truncated]" : ""),
      });
    }
  }

  return transcripts;
}

// ==================== PRICE HISTORY ====================

export async function getHistoricalPrices(symbol: string, from?: string, to?: string): Promise<FMPHistoricalPrice[]> {
  const params: Record<string, string> = { symbol };
  if (from) params.from = from;
  if (to) params.to = to;
  return fmpFetchSafe<FMPHistoricalPrice[]>(`/historical-price-eod/full`, params, []);
}

export async function getDividendHistory(symbol: string): Promise<any[]> {
  return fmpFetchSafe(`/historical-price-full/stock_dividend/${symbol}`, {}, []);
}

// ==================== SCREENER ====================

export interface FMPScreenerResult {
  symbol: string;
  companyName: string;
  marketCap: number;
  sector: string;
  industry: string;
  beta: number;
  price: number;
  lastAnnualDividend: number;
  volume: number;
  exchange: string;
  exchangeShortName: string;
  country: string;
  isEtf: boolean;
  isFund: boolean;
  isActivelyTrading: boolean;
}

export async function getStockScreener(params: {
  marketCapMoreThan?: number;
  marketCapLowerThan?: number;
  priceMoreThan?: number;
  priceLowerThan?: number;
  volumeMoreThan?: number;
  volumeLowerThan?: number;
  betaMoreThan?: number;
  betaLowerThan?: number;
  dividendMoreThan?: number;
  dividendLowerThan?: number;
  sector?: string;
  industry?: string;
  exchange?: string;
  country?: string;
  isEtf?: boolean;
  isFund?: boolean;
  isActivelyTrading?: boolean;
  limit?: number;
}): Promise<FMPScreenerResult[]> {
  const queryParams: Record<string, string> = {};
  if (params.marketCapMoreThan != null) queryParams.marketCapMoreThan = params.marketCapMoreThan.toString();
  if (params.marketCapLowerThan != null) queryParams.marketCapLowerThan = params.marketCapLowerThan.toString();
  if (params.priceMoreThan != null) queryParams.priceMoreThan = params.priceMoreThan.toString();
  if (params.priceLowerThan != null) queryParams.priceLowerThan = params.priceLowerThan.toString();
  if (params.volumeMoreThan != null) queryParams.volumeMoreThan = params.volumeMoreThan.toString();
  if (params.volumeLowerThan != null) queryParams.volumeLowerThan = params.volumeLowerThan.toString();
  if (params.betaMoreThan != null) queryParams.betaMoreThan = params.betaMoreThan.toString();
  if (params.betaLowerThan != null) queryParams.betaLowerThan = params.betaLowerThan.toString();
  if (params.dividendMoreThan != null) queryParams.dividendMoreThan = params.dividendMoreThan.toString();
  if (params.dividendLowerThan != null) queryParams.dividendLowerThan = params.dividendLowerThan.toString();
  if (params.sector) queryParams.sector = params.sector;
  if (params.industry) queryParams.industry = params.industry;
  if (params.exchange) queryParams.exchange = params.exchange;
  if (params.country) queryParams.country = params.country;
  if (params.isEtf != null) queryParams.isEtf = params.isEtf.toString();
  if (params.isFund != null) queryParams.isFund = params.isFund.toString();
  if (params.isActivelyTrading != null) queryParams.isActivelyTrading = params.isActivelyTrading.toString();
  if (params.limit) queryParams.limit = params.limit.toString();
  return fmpFetchSafe<FMPScreenerResult[]>(`/company-screener`, queryParams, []);
}

export async function getKeyMetricsTTMBatch(symbol: string): Promise<any> {
  const data = await fmpFetchSafe<any[]>(`/key-metrics-ttm`, { symbol }, []);
  return data?.[0] || null;
}

export async function getHistoricalPricesLight(symbol: string, days = 100): Promise<FMPHistoricalPrice[]> {
  const from = new Date();
  from.setDate(from.getDate() - days);
  const fromStr = from.toISOString().split("T")[0];
  return fmpFetchSafe<FMPHistoricalPrice[]>(`/historical-price-eod/full`, { symbol, from: fromStr }, []);
}

// ==================== COMPREHENSIVE DATA PULL ====================

export async function pullAllFinancialData(symbol: string): Promise<{
  profile: FMPProfile | null;
  incomeStatements: any[];
  balanceSheets: any[];
  cashFlows: any[];
  keyMetrics: any[];
  ratios: any[];
  earnings: any[];
  prices: FMPHistoricalPrice[];
  keyMetricsTTM: any[];
  ratiosTTM: any[];
  enterpriseValues: any[];
  ownerEarnings: any[];
  dcf: any[];
  companyRating: any[];
  historicalRating: any[];
  financialScore: any[];
  analystEstimates: any[];
  priceTarget: any[];
  analystRecommendations: any[];
  earningsCalendar: any[];
  institutionalOwnership: any[];
  dividends: any[];
  stockNews: any[];
  pressReleases: any[];
  socialSentiment: any[];
  esgRatings: any[];
  secFilings: any[];
  fullFinancialStatement: any[];
  earningsTranscripts: any[];
}> {
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  const fromDate = oneYearAgo.toISOString().split("T")[0];

  const [
    profile,
    incomeStatements,
    balanceSheets,
    cashFlows,
    keyMetrics,
    ratios,
    earnings,
    prices,
    keyMetricsTTM,
    ratiosTTM,
    enterpriseValues,
    ownerEarnings,
    dcf,
    companyRating,
    historicalRating,
    financialScore,
    analystEstimates,
    priceTarget,
    analystRecommendations,
    earningsCalendar,
    institutionalOwnership,
    dividends,
    stockNews,
    pressReleases,
    socialSentiment,
    esgRatings,
    secFilings,
    fullFinancialStatement,
  ] = await Promise.all([
    getCompanyProfile(symbol),
    getIncomeStatement(symbol, "annual", 5),
    getBalanceSheet(symbol, "annual", 5),
    getCashFlow(symbol, "annual", 5),
    getKeyMetrics(symbol, "annual", 5),
    getFinancialRatios(symbol, "annual", 5),
    getEarnings(symbol, 10),
    getHistoricalPrices(symbol, fromDate),
    getKeyMetricsTTM(symbol),
    getRatiosTTM(symbol),
    getEnterpriseValues(symbol, "annual", 5),
    getOwnerEarnings(symbol, 5),
    getDiscountedCashFlow(symbol),
    getCompanyRating(symbol),
    getHistoricalRating(symbol, 10),
    getFinancialScore(symbol),
    getAnalystEstimates(symbol, "annual", 5),
    getPriceTarget(symbol),
    getAnalystRecommendations(symbol),
    getEarningsCalendar(symbol),
    getInstitutionalOwnership(symbol),
    getDividends(symbol),
    getStockNews(symbol, 20),
    getPressReleases(symbol, 10),
    getSocialSentiment(symbol, 20),
    getESGRatings(symbol),
    getSECFilings(symbol, undefined, 20),
    getFullFinancialStatement(symbol, "annual", 3),
  ]);

  const earningsTranscripts = await getRecentEarningsTranscripts(symbol, 2);

  return {
    profile,
    incomeStatements: incomeStatements || [],
    balanceSheets: balanceSheets || [],
    cashFlows: cashFlows || [],
    keyMetrics: keyMetrics || [],
    ratios: ratios || [],
    earnings: earnings || [],
    prices: prices || [],
    keyMetricsTTM: keyMetricsTTM || [],
    ratiosTTM: ratiosTTM || [],
    enterpriseValues: enterpriseValues || [],
    ownerEarnings: ownerEarnings || [],
    dcf: dcf || [],
    companyRating: companyRating || [],
    historicalRating: historicalRating || [],
    financialScore: financialScore || [],
    analystEstimates: analystEstimates || [],
    priceTarget: priceTarget || [],
    analystRecommendations: analystRecommendations || [],
    earningsCalendar: earningsCalendar || [],
    institutionalOwnership: institutionalOwnership || [],
    dividends: dividends || [],
    stockNews: stockNews || [],
    pressReleases: pressReleases || [],
    socialSentiment: socialSentiment || [],
    esgRatings: esgRatings || [],
    secFilings: secFilings || [],
    fullFinancialStatement: fullFinancialStatement || [],
    earningsTranscripts: earningsTranscripts || [],
  };
}
