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
  Sunrise, Loader2, Play, TrendingUp, TrendingDown,
  Minus, Eye, AlertTriangle, Target, Shield,
  ShoppingCart, XCircle, RefreshCw, Wifi, WifiOff,
  DollarSign, BarChart3, ArrowUpDown, ChevronDown, ChevronUp,
} from "lucide-react";
import type { ScreenerRun, ScreenerResult, IbkrOrder } from "@shared/schema";

type SignalDirection = "BUY" | "SELL" | "HOLD" | "WATCH" | "NO_TRADE";

const SIGNAL_CONFIG: Record<SignalDirection, { color: string; icon: typeof TrendingUp; badgeVariant: "default" | "destructive" | "secondary" | "outline" }> = {
  BUY: { color: "text-emerald-600 dark:text-emerald-400", icon: TrendingUp, badgeVariant: "default" },
  SELL: { color: "text-red-600 dark:text-red-400", icon: TrendingDown, badgeVariant: "destructive" },
  HOLD: { color: "text-blue-600 dark:text-blue-400", icon: Minus, badgeVariant: "secondary" },
  WATCH: { color: "text-amber-600 dark:text-amber-400", icon: Eye, badgeVariant: "outline" },
  NO_TRADE: { color: "text-muted-foreground", icon: AlertTriangle, badgeVariant: "outline" },
};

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

function formatPrice(price: number | null): string {
  if (!price) return "N/A";
  return `$${price.toFixed(2)}`;
}

function formatMarketCap(cap: number | null): string {
  if (!cap) return "N/A";
  if (cap >= 1e12) return `$${(cap / 1e12).toFixed(1)}T`;
  if (cap >= 1e9) return `$${(cap / 1e9).toFixed(1)}B`;
  if (cap >= 1e6) return `$${(cap / 1e6).toFixed(0)}M`;
  return `$${cap.toLocaleString()}`;
}

interface IbkrStatus {
  connected: boolean;
  authenticated: boolean;
  accountId: string | null;
}

interface OrderFormState {
  symbol: string;
  side: "BUY" | "SELL";
  quantity: number;
  orderType: "MKT" | "LMT" | "STP";
  limitPrice: number | undefined;
  stopPrice: number | undefined;
  resultId: number | null;
}

export default function DayTradingPage() {
  const { toast } = useToast();
  const [scanRunId, setScanRunId] = useState<number | null>(null);
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [orderForm, setOrderForm] = useState<OrderFormState | null>(null);

  const ibkrStatusQuery = useQuery<IbkrStatus>({
    queryKey: ["/api/day-trading/ibkr/status"],
    refetchInterval: 15000,
  });

  const ordersQuery = useQuery<IbkrOrder[]>({
    queryKey: ["/api/trading/orders"],
  });

  const runsQuery = useQuery<ScreenerRun[]>({
    queryKey: ["/api/screener/runs"],
    refetchInterval: 5000,
  });

  const morningScans = (runsQuery.data || []).filter(r => r.name?.startsWith("Morning Scan"));
  const latestScan = morningScans[0];
  const activeScan = morningScans.find(
    r => r.status === "pending" || r.status === "fetching" || r.status === "screening"
  );

  useEffect(() => {
    if (morningScans.length > 0 && !scanRunId) {
      const completed = morningScans.find(r => r.status === "completed");
      if (completed) setScanRunId(completed.id);
    }
  }, [morningScans, scanRunId]);

  const selectedRun = runsQuery.data?.find(r => r.id === scanRunId);
  const isRunComplete = selectedRun?.status === "completed";

  const resultsQuery = useQuery<ScreenerResult[]>({
    queryKey: ["/api/screener/runs", scanRunId, "results"],
    enabled: !!scanRunId && isRunComplete,
    staleTime: 60000,
  });

  const scanMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/day-trading/morning-scan", {
        exchange: "NYSE,NASDAQ",
        marketCapMoreThan: 10000000000,
        limit: 15,
      });
      return res.json();
    },
    onSuccess: (data: ScreenerRun) => {
      setScanRunId(data.id);
      queryClient.invalidateQueries({ queryKey: ["/api/screener/runs"] });
      toast({ title: "Morning Scan Started", description: "Scanning top 15 large cap stocks..." });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to start morning scan", variant: "destructive" });
    },
  });

  const placeOrderMutation = useMutation({
    mutationFn: async (order: {
      symbol: string;
      side: string;
      quantity: number;
      orderType: string;
      limitPrice?: number;
      stopPrice?: number;
    }) => {
      const res = await apiRequest("POST", "/api/day-trading/place-order", order);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trading/orders"] });
      setOrderForm(null);
      toast({ title: "Order Created", description: "Order has been placed successfully" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to place order", variant: "destructive" });
    },
  });

  const cancelOrderMutation = useMutation({
    mutationFn: async (orderId: number) => {
      const res = await apiRequest("POST", "/api/day-trading/cancel-order", { orderId });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trading/orders"] });
      toast({ title: "Order Cancelled" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to cancel order", variant: "destructive" });
    },
  });

  const results = resultsQuery.data || [];
  const buyResults = results.filter(r => r.signal === "BUY").sort((a, b) => (b.confidence || 0) - (a.confidence || 0));
  const sellResults = results.filter(r => r.signal === "SELL").sort((a, b) => (b.confidence || 0) - (a.confidence || 0));
  const allActionable = [...buyResults, ...sellResults];

  const todayOrders = (ordersQuery.data || []).filter(o => {
    const created = new Date(o.createdAt);
    const today = new Date();
    return created.toDateString() === today.toDateString();
  });

  function getOrderPrice(o: IbkrOrder): number {
    return o.filledPrice || o.limitPrice || o.stopPrice || 0;
  }

  const longExposure = todayOrders
    .filter(o => o.side === "BUY" && o.status !== "cancelled")
    .reduce((sum, o) => sum + (o.quantity * getOrderPrice(o)), 0);
  const shortExposure = todayOrders
    .filter(o => o.side === "SELL" && o.status !== "cancelled")
    .reduce((sum, o) => sum + (o.quantity * getOrderPrice(o)), 0);

  function openOrderForm(result: ScreenerResult) {
    setOrderForm({
      symbol: result.symbol,
      side: result.signal === "SELL" ? "SELL" : "BUY",
      quantity: 10,
      orderType: "LMT",
      limitPrice: result.entryPrice || result.price || undefined,
      stopPrice: result.stopLoss || undefined,
      resultId: result.id,
    });
  }

  function submitOrder() {
    if (!orderForm) return;
    placeOrderMutation.mutate({
      symbol: orderForm.symbol,
      side: orderForm.side,
      quantity: orderForm.quantity,
      orderType: orderForm.orderType,
      limitPrice: orderForm.orderType === "LMT" ? orderForm.limitPrice : undefined,
      stopPrice: orderForm.orderType === "STP" ? orderForm.stopPrice : undefined,
    });
  }

  const ibkrStatus = ibkrStatusQuery.data;
  const isConnected = ibkrStatus?.connected && ibkrStatus?.authenticated;

  return (
    <div className="flex flex-col h-full overflow-auto space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-daytrading-title">Day Trading</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Pre-market scan, ranked signals, and order management
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant={isConnected ? "default" : "outline"} data-testid="badge-ibkr-status">
            {isConnected ? <Wifi className="h-3 w-3 mr-1" /> : <WifiOff className="h-3 w-3 mr-1" />}
            IBKR {isConnected ? "Connected" : "Offline"}
          </Badge>
          <Button
            onClick={() => scanMutation.mutate()}
            disabled={scanMutation.isPending || !!activeScan}
            data-testid="button-morning-scan"
          >
            {scanMutation.isPending || activeScan ? (
              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
            ) : (
              <Sunrise className="h-4 w-4 mr-1" />
            )}
            {activeScan ? "Scanning..." : "Morning Scan"}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Buy Signals</CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-buy-count">{buyResults.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Sell Signals</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-sell-count">{sellResults.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Long Exposure</CardTitle>
            <DollarSign className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-long-exposure">
              ${longExposure.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Short Exposure</CardTitle>
            <DollarSign className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-short-exposure">
              ${shortExposure.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </div>
          </CardContent>
        </Card>
      </div>

      {activeScan && (
        <Card data-testid="card-scan-progress">
          <CardContent className="pt-4">
            <ScanProgress run={activeScan} />
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="signals" className="flex-1">
        <TabsList data-testid="tabs-daytrading">
          <TabsTrigger value="signals" data-testid="tab-signals">
            <Target className="h-4 w-4 mr-1" />
            Scan Results
          </TabsTrigger>
          <TabsTrigger value="orders" data-testid="tab-orders">
            <ShoppingCart className="h-4 w-4 mr-1" />
            Orders ({todayOrders.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="signals" className="space-y-3 mt-3">
          {!isRunComplete && !activeScan && results.length === 0 && (
            <Card>
              <CardContent className="pt-6 text-center">
                <Sunrise className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                <p className="text-muted-foreground">
                  Run a morning scan to generate trading signals
                </p>
                <Button
                  className="mt-4"
                  onClick={() => scanMutation.mutate()}
                  disabled={scanMutation.isPending}
                  data-testid="button-morning-scan-empty"
                >
                  <Play className="h-4 w-4 mr-1" />
                  Start Morning Scan
                </Button>
              </CardContent>
            </Card>
          )}

          {morningScans.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-muted-foreground font-medium">Past Scans:</span>
              {morningScans.filter(r => r.status === "completed").slice(0, 5).map(run => (
                <Button
                  key={run.id}
                  size="sm"
                  variant={scanRunId === run.id ? "default" : "outline"}
                  onClick={() => setScanRunId(run.id)}
                  data-testid={`button-scan-${run.id}`}
                >
                  {run.name}
                </Button>
              ))}
            </div>
          )}

          {resultsQuery.isLoading && (
            <div className="space-y-2">
              {[1, 2, 3].map(i => (
                <Card key={i}>
                  <CardContent className="pt-4">
                    <div className="h-12 bg-muted rounded-md animate-pulse" />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {allActionable.length > 0 && (
            <div className="space-y-2">
              {allActionable.map((result, idx) => (
                <ResultRow
                  key={result.id}
                  result={result}
                  rank={idx + 1}
                  expanded={expandedRow === result.id}
                  onToggle={() => setExpandedRow(expandedRow === result.id ? null : result.id)}
                  onTrade={() => openOrderForm(result)}
                />
              ))}
            </div>
          )}

          {isRunComplete && allActionable.length === 0 && results.length > 0 && (
            <Card>
              <CardContent className="pt-6 text-center">
                <Shield className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                <p className="text-muted-foreground">
                  No actionable BUY or SELL signals found. All stocks are HOLD, WATCH, or NO_TRADE.
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="orders" className="space-y-3 mt-3">
          {todayOrders.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-center">
                <ShoppingCart className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                <p className="text-muted-foreground">
                  No orders placed today. Select a signal from scan results to place an order.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {todayOrders.map(order => (
                <OrderRow
                  key={order.id}
                  order={order}
                  onCancel={() => cancelOrderMutation.mutate(order.id)}
                  cancelling={cancelOrderMutation.isPending}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {orderForm && (
        <OrderDialog
          form={orderForm}
          onChange={setOrderForm}
          onSubmit={submitOrder}
          onClose={() => setOrderForm(null)}
          isPending={placeOrderMutation.isPending}
        />
      )}
    </div>
  );
}

function ScanProgress({ run }: { run: ScreenerRun }) {
  const pct = run.totalStocks && run.totalStocks > 0
    ? Math.round(((run.processedStocks || 0) / run.totalStocks) * 100)
    : 0;

  return (
    <div className="space-y-2" data-testid="scan-progress">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span className="text-sm font-medium">
            {run.status === "fetching" ? "Fetching universe..." : "Analyzing stocks..."}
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

function ResultRow({
  result,
  rank,
  expanded,
  onToggle,
  onTrade,
}: {
  result: ScreenerResult;
  rank: number;
  expanded: boolean;
  onToggle: () => void;
  onTrade: () => void;
}) {
  const config = SIGNAL_CONFIG[result.signal as SignalDirection] || SIGNAL_CONFIG.HOLD;
  const rr = result.riskRewardRatio;
  const agentSummary = result.agentSummary as any;

  return (
    <Card className="hover-elevate" data-testid={`card-result-${result.symbol}`}>
      <CardContent className="pt-4 pb-3">
        <div className="flex items-center gap-3 flex-wrap cursor-pointer" onClick={onToggle}>
          <span className="text-xs font-bold text-muted-foreground w-5 tabular-nums">#{rank}</span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold" data-testid={`text-symbol-${result.symbol}`}>{result.symbol}</span>
              <span className="text-sm text-muted-foreground truncate max-w-[200px]">{result.companyName}</span>
            </div>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              <span className="text-sm tabular-nums">{formatPrice(result.price)}</span>
              <span className="text-xs text-muted-foreground">{formatMarketCap(result.marketCap)}</span>
              {result.regime && (
                <Badge variant="outline" className="text-xs">{result.regime}</Badge>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <SignalBadge signal={result.signal} />
            <ConfidenceBar value={result.confidence || 0} />
            <Button
              size="sm"
              onClick={(e) => { e.stopPropagation(); onTrade(); }}
              data-testid={`button-trade-${result.symbol}`}
            >
              <ShoppingCart className="h-3 w-3 mr-1" />
              Trade
            </Button>
            <Button
              size="icon"
              variant="ghost"
              onClick={(e) => { e.stopPropagation(); onToggle(); }}
              data-testid={`button-expand-${result.symbol}`}
            >
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {expanded && (
          <div className="mt-4 pt-4 border-t space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <span className="text-xs text-muted-foreground">Entry</span>
                <p className="font-medium tabular-nums text-sm">{formatPrice(result.entryPrice)}</p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Target</span>
                <p className="font-medium tabular-nums text-sm text-emerald-600 dark:text-emerald-400">{formatPrice(result.targetPrice)}</p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Stop Loss</span>
                <p className="font-medium tabular-nums text-sm text-red-600 dark:text-red-400">{formatPrice(result.stopLoss)}</p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">R:R Ratio</span>
                <p className="font-medium tabular-nums text-sm">{rr ? `${rr.toFixed(1)}:1` : "N/A"}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <span className="text-xs text-muted-foreground">Technical</span>
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-sm font-medium tabular-nums">
                    {result.technicalScore?.toFixed(2)}
                  </span>
                  {agentSummary?.technical && (
                    <Badge variant="outline" className="text-xs">
                      {agentSummary.technical.signal}
                    </Badge>
                  )}
                </div>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Fundamental</span>
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-sm font-medium tabular-nums">
                    {result.fundamentalScore?.toFixed(2)}
                  </span>
                  {agentSummary?.fundamental && (
                    <Badge variant="outline" className="text-xs">
                      {agentSummary.fundamental.signal}
                    </Badge>
                  )}
                </div>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Risk</span>
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-sm font-medium tabular-nums">
                    {result.riskScore?.toFixed(2)}
                  </span>
                  {agentSummary?.risk && (
                    <Badge variant="outline" className="text-xs">
                      {agentSummary.risk.signal}
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            {agentSummary?.technical?.rationale && (
              <div>
                <span className="text-xs text-muted-foreground block mb-1">Key Rationale</span>
                <ul className="text-xs text-muted-foreground space-y-0.5">
                  {(agentSummary.technical.rationale as string[]).slice(0, 3).map((r: string, i: number) => (
                    <li key={i} className="flex items-start gap-1">
                      <span className="shrink-0 mt-0.5">-</span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function OrderRow({
  order,
  onCancel,
  cancelling,
}: {
  order: IbkrOrder;
  onCancel: () => void;
  cancelling: boolean;
}) {
  const isBuy = order.side === "BUY";

  return (
    <Card data-testid={`card-order-${order.id}`}>
      <CardContent className="pt-4 pb-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold">{order.symbol}</span>
              <Badge variant={isBuy ? "default" : "destructive"}>
                {order.side}
              </Badge>
              <Badge variant="outline">{order.orderType}</Badge>
              <Badge variant="secondary">{order.status.toUpperCase()}</Badge>
            </div>
            <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground flex-wrap">
              <span>Qty: {order.quantity}</span>
              {order.limitPrice && <span>Limit: ${order.limitPrice.toFixed(2)}</span>}
              {order.stopPrice && <span>Stop: ${order.stopPrice.toFixed(2)}</span>}
              {order.filledPrice && <span>Filled: ${order.filledPrice.toFixed(2)}</span>}
              <span>{new Date(order.createdAt).toLocaleTimeString()}</span>
            </div>
          </div>
          {order.status === "pending" && (
            <Button
              size="sm"
              variant="outline"
              onClick={onCancel}
              disabled={cancelling}
              data-testid={`button-cancel-order-${order.id}`}
            >
              {cancelling ? <Loader2 className="h-3 w-3 animate-spin" /> : <XCircle className="h-3 w-3 mr-1" />}
              Cancel
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function OrderDialog({
  form,
  onChange,
  onSubmit,
  onClose,
  isPending,
}: {
  form: OrderFormState;
  onChange: (form: OrderFormState) => void;
  onSubmit: () => void;
  onClose: () => void;
  isPending: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" data-testid="dialog-order">
      <Card className="w-full max-w-md mx-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 flex-wrap">
            <ShoppingCart className="h-5 w-5" />
            Place Order - {form.symbol}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Side</Label>
              <Select
                value={form.side}
                onValueChange={(v) => onChange({ ...form, side: v as "BUY" | "SELL" })}
              >
                <SelectTrigger data-testid="select-side">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BUY">BUY</SelectItem>
                  <SelectItem value="SELL">SELL</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Order Type</Label>
              <Select
                value={form.orderType}
                onValueChange={(v) => onChange({ ...form, orderType: v as "MKT" | "LMT" | "STP" })}
              >
                <SelectTrigger data-testid="select-order-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MKT">Market</SelectItem>
                  <SelectItem value="LMT">Limit</SelectItem>
                  <SelectItem value="STP">Stop</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label className="text-xs">Quantity</Label>
            <Input
              type="number"
              min={1}
              value={form.quantity}
              onChange={(e) => onChange({ ...form, quantity: parseInt(e.target.value) || 1 })}
              data-testid="input-quantity"
            />
          </div>

          {form.orderType === "LMT" && (
            <div>
              <Label className="text-xs">Limit Price</Label>
              <Input
                type="number"
                step="0.01"
                value={form.limitPrice || ""}
                onChange={(e) => onChange({ ...form, limitPrice: parseFloat(e.target.value) || undefined })}
                data-testid="input-limit-price"
              />
            </div>
          )}

          {form.orderType === "STP" && (
            <div>
              <Label className="text-xs">Stop Price</Label>
              <Input
                type="number"
                step="0.01"
                value={form.stopPrice || ""}
                onChange={(e) => onChange({ ...form, stopPrice: parseFloat(e.target.value) || undefined })}
                data-testid="input-stop-price"
              />
            </div>
          )}

          <div className="flex items-center gap-2 justify-end flex-wrap">
            <Button variant="outline" onClick={onClose} data-testid="button-cancel-dialog">
              Cancel
            </Button>
            <Button
              onClick={onSubmit}
              disabled={isPending || form.quantity < 1}
              data-testid="button-submit-order"
            >
              {isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <ShoppingCart className="h-4 w-4 mr-1" />}
              {form.side === "BUY" ? "Buy" : "Sell"} {form.quantity} {form.symbol}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
