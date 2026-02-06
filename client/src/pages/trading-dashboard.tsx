import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Search,
  Send,
  Loader2,
  ArrowRight,
  AlertCircle,
  LineChart,
  DollarSign,
  Activity,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Ticker, TradingSignal } from "@shared/schema";

function formatMarketCap(cap: number | null): string {
  if (!cap) return "N/A";
  if (cap >= 1e12) return `$${(cap / 1e12).toFixed(1)}T`;
  if (cap >= 1e9) return `$${(cap / 1e9).toFixed(1)}B`;
  if (cap >= 1e6) return `$${(cap / 1e6).toFixed(0)}M`;
  return `$${cap.toFixed(0)}`;
}

function TickerCard({ ticker }: { ticker: Ticker }) {
  const isPositive = (ticker.changesPercentage || 0) >= 0;
  return (
    <Link href={`/trading/tickers`}>
      <Card className="hover-elevate cursor-pointer" data-testid={`card-ticker-${ticker.symbol}`}>
        <CardContent className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold" data-testid={`text-symbol-${ticker.id}`}>{ticker.symbol}</span>
                <Badge variant="outline" className="text-xs">{ticker.exchange || "N/A"}</Badge>
              </div>
              <p className="text-sm text-muted-foreground truncate mt-1">{ticker.companyName}</p>
            </div>
            <div className="text-right shrink-0">
              <div className="font-semibold">${ticker.price?.toFixed(2) || "N/A"}</div>
              <div className={`text-xs flex items-center gap-0.5 justify-end ${isPositive ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                {ticker.changesPercentage?.toFixed(2) || "0.00"}%
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground flex-wrap">
            <span>{ticker.sector || "N/A"}</span>
            <span>{formatMarketCap(ticker.marketCap)}</span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function TradingDashboard() {
  const [question, setQuestion] = useState("");

  const { data: tickers, isLoading: tickersLoading } = useQuery<Ticker[]>({
    queryKey: ["/api/tickers"],
  });

  const { data: signals } = useQuery<TradingSignal[]>({
    queryKey: ["/api/trading/signals"],
  });

  const analyzeMutation = useMutation({
    mutationFn: async (payload: { tickerIds: number[]; question: string }) => {
      const res = await apiRequest("POST", "/api/trading/analyze", payload);
      return res.json();
    },
  });

  const activeTickers = tickers?.filter(t => t.isActive) || [];
  const activeSignals = signals?.filter(s => s.status === "active") || [];

  const handleAnalyze = () => {
    if (activeTickers.length === 0) return;
    analyzeMutation.mutate({
      tickerIds: activeTickers.map(t => t.id),
      question: question || "Provide a market overview and trading recommendations for all watched tickers.",
    });
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-trading-title">Trading Intelligence</h1>
        <p className="text-muted-foreground mt-1">
          AI-powered market analysis with local Llama models
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Watchlist</CardTitle>
            <Search className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-watchlist-count">{activeTickers.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Active tickers tracked</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Signals</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-signals-count">{activeSignals.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Trading signals open</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">AI Model</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Llama</div>
            <p className="text-xs text-muted-foreground mt-1">Local inference (free)</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Data Source</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">FMP</div>
            <p className="text-xs text-muted-foreground mt-1">Financial data provider</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <LineChart className="h-5 w-5" />
            AI Market Analysis
          </CardTitle>
          <CardDescription>
            Ask questions about your watched tickers. Uses RAG with financial data fed to local Llama (or OpenAI fallback).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="e.g. Compare revenue growth trends across my watchlist and identify the best value play..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="resize-none min-h-[80px]"
            data-testid="input-analysis-question"
          />
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <p className="text-xs text-muted-foreground">
              {activeTickers.length > 0
                ? `Analyzing: ${activeTickers.map(t => t.symbol).join(", ")}`
                : "Add tickers to your watchlist first"}
            </p>
            <Button
              onClick={handleAnalyze}
              disabled={activeTickers.length === 0 || analyzeMutation.isPending}
              data-testid="button-run-analysis"
            >
              {analyzeMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              Run Analysis
            </Button>
          </div>

          {analyzeMutation.data?.analysis && (
            <Card>
              <CardContent className="p-4">
                <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap" data-testid="text-analysis-result">
                  {analyzeMutation.data.analysis}
                </div>
              </CardContent>
            </Card>
          )}

          {analyzeMutation.isError && (
            <Card className="border-destructive">
              <CardContent className="p-4 flex items-center gap-2 text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span className="text-sm">Analysis failed. Make sure Ollama is running or OPENAI_API_KEY is set.</span>
              </CardContent>
            </Card>
          )}
        </CardContent>
      </Card>

      <div>
        <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
          <h2 className="text-lg font-semibold">Watchlist</h2>
          <Link href="/trading/tickers">
            <Button variant="ghost" size="sm" data-testid="button-manage-tickers">
              Manage
              <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </Link>
        </div>

        {tickersLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(3)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <Skeleton className="h-5 w-16 mb-2" />
                  <Skeleton className="h-4 w-32 mb-3" />
                  <Skeleton className="h-3 w-24" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : activeTickers.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className="rounded-full bg-muted p-4 mb-4">
                <Search className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-medium mb-2">No tickers in watchlist</h3>
              <p className="text-sm text-muted-foreground mb-6 max-w-sm">
                Add stock tickers to your watchlist to start tracking financial data and generating AI analysis.
              </p>
              <Link href="/trading/tickers">
                <Button data-testid="button-add-first-ticker">
                  <Search className="h-4 w-4 mr-2" />
                  Add Tickers
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {activeTickers.map((ticker) => (
              <TickerCard key={ticker.id} ticker={ticker} />
            ))}
          </div>
        )}
      </div>

      {activeSignals.length > 0 && (
        <div>
          <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
            <h2 className="text-lg font-semibold">Active Signals</h2>
            <Link href="/trading/orders">
              <Button variant="ghost" size="sm" data-testid="button-view-signals">
                View All
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {activeSignals.slice(0, 4).map((signal) => (
              <Card key={signal.id} data-testid={`card-signal-${signal.id}`}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <Badge variant={signal.signalType === "buy" ? "default" : "secondary"}>
                      {signal.signalType.toUpperCase()}
                    </Badge>
                    <span className="text-sm text-muted-foreground">
                      Confidence: {signal.confidence}%
                    </span>
                  </div>
                  <p className="text-sm mt-2 line-clamp-2">{signal.reasoning}</p>
                  <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground flex-wrap">
                    {signal.priceAtSignal && <span>Entry: ${signal.priceAtSignal.toFixed(2)}</span>}
                    {signal.targetPrice && <span>Target: ${signal.targetPrice.toFixed(2)}</span>}
                    {signal.stopLoss && <span>Stop: ${signal.stopLoss.toFixed(2)}</span>}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
