const FMP_BASE_URL = "https://financialmodelingprep.com/api/v3";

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

export interface FMPProfile {
  symbol: string;
  companyName: string;
  exchange: string;
  sector: string;
  industry: string;
  mktCap: number;
  price: number;
  changes: number;
  changesPercentage: string;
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
  changesPercentage: number;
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
  return fmpFetch(`/search`, { query, limit: "10" });
}

export async function getCompanyProfile(symbol: string): Promise<FMPProfile | null> {
  const data = await fmpFetch<FMPProfile[]>(`/profile/${symbol}`);
  return data?.[0] || null;
}

export async function getQuote(symbol: string): Promise<FMPQuote | null> {
  const data = await fmpFetch<FMPQuote[]>(`/quote/${symbol}`);
  return data?.[0] || null;
}

export async function getBatchQuotes(symbols: string[]): Promise<FMPQuote[]> {
  if (symbols.length === 0) return [];
  return fmpFetch<FMPQuote[]>(`/quote/${symbols.join(",")}`);
}

export async function getIncomeStatement(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetch(`/income-statement/${symbol}`, { period, limit: limit.toString() });
}

export async function getBalanceSheet(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetch(`/balance-sheet-statement/${symbol}`, { period, limit: limit.toString() });
}

export async function getCashFlow(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetch(`/cash-flow-statement/${symbol}`, { period, limit: limit.toString() });
}

export async function getKeyMetrics(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetch(`/key-metrics/${symbol}`, { period, limit: limit.toString() });
}

export async function getFinancialRatios(symbol: string, period: "annual" | "quarter" = "annual", limit = 5): Promise<any[]> {
  return fmpFetch(`/ratios/${symbol}`, { period, limit: limit.toString() });
}

export async function getEarnings(symbol: string, limit = 10): Promise<any[]> {
  return fmpFetch(`/earnings-surprises/${symbol}`, { limit: limit.toString() });
}

export async function getHistoricalPrices(symbol: string, from?: string, to?: string): Promise<{ historical: FMPHistoricalPrice[] }> {
  const params: Record<string, string> = {};
  if (from) params.from = from;
  if (to) params.to = to;
  return fmpFetch(`/historical-price-full/${symbol}`, params);
}

export async function getStockScreener(params: {
  marketCapMoreThan?: number;
  marketCapLowerThan?: number;
  sector?: string;
  exchange?: string;
  limit?: number;
}): Promise<any[]> {
  const queryParams: Record<string, string> = {};
  if (params.marketCapMoreThan) queryParams.marketCapMoreThan = params.marketCapMoreThan.toString();
  if (params.marketCapLowerThan) queryParams.marketCapLowerThan = params.marketCapLowerThan.toString();
  if (params.sector) queryParams.sector = params.sector;
  if (params.exchange) queryParams.exchange = params.exchange;
  if (params.limit) queryParams.limit = params.limit.toString();
  return fmpFetch(`/stock-screener`, queryParams);
}

export async function pullAllFinancialData(symbol: string): Promise<{
  profile: FMPProfile | null;
  incomeStatements: any[];
  balanceSheets: any[];
  cashFlows: any[];
  keyMetrics: any[];
  ratios: any[];
  earnings: any[];
  prices: FMPHistoricalPrice[];
}> {
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  const fromDate = oneYearAgo.toISOString().split("T")[0];

  const [profile, incomeStatements, balanceSheets, cashFlows, keyMetrics, ratios, earnings, priceData] = await Promise.all([
    getCompanyProfile(symbol),
    getIncomeStatement(symbol, "annual", 5),
    getBalanceSheet(symbol, "annual", 5),
    getCashFlow(symbol, "annual", 5),
    getKeyMetrics(symbol, "annual", 5),
    getFinancialRatios(symbol, "annual", 5),
    getEarnings(symbol, 10),
    getHistoricalPrices(symbol, fromDate),
  ]);

  return {
    profile,
    incomeStatements: incomeStatements || [],
    balanceSheets: balanceSheets || [],
    cashFlows: cashFlows || [],
    keyMetrics: keyMetrics || [],
    ratios: ratios || [],
    earnings: earnings || [],
    prices: priceData?.historical || [],
  };
}
