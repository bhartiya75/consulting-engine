import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  Search, Loader2, Play, TrendingUp, TrendingDown,
  Minus, Eye, AlertTriangle, Target, Shield,
  BarChart3, ChevronDown, ChevronUp, Trash2, RefreshCw,
  ArrowUpDown, Filter, Zap, Clock
} from "lucide-react";
import type { ScreenerRun, ScreenerResult } from "@shared/schema";

type SignalDirection = "BUY" | "SELL" | "HOLD" | "WATCH" | "NO_TRADE";

const SIGNAL_CONFIG: Record<SignalDirection, { color: string; icon: typeof TrendingUp; badgeVariant: "default" | "destructive" | "secondary" | "outline" }> = {
  BUY: { color: "text-emerald-600 dark:text-emerald-400", icon: TrendingUp, badgeVariant: "default" },
  SELL: { color: "text-red-600 dark:text-red-400", icon: TrendingDown, badgeVariant: "destructive" },
  HOLD: { color: "text-blue-600 dark:text-blue-400", icon: Minus, badgeVariant: "secondary" },
  WATCH: { color: "text-amber-600 dark:text-amber-400", icon: Eye, badgeVariant: "outline" },
  NO_TRADE: { color: "text-muted-foreground", icon: AlertTriangle, badgeVariant: "outline" },
};

const SECTORS = [
  "Technology", "Healthcare", "Financial Services", "Consumer Cyclical",
  "Industrials", "Consumer Defensive", "Energy", "Real Estate",
  "Communication Services", "Utilities", "Basic Materials",
];

const PRESET_UNIVERSES = [
  { name: "Large Cap US ($10B+)", filters: { exchange: "NYSE,NASDAQ", marketCapMoreThan: 10000000000, limit: 50 } },
  { name: "Mid Cap US ($2B-$10B)", filters: { exchange: "NYSE,NASDAQ", marketCapMoreThan: 2000000000, marketCapLowerThan: 10000000000, limit: 50 } },
  { name: "Tech Large Cap", filters: { exchange: "NYSE,NASDAQ", sector: "Technology", marketCapMoreThan: 10000000000, limit: 30 } },
  { name: "Healthcare", filters: { exchange: "NYSE,NASDAQ", sector: "Healthcare", marketCapMoreThan: 5000000000, limit: 30 } },
  { name: "High Beta (>1.5)", filters: { exchange: "NYSE,NASDAQ", betaMoreThan: 1.5, marketCapMoreThan: 5000000000, limit: 30 } },
  { name: "Financial Services", filters: { exchange: "NYSE,NASDAQ", sector: "Financial Services", marketCapMoreThan: 5000000000, limit: 30 } },
];

function formatMarketCap(cap: number | null): string {
  if (!cap) return "N/A";
  if (cap >= 1e12) return `$${(cap / 1e12).toFixed(1)}T`;
  if (cap >= 1e9) return `$${(cap / 1e9).toFixed(1)}B`;
  if (cap >= 1e6) return `$${(cap / 1e6).toFixed(0)}M`;
  return `$${cap.toLocaleString()}`;
}

function formatVolume(vol: number | null): string {
  if (!vol) return "N/A";
  if (vol >= 1e6) return `${(vol / 1e6).toFixed(1)}M`;
  if (vol >= 1e3) return `${(vol / 1e3).toFixed(0)}K`;
  return vol.toString();
}

function SignalBadge({ signal }: { signal: string }) {
  const config = SIGNAL_CONFIG[signal as SignalDirection] || SIGNAL_CONFIG.HOLD;
  const Icon = config.icon;
  return (
    <Badge variant={config.badgeVariant} data-testid={`badge-signal-${signal}`}>
      <Icon className="h-3 w-3 mr-1" />
      {signal}
    </Badge>
  );
}

function ConfidenceBar({ value }: { value: number }) {
  const color = value >= 70 ? "bg-emerald-500" : value >= 50 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div className="w-16 h-1.5 rounded-full bg-muted overflow-visible">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, value)}%` }} />
      </div>
      <span className="text-xs tabular-nums">{value}%</span>
    </div>
  );
}

function ProgressIndicator({ run }: { run: ScreenerRun }) {
  const pct = run.totalStocks && run.totalStocks > 0
    ? Math.round(((run.processedStocks || 0) / run.totalStocks) * 100)
    : 0;

  return (
    <div className="space-y-2" data-testid="screener-progress">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span className="text-sm font-medium">
            {run.status === "fetching" ? "Fetching universe..." : "Screening stocks..."}
          </span>
        </div>
        <span className="text-sm text-muted-foreground tabular-nums">
          {run.processedStocks || 0} / {run.totalStocks || "?"} stocks
        </span>
      </div>
      <div className="w-full h-2 rounded-full bg-muted overflow-visible">
        <div
          className="h-full rounded-full bg-primary transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function StockScreener() {
  const { toast } = useToast();
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [signalFilter, setSignalFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("confidence");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const [filters, setFilters] = useState({
    exchange: "NYSE,NASDAQ",
    sector: "",
    marketCapMoreThan: 10000000000,
    marketCapLowerThan: undefined as number | undefined,
    priceMoreThan: undefined as number | undefined,
    priceLowerThan: undefined as number | undefined,
    volumeMoreThan: 100000,
    betaMoreThan: undefined as number | undefined,
    betaLowerThan: undefined as number | undefined,
    limit: 30,
  });

  const runsQuery = useQuery<ScreenerRun[]>({
    queryKey: ["/api/screener/runs"],
    refetchInterval: 5000,
  });

  const activeRun = runsQuery.data?.find(
    r => r.status === "pending" || r.status === "fetching" || r.status === "screening"
  );

  useEffect(() => {
    if (runsQuery.data && runsQuery.data.length > 0) {
      const currentSelected = runsQuery.data.find(r => r.id === selectedRunId);
      if (!currentSelected || currentSelected.status !== "completed") {
        const latestCompleted = runsQuery.data.find(r => r.status === "completed");
        if (latestCompleted) setSelectedRunId(latestCompleted.id);
      }
    }
  }, [runsQuery.data, selectedRunId]);

  const selectedRun = runsQuery.data?.find(r => r.id === selectedRunId);
  const isSelectedRunComplete = selectedRun?.status === "completed";

  const resultsQuery = useQuery<ScreenerResult[]>({
    queryKey: ["/api/screener/runs", selectedRunId, "results"],
    enabled: !!selectedRunId && isSelectedRunComplete,
    staleTime: 60000,
  });

  const runMutation = useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const res = await apiRequest("POST", "/api/screener/run", body);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screener/runs"] });
      toast({ title: "Screener started", description: `Scanning stocks with your filters...` });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to start screener", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/screener/runs/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screener/runs"] });
      if (selectedRunId) setSelectedRunId(null);
    },
  });

  function handleRunScreener() {
    const body: Record<string, unknown> = {};
    if (filters.exchange) body.exchange = filters.exchange;
    if (filters.sector) body.sector = filters.sector;
    if (filters.marketCapMoreThan) body.marketCapMoreThan = filters.marketCapMoreThan;
    if (filters.marketCapLowerThan) body.marketCapLowerThan = filters.marketCapLowerThan;
    if (filters.priceMoreThan) body.priceMoreThan = filters.priceMoreThan;
    if (filters.priceLowerThan) body.priceLowerThan = filters.priceLowerThan;
    if (filters.volumeMoreThan) body.volumeMoreThan = filters.volumeMoreThan;
    if (filters.betaMoreThan) body.betaMoreThan = filters.betaMoreThan;
    if (filters.betaLowerThan) body.betaLowerThan = filters.betaLowerThan;
    if (filters.limit) body.limit = filters.limit;
    runMutation.mutate(body);
  }

  function applyPreset(preset: typeof PRESET_UNIVERSES[0]) {
    setFilters({
      exchange: preset.filters.exchange || "NYSE,NASDAQ",
      sector: (preset.filters as any).sector || "",
      marketCapMoreThan: preset.filters.marketCapMoreThan || 0,
      marketCapLowerThan: (preset.filters as any).marketCapLowerThan || undefined,
      priceMoreThan: undefined,
      priceLowerThan: undefined,
      volumeMoreThan: 100000,
      betaMoreThan: (preset.filters as any).betaMoreThan || undefined,
      betaLowerThan: undefined,
      limit: preset.filters.limit || 30,
    });
    toast({ title: "Preset applied", description: preset.name });
  }

  const filteredResults = (resultsQuery.data || [])
    .filter(r => signalFilter === "all" || r.signal === signalFilter)
    .sort((a, b) => {
      let aVal: number, bVal: number;
      switch (sortBy) {
        case "confidence": aVal = a.confidence || 0; bVal = b.confidence || 0; break;
        case "compositeScore": aVal = a.compositeScore || 0; bVal = b.compositeScore || 0; break;
        case "marketCap": aVal = a.marketCap || 0; bVal = b.marketCap || 0; break;
        case "price": aVal = a.price || 0; bVal = b.price || 0; break;
        default: aVal = a.confidence || 0; bVal = b.confidence || 0;
      }
      return sortDir === "desc" ? bVal - aVal : aVal - bVal;
    });

  const buyResults = filteredResults.filter(r => r.signal === "BUY");
  const sellResults = filteredResults.filter(r => r.signal === "SELL");

  return (
    <div className="flex flex-col h-full overflow-auto p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-screener-title">Stock Screener</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Scan a universe of stocks through the multi-agent engine to find top opportunities
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
            data-testid="button-toggle-filters"
          >
            <Filter className="h-4 w-4 mr-1" />
            Filters
          </Button>
          <Button
            onClick={handleRunScreener}
            disabled={runMutation.isPending || !!activeRun}
            data-testid="button-run-screener"
          >
            {runMutation.isPending || activeRun ? (
              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
            ) : (
              <Play className="h-4 w-4 mr-1" />
            )}
            {activeRun ? "Screening..." : "Run Screener"}
          </Button>
        </div>
      </div>

      {showFilters && (
        <Card data-testid="card-filters">
          <CardContent className="pt-4 space-y-4">
            <div className="flex items-center gap-2 flex-wrap mb-3">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Presets:</span>
              {PRESET_UNIVERSES.map((preset, i) => (
                <Button
                  key={i}
                  size="sm"
                  variant="outline"
                  onClick={() => applyPreset(preset)}
                  data-testid={`button-preset-${i}`}
                >
                  {preset.name}
                </Button>
              ))}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <Label className="text-xs">Exchange</Label>
                <Select value={filters.exchange} onValueChange={v => setFilters(f => ({ ...f, exchange: v }))}>
                  <SelectTrigger data-testid="select-exchange">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NYSE,NASDAQ">NYSE + NASDAQ</SelectItem>
                    <SelectItem value="NYSE">NYSE Only</SelectItem>
                    <SelectItem value="NASDAQ">NASDAQ Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs">Sector</Label>
                <Select value={filters.sector || "all"} onValueChange={v => setFilters(f => ({ ...f, sector: v === "all" ? "" : v }))}>
                  <SelectTrigger data-testid="select-sector">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Sectors</SelectItem>
                    {SECTORS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs">Min Market Cap</Label>
                <Select
                  value={String(filters.marketCapMoreThan || 0)}
                  onValueChange={v => setFilters(f => ({ ...f, marketCapMoreThan: Number(v) }))}
                >
                  <SelectTrigger data-testid="select-market-cap">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">No Minimum</SelectItem>
                    <SelectItem value="1000000000">$1B+</SelectItem>
                    <SelectItem value="2000000000">$2B+</SelectItem>
                    <SelectItem value="5000000000">$5B+</SelectItem>
                    <SelectItem value="10000000000">$10B+</SelectItem>
                    <SelectItem value="50000000000">$50B+</SelectItem>
                    <SelectItem value="100000000000">$100B+</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs">Stock Limit</Label>
                <Select
                  value={String(filters.limit)}
                  onValueChange={v => setFilters(f => ({ ...f, limit: Number(v) }))}
                >
                  <SelectTrigger data-testid="select-limit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10 Stocks</SelectItem>
                    <SelectItem value="20">20 Stocks</SelectItem>
                    <SelectItem value="30">30 Stocks</SelectItem>
                    <SelectItem value="50">50 Stocks</SelectItem>
                    <SelectItem value="75">75 Stocks</SelectItem>
                    <SelectItem value="100">100 Stocks</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {activeRun && <ProgressIndicator run={activeRun} />}

      {runsQuery.data && runsQuery.data.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground">History:</span>
          {runsQuery.data.slice(0, 5).map(run => (
            <Button
              key={run.id}
              size="sm"
              variant={selectedRunId === run.id ? "default" : "outline"}
              onClick={() => setSelectedRunId(run.id)}
              disabled={run.status !== "completed"}
              data-testid={`button-run-${run.id}`}
            >
              <Clock className="h-3 w-3 mr-1" />
              {run.name.length > 20 ? run.name.substring(0, 20) + "..." : run.name}
              {run.status !== "completed" && <Loader2 className="h-3 w-3 ml-1 animate-spin" />}
            </Button>
          ))}
        </div>
      )}

      {selectedRun && selectedRun.status === "completed" && resultsQuery.data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card data-testid="card-stat-total">
              <CardContent className="pt-4 pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <BarChart3 className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Total Screened</span>
                </div>
                <p className="text-2xl font-bold tabular-nums mt-1" data-testid="text-total-screened">{resultsQuery.data.length}</p>
              </CardContent>
            </Card>
            <Card data-testid="card-stat-buy">
              <CardContent className="pt-4 pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <TrendingUp className="h-4 w-4 text-emerald-500" />
                  <span className="text-xs text-muted-foreground">Buy Signals</span>
                </div>
                <p className="text-2xl font-bold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400" data-testid="text-buy-count">{buyResults.length}</p>
              </CardContent>
            </Card>
            <Card data-testid="card-stat-sell">
              <CardContent className="pt-4 pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <TrendingDown className="h-4 w-4 text-red-500" />
                  <span className="text-xs text-muted-foreground">Sell Signals</span>
                </div>
                <p className="text-2xl font-bold tabular-nums mt-1 text-red-600 dark:text-red-400" data-testid="text-sell-count">{sellResults.length}</p>
              </CardContent>
            </Card>
            <Card data-testid="card-stat-avg">
              <CardContent className="pt-4 pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <Target className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Avg Confidence</span>
                </div>
                <p className="text-2xl font-bold tabular-nums mt-1" data-testid="text-avg-confidence">
                  {resultsQuery.data.length > 0
                    ? Math.round(resultsQuery.data.reduce((s, r) => s + (r.confidence || 0), 0) / resultsQuery.data.length)
                    : 0}%
                </p>
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="all" className="w-full">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <TabsList>
                <TabsTrigger value="all" onClick={() => setSignalFilter("all")} data-testid="tab-all">
                  All ({filteredResults.length})
                </TabsTrigger>
                <TabsTrigger value="buy" onClick={() => setSignalFilter("BUY")} data-testid="tab-buy">
                  Buy ({buyResults.length})
                </TabsTrigger>
                <TabsTrigger value="sell" onClick={() => setSignalFilter("SELL")} data-testid="tab-sell">
                  Sell ({sellResults.length})
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2 flex-wrap">
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger className="w-[140px]" data-testid="select-sort">
                    <ArrowUpDown className="h-3 w-3 mr-1" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="confidence">Confidence</SelectItem>
                    <SelectItem value="compositeScore">Score</SelectItem>
                    <SelectItem value="marketCap">Market Cap</SelectItem>
                    <SelectItem value="price">Price</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  size="icon"
                  variant="outline"
                  onClick={() => setSortDir(d => d === "desc" ? "asc" : "desc")}
                  data-testid="button-sort-dir"
                >
                  {sortDir === "desc" ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <TabsContent value="all" className="mt-3">
              <ResultsTable results={filteredResults} expandedRow={expandedRow} setExpandedRow={setExpandedRow} />
            </TabsContent>
            <TabsContent value="buy" className="mt-3">
              <ResultsTable results={filteredResults} expandedRow={expandedRow} setExpandedRow={setExpandedRow} />
            </TabsContent>
            <TabsContent value="sell" className="mt-3">
              <ResultsTable results={filteredResults} expandedRow={expandedRow} setExpandedRow={setExpandedRow} />
            </TabsContent>
          </Tabs>
        </>
      )}

      {!selectedRun && !activeRun && (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-3">
            <Search className="h-12 w-12 mx-auto text-muted-foreground/30" />
            <h3 className="text-lg font-medium" data-testid="text-empty-state">No screener runs yet</h3>
            <p className="text-sm text-muted-foreground max-w-md">
              Set your filters and hit "Run Screener" to scan a universe of stocks through the multi-agent engine.
              Each stock gets scored by technical, fundamental, and risk agents.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function ResultsTable({
  results,
  expandedRow,
  setExpandedRow,
}: {
  results: ScreenerResult[];
  expandedRow: number | null;
  setExpandedRow: (id: number | null) => void;
}) {
  if (results.length === 0) {
    return (
      <div className="text-center py-8 text-sm text-muted-foreground" data-testid="text-no-results">
        No stocks match the current filter
      </div>
    );
  }

  return (
    <div className="space-y-1" data-testid="screener-results-table">
      <div className="grid grid-cols-[1fr_80px_80px_80px_80px_80px_40px] gap-2 px-3 py-2 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
        <span>Company</span>
        <span className="text-right">Price</span>
        <span className="text-right">Mkt Cap</span>
        <span className="text-center">Signal</span>
        <span className="text-center">Confidence</span>
        <span className="text-right">Score</span>
        <span />
      </div>

      {results.map((result, idx) => (
        <div key={result.id} data-testid={`row-result-${result.id}`}>
          <Card
            className="hover-elevate cursor-pointer"
            onClick={() => setExpandedRow(expandedRow === result.id ? null : result.id)}
          >
            <CardContent className="py-2.5 px-3">
              <div className="grid grid-cols-[1fr_80px_80px_80px_80px_80px_40px] gap-2 items-center">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm" data-testid={`text-symbol-${result.id}`}>{result.symbol}</span>
                    {result.sector && (
                      <Badge variant="outline" className="text-[10px] no-default-active-elevate">
                        {result.sector}
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate" data-testid={`text-company-${result.id}`}>
                    {result.companyName}
                  </p>
                </div>

                <span className="text-right text-sm font-medium tabular-nums" data-testid={`text-price-${result.id}`}>
                  ${result.price?.toFixed(2)}
                </span>

                <span className="text-right text-xs text-muted-foreground tabular-nums">
                  {formatMarketCap(result.marketCap)}
                </span>

                <div className="text-center">
                  <SignalBadge signal={result.signal} />
                </div>

                <div className="flex justify-center">
                  <ConfidenceBar value={result.confidence || 0} />
                </div>

                <span className="text-right text-xs font-medium tabular-nums" data-testid={`text-score-${result.id}`}>
                  {result.compositeScore?.toFixed(3)}
                </span>

                <div className="flex justify-center">
                  {expandedRow === result.id
                    ? <ChevronUp className="h-4 w-4 text-muted-foreground" />
                    : <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  }
                </div>
              </div>
            </CardContent>
          </Card>

          {expandedRow === result.id && (
            <Card className="ml-4 mt-1 mb-2" data-testid={`card-detail-${result.id}`}>
              <CardContent className="py-3 px-4 space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {result.entryPrice != null && (
                    <div>
                      <span className="text-[11px] text-muted-foreground block">Entry</span>
                      <span className="text-sm font-medium tabular-nums">${result.entryPrice.toFixed(2)}</span>
                    </div>
                  )}
                  {result.targetPrice != null && (
                    <div>
                      <span className="text-[11px] text-muted-foreground block">Target</span>
                      <span className="text-sm font-medium tabular-nums text-emerald-600 dark:text-emerald-400">${result.targetPrice.toFixed(2)}</span>
                    </div>
                  )}
                  {result.stopLoss != null && (
                    <div>
                      <span className="text-[11px] text-muted-foreground block">Stop Loss</span>
                      <span className="text-sm font-medium tabular-nums text-red-600 dark:text-red-400">${result.stopLoss.toFixed(2)}</span>
                    </div>
                  )}
                  {result.riskRewardRatio != null && (
                    <div>
                      <span className="text-[11px] text-muted-foreground block">R:R Ratio</span>
                      <span className="text-sm font-medium tabular-nums">{result.riskRewardRatio.toFixed(2)}</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <AgentScoreCard label="Technical" score={result.technicalScore} />
                  <AgentScoreCard label="Fundamental" score={result.fundamentalScore} />
                  <AgentScoreCard label="Risk" score={result.riskScore} />
                </div>

                <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                  {result.regime && <span>Regime: <strong className="text-foreground">{result.regime}</strong></span>}
                  {result.beta != null && <span>Beta: <strong className="text-foreground">{result.beta.toFixed(2)}</strong></span>}
                  {result.volume != null && <span>Volume: <strong className="text-foreground">{formatVolume(result.volume)}</strong></span>}
                  {result.exchange && <span>Exchange: <strong className="text-foreground">{result.exchange}</strong></span>}
                </div>

                {result.agentSummary && typeof result.agentSummary === "object" && (
                  <AgentRationaleSection summary={result.agentSummary as any} />
                )}
              </CardContent>
            </Card>
          )}
        </div>
      ))}
    </div>
  );
}

function AgentScoreCard({ label, score }: { label: string; score: number | null }) {
  if (score == null) return null;
  const pct = Math.round((score + 1) * 50);
  const color = score > 0.1 ? "text-emerald-600 dark:text-emerald-400" : score < -0.1 ? "text-red-600 dark:text-red-400" : "text-muted-foreground";
  return (
    <div className="rounded-md bg-muted/50 p-2 text-center">
      <span className="text-[10px] text-muted-foreground block">{label}</span>
      <span className={`text-sm font-bold tabular-nums ${color}`}>{score.toFixed(3)}</span>
    </div>
  );
}

function AgentRationaleSection({ summary }: { summary: { technical?: any; fundamental?: any; risk?: any; regime?: any } }) {
  const agents = [
    { key: "technical", label: "Technical", data: summary.technical },
    { key: "fundamental", label: "Fundamental", data: summary.fundamental },
    { key: "risk", label: "Risk", data: summary.risk },
  ].filter(a => a.data);

  if (agents.length === 0) return null;

  return (
    <div className="space-y-2">
      <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Agent Rationale</span>
      <div className="space-y-1.5">
        {agents.map(agent => (
          <div key={agent.key} className="text-xs">
            <span className="font-medium">{agent.label}:</span>{" "}
            {agent.data.rationale && Array.isArray(agent.data.rationale)
              ? agent.data.rationale.slice(0, 2).join("; ")
              : `Signal: ${agent.data.signal}, Score: ${agent.data.score?.toFixed(3)}`
            }
          </div>
        ))}
      </div>
    </div>
  );
}
