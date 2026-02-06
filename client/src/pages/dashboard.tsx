import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  TrendingUp,
  TrendingDown,
  Search,
  BarChart3,
  Activity,
  ArrowRight,
  Send,
  CheckCircle2,
  Clock,
  Loader2,
  Database,
  AlertCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { Ticker, TradingSignal, Analysis } from "@shared/schema";

function formatMarketCap(cap: number | null): string {
  if (!cap) return "N/A";
  if (cap >= 1e12) return `$${(cap / 1e12).toFixed(1)}T`;
  if (cap >= 1e9) return `$${(cap / 1e9).toFixed(1)}B`;
  if (cap >= 1e6) return `$${(cap / 1e6).toFixed(0)}M`;
  return `$${cap.toFixed(0)}`;
}

function DataStatusBadge({ status }: { status: string }) {
  const config: Record<string, { variant: "default" | "secondary" | "outline" | "destructive"; label: string }> = {
    pending: { variant: "secondary", label: "Pending" },
    fetching: { variant: "default", label: "Fetching..." },
    ready: { variant: "outline", label: "Ready" },
    error: { variant: "destructive", label: "Error" },
  };
  const c = config[status] || config.pending;
  return <Badge variant={c.variant}>{c.label}</Badge>;
}

function CompanyCard({ ticker }: { ticker: Ticker }) {
  const isPositive = (ticker.changesPercentage || 0) >= 0;
  return (
    <Card className="hover-elevate cursor-pointer" data-testid={`card-company-${ticker.symbol}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold" data-testid={`text-symbol-${ticker.id}`}>{ticker.symbol}</span>
              <DataStatusBadge status={ticker.dataStatus} />
            </div>
            <p className="text-sm text-muted-foreground truncate mt-1">{ticker.companyName || ticker.symbol}</p>
          </div>
          {ticker.price && (
            <div className="text-right shrink-0">
              <div className="font-semibold">${ticker.price.toFixed(2)}</div>
              <div className={`text-xs flex items-center gap-0.5 justify-end ${isPositive ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                {ticker.changesPercentage?.toFixed(2) || "0.00"}%
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground flex-wrap">
          {ticker.sector && <span>{ticker.sector}</span>}
          {ticker.marketCap && <span>{formatMarketCap(ticker.marketCap)}</span>}
        </div>
      </CardContent>
    </Card>
  );
}

function StatCard({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: string | number;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const { data: tickers, isLoading } = useQuery<Ticker[]>({
    queryKey: ["/api/tickers"],
    refetchInterval: 10000,
  });

  const { data: signals } = useQuery<TradingSignal[]>({
    queryKey: ["/api/trading/signals"],
  });

  const { data: analyses } = useQuery<Analysis[]>({
    queryKey: ["/api/analyses"],
  });

  const companies = tickers || [];
  const readyCompanies = companies.filter(t => t.dataStatus === "ready");
  const fetchingCompanies = companies.filter(t => t.dataStatus === "fetching");
  const activeSignals = signals?.filter(s => s.status === "active") || [];
  const recentAnalyses = analyses?.slice(0, 3) || [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-dashboard-title">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          AI-powered intelligence platform overview
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {isLoading ? (
          <>
            {[...Array(4)].map((_, i) => (
              <Card key={i}>
                <CardHeader className="pb-2"><Skeleton className="h-4 w-24" /></CardHeader>
                <CardContent><Skeleton className="h-8 w-12 mb-1" /><Skeleton className="h-3 w-32" /></CardContent>
              </Card>
            ))}
          </>
        ) : (
          <>
            <StatCard
              title="Companies"
              value={companies.length}
              description="In your watchlist"
              icon={Search}
            />
            <StatCard
              title="Data Ready"
              value={readyCompanies.length}
              description="Ready for analysis"
              icon={CheckCircle2}
            />
            <StatCard
              title="Analyses"
              value={analyses?.length || 0}
              description="Total analyses run"
              icon={BarChart3}
            />
            <StatCard
              title="Active Signals"
              value={activeSignals.length}
              description="Trading signals open"
              icon={Activity}
            />
          </>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Quick Actions</CardTitle>
            <CardDescription>Add companies and run analysis</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link href="/analysis">
              <Button data-testid="button-run-analysis">
                <Send className="h-4 w-4 mr-2" />
                Run Analysis
              </Button>
            </Link>
            <Link href="/watchlist">
              <Button variant="outline" data-testid="button-manage-watchlist">
                <Search className="h-4 w-4 mr-2" />
                Manage Watchlist
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">System Status</CardTitle>
            <CardDescription>AI model and data pipeline</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">AI Model</span>
              <span className="font-medium">Ollama / OpenAI</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Data Source</span>
              <span className="font-medium">FMP API</span>
            </div>
            {fetchingCompanies.length > 0 && (
              <div className="flex items-center gap-2 text-xs pt-1">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Fetching data for {fetchingCompanies.map(t => t.symbol).join(", ")}...</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div>
        <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
          <h2 className="text-lg font-semibold">Companies</h2>
          <Link href="/watchlist">
            <Button variant="ghost" size="sm" data-testid="button-see-all-companies">
              Manage
              <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </Link>
        </div>

        {isLoading ? (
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
        ) : companies.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className="rounded-full bg-muted p-4 mb-4">
                <Search className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-medium mb-2">No companies yet</h3>
              <p className="text-sm text-muted-foreground mb-6 max-w-sm">
                Add a company to your watchlist. Financial data will be fetched automatically and prepared for AI analysis.
              </p>
              <Link href="/watchlist">
                <Button data-testid="button-add-first-company">
                  <Search className="h-4 w-4 mr-2" />
                  Add Company
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {companies.map((ticker) => (
              <CompanyCard key={ticker.id} ticker={ticker} />
            ))}
          </div>
        )}
      </div>

      {recentAnalyses.length > 0 && (
        <div>
          <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
            <h2 className="text-lg font-semibold">Recent Analyses</h2>
            <Link href="/analysis">
              <Button variant="ghost" size="sm" data-testid="button-see-all-analyses">
                View All
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </Link>
          </div>
          <div className="space-y-3">
            {recentAnalyses.map((analysis) => {
              const ticker = companies.find(t => t.id === analysis.tickerId);
              return (
                <Card key={analysis.id} data-testid={`card-recent-analysis-${analysis.id}`}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium">{ticker?.symbol || "Unknown"}</span>
                        <Badge variant="outline">{analysis.analysisType}</Badge>
                      </div>
                      <Badge variant={analysis.status === "completed" ? "outline" : analysis.status === "failed" ? "destructive" : "secondary"}>
                        {analysis.status}
                      </Badge>
                    </div>
                    {analysis.result && (
                      <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{analysis.result.substring(0, 200)}...</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
