import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  Search,
  Plus,
  Trash2,
  RefreshCw,
  Loader2,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  CheckCircle2,
  Database,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Ticker } from "@shared/schema";

function formatMarketCap(cap: number | null): string {
  if (!cap) return "N/A";
  if (cap >= 1e12) return `$${(cap / 1e12).toFixed(1)}T`;
  if (cap >= 1e9) return `$${(cap / 1e9).toFixed(1)}B`;
  if (cap >= 1e6) return `$${(cap / 1e6).toFixed(0)}M`;
  return `$${cap.toFixed(0)}`;
}

function formatDate(date: string | Date | null): string {
  if (!date) return "Never";
  return new Date(date).toLocaleString();
}

export default function TickersPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [addSymbol, setAddSymbol] = useState("");
  const { toast } = useToast();

  const { data: tickers, isLoading } = useQuery<Ticker[]>({
    queryKey: ["/api/tickers"],
    refetchInterval: 5000,
  });

  const { data: searchResults, isFetching: isSearching } = useQuery<Array<{ symbol: string; name: string; exchange: string }>>({
    queryKey: [`/api/tickers/search?q=${encodeURIComponent(searchQuery)}`],
    enabled: searchQuery.length >= 2,
  });

  const addTickerMutation = useMutation({
    mutationFn: async (symbol: string) => {
      const res = await apiRequest("POST", "/api/tickers", { symbol });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickers"] });
      setAddSymbol("");
      setSearchQuery("");
      toast({ title: "Ticker added", description: `${data.symbol} has been added to your watchlist.` });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to add ticker", variant: "destructive" });
    },
  });

  const deleteTickerMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/tickers/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickers"] });
      toast({ title: "Ticker removed", description: "Ticker has been removed from your watchlist." });
    },
  });

  const pullDataMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/tickers/${id}/pull-data`);
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickers"] });
      toast({
        title: "Data pulled successfully",
        description: `Loaded ${data.counts.incomeStatements} income statements, ${data.counts.balanceSheets} balance sheets, ${data.counts.priceHistory} price records.`,
      });
    },
    onError: () => {
      toast({ title: "Pull failed", description: "Failed to pull financial data. Check your FMP API key.", variant: "destructive" });
    },
  });

  const handleAdd = () => {
    const sym = addSymbol.trim().toUpperCase();
    if (!sym) return;
    addTickerMutation.mutate(sym);
  };

  const filteredResults = searchResults?.filter(r => {
    const existingSymbols = tickers?.map(t => t.symbol.toUpperCase()) || [];
    return !existingSymbols.includes(r.symbol.toUpperCase());
  }) || [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-tickers-title">Watchlist Management</h1>
        <p className="text-muted-foreground mt-1">
          Add tickers, pull financial data, and manage your watchlist
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Add Ticker</CardTitle>
              <CardDescription>Enter a stock symbol or search by name</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  placeholder="AAPL, MSFT, GOOG..."
                  value={addSymbol}
                  onChange={(e) => {
                    setAddSymbol(e.target.value);
                    setSearchQuery(e.target.value);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && handleAdd()}
                  data-testid="input-add-ticker"
                />
                <Button
                  onClick={handleAdd}
                  disabled={!addSymbol.trim() || addTickerMutation.isPending}
                  data-testid="button-add-ticker"
                >
                  {addTickerMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                </Button>
              </div>

              {isSearching && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Searching...
                </div>
              )}

              {filteredResults.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground mb-1">Search results:</p>
                  {filteredResults.slice(0, 5).map((result) => (
                    <button
                      key={result.symbol}
                      className="w-full text-left p-2 rounded-md hover-elevate flex items-center justify-between gap-2"
                      onClick={() => {
                        setAddSymbol(result.symbol);
                        addTickerMutation.mutate(result.symbol);
                      }}
                      data-testid={`button-search-result-${result.symbol}`}
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-sm">{result.symbol}</span>
                        <span className="text-xs text-muted-foreground ml-2 truncate">{result.name}</span>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-xs">{result.exchange}</Badge>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-muted-foreground shrink-0" />
                <p className="text-muted-foreground">
                  Financial data is <strong>auto-fetched</strong> when you add a ticker. Use Refresh to update data later.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
            <h2 className="text-lg font-semibold">Your Watchlist ({tickers?.length || 0})</h2>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <Card key={i}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <Skeleton className="h-5 w-16 mb-2" />
                        <Skeleton className="h-4 w-40" />
                      </div>
                      <Skeleton className="h-9 w-24" />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : !tickers || tickers.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <div className="rounded-full bg-muted p-4 mb-4">
                  <Search className="h-8 w-8 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-medium mb-2">Watchlist is empty</h3>
                <p className="text-sm text-muted-foreground max-w-sm">
                  Use the search box on the left to add stock tickers you want to track.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {tickers.map((ticker) => {
                const isPositive = (ticker.changesPercentage || 0) >= 0;
                const isPulling = pullDataMutation.isPending && pullDataMutation.variables === ticker.id;
                return (
                  <Card key={ticker.id} data-testid={`card-watchlist-${ticker.symbol}`}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-4 flex-wrap">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-lg" data-testid={`text-ticker-symbol-${ticker.id}`}>{ticker.symbol}</span>
                            {ticker.exchange && <Badge variant="outline" className="text-xs">{ticker.exchange}</Badge>}
                            <Badge
                              variant={ticker.dataStatus === "ready" ? "secondary" : ticker.dataStatus === "error" ? "destructive" : "outline"}
                              className="text-xs"
                            >
                              {ticker.dataStatus === "fetching" && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                              {ticker.dataStatus === "ready" && <Database className="h-3 w-3 mr-1" />}
                              {ticker.dataStatus === "error" && <AlertCircle className="h-3 w-3 mr-1" />}
                              {ticker.dataStatus === "ready" ? "Data Ready" : ticker.dataStatus === "fetching" ? "Fetching..." : ticker.dataStatus === "error" ? "Error" : "Pending"}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">{ticker.companyName}</p>
                          <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground flex-wrap">
                            {ticker.sector && <span>{ticker.sector}</span>}
                            {ticker.industry && <span>{ticker.industry}</span>}
                            <span>Market Cap: {formatMarketCap(ticker.marketCap)}</span>
                          </div>
                          {ticker.lastDataPull && (
                            <p className="text-xs text-muted-foreground mt-1">
                              Last pull: {formatDate(ticker.lastDataPull)}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <div className="text-right">
                            <div className="font-semibold text-lg">${ticker.price?.toFixed(2) || "N/A"}</div>
                            <div className={`text-sm flex items-center gap-0.5 justify-end ${isPositive ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                              {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                              {ticker.changesPercentage?.toFixed(2) || "0.00"}%
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => pullDataMutation.mutate(ticker.id)}
                              disabled={isPulling}
                              data-testid={`button-pull-data-${ticker.symbol}`}
                            >
                              {isPulling ? (
                                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3 w-3 mr-1" />
                              )}
                              {ticker.lastDataPull ? "Refresh" : "Pull Data"}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => deleteTickerMutation.mutate(ticker.id)}
                              disabled={deleteTickerMutation.isPending}
                              data-testid={`button-delete-ticker-${ticker.symbol}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
