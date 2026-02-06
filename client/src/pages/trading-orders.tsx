import { useQuery } from "@tanstack/react-query";
import {
  ClipboardList,
  Activity,
  TrendingUp,
  TrendingDown,
  ArrowUpDown,
  AlertCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { TradingSignal, IbkrOrder } from "@shared/schema";

function SignalTypeBadge({ type }: { type: string }) {
  if (type === "buy") return <Badge variant="default" data-testid={`badge-signal-${type}`}>BUY</Badge>;
  if (type === "sell") return <Badge variant="secondary" data-testid={`badge-signal-${type}`}>SELL</Badge>;
  if (type === "hold") return <Badge variant="outline" data-testid={`badge-signal-${type}`}>HOLD</Badge>;
  return <Badge variant="outline">{type.toUpperCase()}</Badge>;
}

function OrderStatusBadge({ status }: { status: string }) {
  const configs: Record<string, { variant: "default" | "secondary" | "outline" | "destructive" }> = {
    pending: { variant: "outline" },
    submitted: { variant: "default" },
    filled: { variant: "secondary" },
    cancelled: { variant: "destructive" },
    rejected: { variant: "destructive" },
  };
  const config = configs[status] || { variant: "outline" };
  return <Badge variant={config.variant}>{status.toUpperCase()}</Badge>;
}

export default function TradingOrdersPage() {
  const { data: signals, isLoading: signalsLoading } = useQuery<TradingSignal[]>({
    queryKey: ["/api/trading/signals"],
  });

  const { data: orders, isLoading: ordersLoading } = useQuery<IbkrOrder[]>({
    queryKey: ["/api/trading/orders"],
  });

  const activeSignals = signals?.filter(s => s.status === "active") || [];
  const closedSignals = signals?.filter(s => s.status !== "active") || [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-orders-title">Orders & Signals</h1>
        <p className="text-muted-foreground mt-1">
          AI-generated trading signals and IBKR order tracking
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Signals</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-active-signals-count">{activeSignals.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Orders</CardTitle>
            <ClipboardList className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-orders-count">{orders?.length || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">IBKR Status</CardTitle>
            <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Offline</div>
            <p className="text-xs text-muted-foreground mt-1">Connect TWS/Gateway</p>
          </CardContent>
        </Card>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-4">Active Trading Signals</h2>
        {signalsLoading ? (
          <div className="space-y-3">
            {[...Array(2)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <Skeleton className="h-5 w-24 mb-2" />
                  <Skeleton className="h-4 w-full mb-1" />
                  <Skeleton className="h-3 w-48" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : activeSignals.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-10 text-center">
              <div className="rounded-full bg-muted p-3 mb-3">
                <Activity className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="font-medium mb-1">No active signals</h3>
              <p className="text-sm text-muted-foreground max-w-sm">
                Run an AI analysis from the Trading Dashboard to generate trading signals based on your watchlist data.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {activeSignals.map((signal) => (
              <Card key={signal.id} data-testid={`card-active-signal-${signal.id}`}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-2">
                        <SignalTypeBadge type={signal.signalType} />
                        <Badge variant="outline" className="text-xs">
                          Confidence: {signal.confidence}%
                        </Badge>
                        {signal.timeframe && (
                          <Badge variant="outline" className="text-xs">{signal.timeframe}</Badge>
                        )}
                      </div>
                      <p className="text-sm">{signal.reasoning}</p>
                    </div>
                    <div className="text-right shrink-0 space-y-1 text-sm">
                      {signal.priceAtSignal && (
                        <div className="text-muted-foreground">
                          Entry: <span className="font-medium text-foreground">${signal.priceAtSignal.toFixed(2)}</span>
                        </div>
                      )}
                      {signal.targetPrice && (
                        <div className="text-green-600 dark:text-green-400 flex items-center gap-1 justify-end">
                          <TrendingUp className="h-3 w-3" />
                          Target: ${signal.targetPrice.toFixed(2)}
                        </div>
                      )}
                      {signal.stopLoss && (
                        <div className="text-red-600 dark:text-red-400 flex items-center gap-1 justify-end">
                          <TrendingDown className="h-3 w-3" />
                          Stop: ${signal.stopLoss.toFixed(2)}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground mt-2">
                    Created: {new Date(signal.createdAt).toLocaleString()}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {closedSignals.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-4">Past Signals</h2>
          <div className="space-y-3">
            {closedSignals.map((signal) => (
              <Card key={signal.id} className="opacity-75" data-testid={`card-past-signal-${signal.id}`}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <SignalTypeBadge type={signal.signalType} />
                    <Badge variant="outline" className="text-xs">{signal.status}</Badge>
                    <span className="text-sm text-muted-foreground flex-1 truncate">{signal.reasoning}</span>
                    <span className="text-xs text-muted-foreground">{new Date(signal.createdAt).toLocaleDateString()}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold mb-4">IBKR Orders</h2>
        {ordersLoading ? (
          <div className="space-y-3">
            {[...Array(2)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <Skeleton className="h-5 w-32 mb-2" />
                  <Skeleton className="h-4 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : !orders || orders.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-10 text-center">
              <div className="rounded-full bg-muted p-3 mb-3">
                <ClipboardList className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="font-medium mb-1">No orders yet</h3>
              <p className="text-sm text-muted-foreground max-w-sm">
                Orders will appear here once you connect to Interactive Brokers TWS/Gateway and begin executing trades.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => (
              <Card key={order.id} data-testid={`card-order-${order.id}`}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-semibold">{order.symbol}</span>
                        <Badge variant={order.side === "buy" ? "default" : "secondary"}>
                          {order.side.toUpperCase()}
                        </Badge>
                        <OrderStatusBadge status={order.status} />
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {order.orderType} - Qty: {order.quantity}
                        {order.limitPrice && ` @ $${order.limitPrice.toFixed(2)}`}
                      </div>
                      {order.notes && (
                        <p className="text-sm text-muted-foreground mt-1">{order.notes}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0 text-sm">
                      {order.filledPrice && (
                        <div>
                          Filled: <span className="font-medium">${order.filledPrice.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="text-xs text-muted-foreground mt-1">
                        {new Date(order.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-muted-foreground shrink-0" />
            <p className="text-sm text-muted-foreground">
              IBKR integration requires Interactive Brokers TWS or IB Gateway running on your Mac Studio. 
              Connect via the API settings in TWS (Edit &gt; Global Configuration &gt; API &gt; Settings).
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
