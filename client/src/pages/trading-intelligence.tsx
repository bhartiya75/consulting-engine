import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  Activity, TrendingUp, TrendingDown, Shield, Brain,
  BarChart3, Target, AlertTriangle, CheckCircle2, XCircle,
  Eye, Minus, ChevronDown, ChevronUp, Loader2, Zap,
  Clock, DollarSign, Percent, ArrowRight, CircleDot
} from "lucide-react";
import type { Ticker, TradingSignal } from "@shared/schema";

type SignalDirection = "BUY" | "SELL" | "HOLD" | "WATCH" | "NO_TRADE";

interface AgentOutput {
  ticker: string;
  agent: string;
  signal: SignalDirection;
  score: number;
  confidence: number;
  rationaleBullets: string[];
  riskFlags: string[];
  keyFeatures: Record<string, unknown>;
}

interface RegimeFeatures {
  regime: string;
  trendStrength: number;
  volatilityLevel: string;
  momentum: string;
  weights: { technical: number; fundamental: number; sentiment: number; risk: number };
}

interface GuardrailCheck {
  rule: string;
  passed: boolean;
  detail: string;
}

interface AuditEntry {
  timestamp: string;
  agent: string;
  action: string;
  detail: string;
}

interface FullResult {
  ticker: string;
  signal: SignalDirection;
  confidence: number;
  regime: RegimeFeatures;
  entryPrice: number | null;
  targetPrice: number | null;
  stopLoss: number | null;
  riskRewardRatio: number | null;
  positionSizePct: number;
  timeHorizonDays: number;
  agentOutputs: {
    technical: AgentOutput;
    fundamental: AgentOutput;
    sentiment: AgentOutput;
    risk: AgentOutput;
  };
  guardrails: { passed: boolean; checks: GuardrailCheck[]; adjustments: string[] };
  auditLog: AuditEntry[];
}

function signalConfig(signal: SignalDirection) {
  switch (signal) {
    case "BUY": return {
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-500/10 dark:bg-emerald-500/15",
      border: "border-emerald-500/20 dark:border-emerald-500/30",
      badgeBg: "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
      ringColor: "stroke-emerald-500",
      label: "Bullish",
    };
    case "SELL": return {
      color: "text-red-600 dark:text-red-400",
      bg: "bg-red-500/10 dark:bg-red-500/15",
      border: "border-red-500/20 dark:border-red-500/30",
      badgeBg: "bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800",
      ringColor: "stroke-red-500",
      label: "Bearish",
    };
    case "HOLD": return {
      color: "text-blue-600 dark:text-blue-400",
      bg: "bg-blue-500/10 dark:bg-blue-500/15",
      border: "border-blue-500/20 dark:border-blue-500/30",
      badgeBg: "bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800",
      ringColor: "stroke-blue-500",
      label: "Neutral",
    };
    case "WATCH": return {
      color: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-500/10 dark:bg-amber-500/15",
      border: "border-amber-500/20 dark:border-amber-500/30",
      badgeBg: "bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
      ringColor: "stroke-amber-500",
      label: "Monitor",
    };
    case "NO_TRADE": return {
      color: "text-muted-foreground",
      bg: "bg-muted/50",
      border: "border-border",
      badgeBg: "bg-muted text-muted-foreground border-border",
      ringColor: "stroke-muted-foreground",
      label: "No Trade",
    };
    default: return {
      color: "text-foreground",
      bg: "bg-muted/50",
      border: "border-border",
      badgeBg: "bg-muted text-muted-foreground",
      ringColor: "stroke-muted-foreground",
      label: "",
    };
  }
}

function SignalIcon({ signal, className = "h-5 w-5" }: { signal: SignalDirection; className?: string }) {
  switch (signal) {
    case "BUY": return <TrendingUp className={className} />;
    case "SELL": return <TrendingDown className={className} />;
    case "HOLD": return <Minus className={className} />;
    case "WATCH": return <Eye className={className} />;
    case "NO_TRADE": return <XCircle className={className} />;
    default: return null;
  }
}

function ConfidenceRing({ value, signal, size = 120 }: { value: number; signal: SignalDirection; size?: number }) {
  const config = signalConfig(signal);
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted/30"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={config.ringColor}
          style={{ transition: "stroke-dashoffset 0.8s ease-out" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-2xl font-bold ${config.color}`} data-testid="text-confidence-value">{value}%</span>
        <span className="text-[10px] text-muted-foreground uppercase tracking-wider">confidence</span>
      </div>
    </div>
  );
}

function PriceLadder({ entry, target, stop, signal }: {
  entry: number | null;
  target: number | null;
  stop: number | null;
  signal: SignalDirection;
}) {
  if (!entry) return null;

  const prices = [
    { label: "Target", value: target, color: "text-emerald-600 dark:text-emerald-400", dotColor: "bg-emerald-500" },
    { label: "Entry", value: entry, color: "text-foreground", dotColor: "bg-primary" },
    { label: "Stop", value: stop, color: "text-red-600 dark:text-red-400", dotColor: "bg-red-500" },
  ].filter(p => p.value != null);

  if (signal === "SELL") prices.reverse();

  return (
    <div className="flex flex-col gap-3">
      {prices.map((p, i) => (
        <div key={p.label} className="flex flex-wrap items-center gap-3">
          <div className={`h-2.5 w-2.5 rounded-full ${p.dotColor} shrink-0`} />
          <span className="text-xs text-muted-foreground w-12 shrink-0">{p.label}</span>
          <span className={`text-sm font-semibold tabular-nums ${p.color}`} data-testid={`text-price-${p.label.toLowerCase()}`}>
            ${p.value!.toFixed(2)}
          </span>
          {i < prices.length - 1 && (
            <div className="absolute left-[5px] mt-6 w-px h-4 bg-border" style={{ display: "none" }} />
          )}
        </div>
      ))}
    </div>
  );
}

function MetricPill({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 rounded-md bg-muted/50 px-3 py-2">
      <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xs font-semibold ml-auto">{value}</span>
    </div>
  );
}

function AgentCard({ agent, agentName, icon: Icon }: { agent: AgentOutput; agentName: string; icon: React.ElementType }) {
  const [expanded, setExpanded] = useState(false);
  const config = signalConfig(agent.signal);
  const confidencePct = Math.round(agent.confidence * 100);

  return (
    <Card data-testid={`card-agent-${agent.agent}`}>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
            <Icon className="h-4 w-4 text-muted-foreground" />
          </div>
          <div>
            <CardTitle className="text-sm font-medium">{agentName}</CardTitle>
            <span className="text-[11px] text-muted-foreground">{confidencePct}% confident</span>
          </div>
        </div>
        <Badge variant="outline" className={config.badgeBg} data-testid={`text-agent-signal-${agent.agent}`}>
          <SignalIcon signal={agent.signal} className="h-3.5 w-3.5" />
          <span className="ml-1">{agent.signal}</span>
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] text-muted-foreground">Score</span>
            <span className={`text-xs font-semibold tabular-nums ${agent.score >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`} data-testid={`text-agent-score-${agent.agent}`}>
              {agent.score > 0 ? "+" : ""}{agent.score.toFixed(2)}
            </span>
          </div>
          <div className="h-2 rounded-full bg-muted relative overflow-visible">
            <div className="absolute top-0 left-1/2 w-px h-2 bg-border z-10" />
            <div
              className={`absolute top-0 h-2 rounded-full transition-all duration-500 ${agent.score >= 0 ? "bg-emerald-500" : "bg-red-500"}`}
              style={{
                left: agent.score >= 0 ? "50%" : `${((agent.score + 1) / 2) * 100}%`,
                width: `${Math.abs(agent.score) * 50}%`,
              }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] text-muted-foreground">Confidence</span>
            <span className="text-xs font-semibold tabular-nums">{confidencePct}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-muted">
            <div
              className="h-1.5 rounded-full bg-primary/70 transition-all duration-500"
              style={{ width: `${confidencePct}%` }}
            />
          </div>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setExpanded(!expanded)}
          className="w-full text-[11px] text-muted-foreground"
          data-testid={`button-expand-${agent.agent}`}
        >
          {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          {expanded ? "Less detail" : "More detail"}
        </Button>

        {expanded && (
          <div className="space-y-3 pt-1 border-t">
            {agent.rationaleBullets.length > 0 && (
              <div>
                <h4 className="text-[11px] font-medium text-muted-foreground mb-2 uppercase tracking-wider">Analysis</h4>
                <ul className="space-y-1.5">
                  {agent.rationaleBullets.map((b, i) => (
                    <li key={i} className="text-xs flex items-start gap-2">
                      <ArrowRight className="h-3 w-3 text-muted-foreground mt-0.5 shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {agent.riskFlags.length > 0 && (
              <div>
                <h4 className="text-[11px] font-medium text-amber-600 dark:text-amber-400 mb-2 uppercase tracking-wider flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Risk Flags
                </h4>
                <ul className="space-y-1.5">
                  {agent.riskFlags.map((f, i) => (
                    <li key={i} className="text-xs text-amber-600 dark:text-amber-400 flex items-start gap-2">
                      <CircleDot className="h-3 w-3 mt-0.5 shrink-0" />
                      <span>{f}</span>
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

function RegimePanel({ regime }: { regime: RegimeFeatures }) {
  const regimeLabel: Record<string, string> = {
    trending_up: "Trending Up",
    trending_down: "Trending Down",
    ranging: "Ranging / Sideways",
    high_volatility: "High Volatility",
    low_volatility: "Low Volatility",
  };

  const momentumColor = regime.momentum === "bullish"
    ? "text-emerald-600 dark:text-emerald-400"
    : regime.momentum === "bearish"
      ? "text-red-600 dark:text-red-400"
      : "text-muted-foreground";

  return (
    <Card data-testid="card-regime">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
            <Activity className="h-4 w-4 text-muted-foreground" />
          </div>
          <CardTitle className="text-sm font-medium">Market Regime</CardTitle>
        </div>
        <Badge variant="outline">{regimeLabel[regime.regime] ?? regime.regime}</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-md bg-muted/50 p-3 text-center">
            <span className="text-[11px] text-muted-foreground block mb-1">Momentum</span>
            <span className={`text-sm font-semibold capitalize ${momentumColor}`} data-testid="text-regime-momentum">{regime.momentum}</span>
          </div>
          <div className="rounded-md bg-muted/50 p-3 text-center">
            <span className="text-[11px] text-muted-foreground block mb-1">Volatility</span>
            <span className="text-sm font-semibold capitalize" data-testid="text-regime-volatility">{regime.volatilityLevel}</span>
          </div>
          <div className="rounded-md bg-muted/50 p-3 text-center">
            <span className="text-[11px] text-muted-foreground block mb-1">Trend</span>
            <span className="text-sm font-semibold" data-testid="text-regime-trend">{(Math.abs(regime.trendStrength) * 100).toFixed(0)}%</span>
          </div>
        </div>

        <div>
          <h4 className="text-[11px] font-medium text-muted-foreground mb-3 uppercase tracking-wider">
            Agent Weights (regime-adjusted)
          </h4>
          <div className="space-y-2">
            {Object.entries(regime.weights).map(([k, v]) => (
              <div key={k} className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-muted-foreground w-24 capitalize shrink-0">{k}</span>
                <div className="flex-1 h-2 rounded-full bg-muted">
                  <div
                    className="h-2 rounded-full bg-primary/60 transition-all duration-500"
                    style={{ width: `${v * 100}%` }}
                  />
                </div>
                <span className="text-xs font-semibold tabular-nums w-10 text-right" data-testid={`text-regime-weight-${k}`}>{(v * 100).toFixed(0)}%</span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function GuardrailsPanel({ guardrails }: { guardrails: FullResult["guardrails"] }) {
  return (
    <Card data-testid="card-guardrails">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
            <Shield className="h-4 w-4 text-muted-foreground" />
          </div>
          <CardTitle className="text-sm font-medium">Safety Guardrails</CardTitle>
        </div>
        <Badge variant={guardrails.passed ? "outline" : "destructive"}>
          {guardrails.passed ? "All Passed" : "Issues Found"}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-2">
        {guardrails.checks.map((check, i) => (
          <div key={i} className="flex flex-wrap items-center gap-3 rounded-md bg-muted/30 px-3 py-2" data-testid={`text-guardrail-check-${i}`}>
            {check.passed
              ? <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
              : <XCircle className="h-4 w-4 text-red-500 shrink-0" />
            }
            <span className={`text-xs flex-1 ${check.passed ? "text-muted-foreground" : "text-red-600 dark:text-red-400 font-medium"}`}>
              {check.detail}
            </span>
          </div>
        ))}
        {guardrails.adjustments.length > 0 && (
          <div className="pt-3 border-t mt-3">
            <h4 className="text-[11px] font-medium text-amber-600 dark:text-amber-400 mb-2 uppercase tracking-wider">
              Adjustments Applied
            </h4>
            {guardrails.adjustments.map((a, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-400 py-1">
                <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />
                <span>{a}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AuditTrailPanel({ entries }: { entries: AuditEntry[] }) {
  return (
    <Card data-testid="card-audit">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
            <Clock className="h-4 w-4 text-muted-foreground" />
          </div>
          <div>
            <CardTitle className="text-sm font-medium">Audit Trail</CardTitle>
            <span className="text-[11px] text-muted-foreground">{entries.length} events recorded</span>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-0 max-h-80 overflow-auto">
          {entries.map((e, i) => {
            const time = new Date(e.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
            return (
              <div key={i} className="flex flex-wrap items-start gap-3 py-2.5 border-b border-border/40 last:border-0" data-testid={`row-audit-entry-${i}`}>
                <span className="text-[10px] text-muted-foreground tabular-nums shrink-0 mt-0.5 w-16">{time}</span>
                <Badge variant="outline" className="shrink-0 text-[10px] capitalize">{e.agent.replace(/_/g, " ")}</Badge>
                <span className="text-xs text-muted-foreground flex-1 leading-relaxed">{e.detail}</span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function SignalHistoryCard({ signals, tickers }: { signals: TradingSignal[]; tickers: Ticker[] }) {
  const recentSignals = signals.slice(0, 10);

  if (recentSignals.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Zap className="h-8 w-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No signals generated yet</p>
          <p className="text-xs text-muted-foreground/70 mt-1">Select a company above and run analysis</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="card-signal-history">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </div>
          <CardTitle className="text-sm font-medium">Signal History</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className="text-left text-[11px] font-medium text-muted-foreground pb-2 pr-4">Ticker</th>
                <th className="text-left text-[11px] font-medium text-muted-foreground pb-2 pr-4">Signal</th>
                <th className="text-right text-[11px] font-medium text-muted-foreground pb-2 pr-4">Entry</th>
                <th className="text-right text-[11px] font-medium text-muted-foreground pb-2 pr-4">Target</th>
                <th className="text-right text-[11px] font-medium text-muted-foreground pb-2 pr-4">Stop</th>
                <th className="text-right text-[11px] font-medium text-muted-foreground pb-2 pr-4">Conf.</th>
                <th className="text-right text-[11px] font-medium text-muted-foreground pb-2">Date</th>
              </tr>
            </thead>
            <tbody>
              {recentSignals.map((s) => {
                const ticker = tickers.find(t => t.id === s.tickerId);
                const config = signalConfig(s.signalType as SignalDirection);
                return (
                  <tr key={s.id} className="border-b border-border/40 last:border-0" data-testid={`row-signal-${s.id}`}>
                    <td className="py-2.5 pr-4">
                      <span className="text-sm font-semibold" data-testid={`text-signal-ticker-${s.id}`}>{ticker?.symbol ?? "?"}</span>
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge variant="outline" className={config.badgeBg}>
                        <SignalIcon signal={s.signalType as SignalDirection} className="h-3 w-3" />
                        <span className="ml-1">{s.signalType}</span>
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-4 text-right text-xs tabular-nums">
                      {s.entryPrice ? `$${Number(s.entryPrice).toFixed(2)}` : "-"}
                    </td>
                    <td className="py-2.5 pr-4 text-right text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                      {s.targetPrice ? `$${Number(s.targetPrice).toFixed(2)}` : "-"}
                    </td>
                    <td className="py-2.5 pr-4 text-right text-xs tabular-nums text-red-600 dark:text-red-400">
                      {s.stopLoss ? `$${Number(s.stopLoss).toFixed(2)}` : "-"}
                    </td>
                    <td className="py-2.5 pr-4 text-right text-xs font-semibold tabular-nums" data-testid={`text-signal-confidence-${s.id}`}>
                      {s.confidence}%
                    </td>
                    <td className="py-2.5 text-right text-xs text-muted-foreground tabular-nums">
                      {new Date(s.createdAt).toLocaleDateString([], { month: "short", day: "numeric" })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

export default function TradingIntelligence() {
  const [selectedTicker, setSelectedTicker] = useState<string>("");
  const [result, setResult] = useState<FullResult | null>(null);
  const { toast } = useToast();

  const { data: tickers = [] } = useQuery<Ticker[]>({
    queryKey: ["/api/tickers"],
  });

  const { data: signals = [] } = useQuery<TradingSignal[]>({
    queryKey: ["/api/trading/signals"],
  });

  const readyTickers = tickers.filter(t => t.dataStatus === "ready");

  const runAnalysis = useMutation({
    mutationFn: async (tickerId: number) => {
      const res = await apiRequest("POST", "/api/trading/multi-agent", { tickerId });
      return res.json();
    },
    onSuccess: (data) => {
      setResult(data.fullResult);
      queryClient.invalidateQueries({ queryKey: ["/api/trading/signals"] });
      toast({
        title: `Analysis complete: ${data.fullResult.signal}`,
        description: `${data.fullResult.ticker} - Confidence: ${data.fullResult.confidence}%`,
      });
    },
    onError: () => {
      toast({ title: "Analysis failed", description: "Check that financial data is available.", variant: "destructive" });
    },
  });

  const selectedTickerData = tickers.find(t => String(t.id) === selectedTicker);

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight" data-testid="text-page-title">Trading Intelligence</h1>
          <p className="text-sm text-muted-foreground mt-1">Multi-agent analysis with regime-aware signal generation</p>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex items-end gap-4 flex-wrap">
            <div className="flex-1 min-w-[200px]">
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block uppercase tracking-wider">
                Select Company
              </label>
              <Select value={selectedTicker} onValueChange={setSelectedTicker}>
                <SelectTrigger data-testid="select-ticker-trigger">
                  <SelectValue placeholder="Choose a company to analyze..." />
                </SelectTrigger>
                <SelectContent>
                  {readyTickers.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)} data-testid={`option-ticker-${t.symbol}`}>
                      <span className="font-semibold">{t.symbol}</span>
                      <span className="text-muted-foreground ml-2">{t.companyName}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={() => runAnalysis.mutate(Number(selectedTicker))}
              disabled={!selectedTicker || runAnalysis.isPending}
              data-testid="button-run-analysis"
            >
              {runAnalysis.isPending ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Analyzing...</>
              ) : (
                <><Zap className="h-4 w-4" /> Run Analysis</>
              )}
            </Button>
          </div>
          {readyTickers.length === 0 && (
            <p className="text-sm text-muted-foreground mt-3">
              No companies with data ready. Add tickers in the Watchlist first.
            </p>
          )}
        </CardContent>
      </Card>

      {result && (
        <>
          <Card className={`${signalConfig(result.signal).bg} ${signalConfig(result.signal).border} border`} data-testid="card-final-signal">
            <CardContent className="pt-6 pb-6">
              <div className="flex items-center gap-8 flex-wrap">
                <ConfidenceRing value={result.confidence} signal={result.signal} />

                <div className="flex-1 min-w-[200px]">
                  <div className="flex flex-wrap items-center gap-3 mb-1">
                    <span className="text-lg font-bold" data-testid="text-signal-ticker">{result.ticker}</span>
                    {selectedTickerData && (
                      <span className="text-sm text-muted-foreground">{selectedTickerData.companyName}</span>
                    )}
                  </div>
                  <div className={`flex flex-wrap items-center gap-2 text-3xl font-bold mb-2 ${signalConfig(result.signal).color}`}>
                    <SignalIcon signal={result.signal} className="h-7 w-7" />
                    <span data-testid="text-signal-direction">{result.signal}</span>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <Badge variant="outline">{signalConfig(result.signal).label}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {result.timeHorizonDays}-day horizon
                    </span>
                    <span className="text-xs text-muted-foreground" data-testid="text-position-size">
                      {result.positionSizePct}% position size
                    </span>
                  </div>
                </div>

                <div className="flex gap-8 flex-wrap">
                  <PriceLadder
                    entry={result.entryPrice}
                    target={result.targetPrice}
                    stop={result.stopLoss}
                    signal={result.signal}
                  />

                  {result.riskRewardRatio && (
                    <div className="flex flex-col justify-center">
                      <span className="text-[11px] text-muted-foreground mb-1">Risk / Reward</span>
                      <span className="text-xl font-bold tabular-nums" data-testid="text-rr-ratio">{result.riskRewardRatio.toFixed(1)}:1</span>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Tabs defaultValue="agents" className="w-full">
            <TabsList className="w-full justify-start" data-testid="tabs-analysis">
              <TabsTrigger value="agents" data-testid="tab-agents">
                <Brain className="h-3.5 w-3.5 mr-1.5" /> Agents
              </TabsTrigger>
              <TabsTrigger value="regime" data-testid="tab-regime">
                <Activity className="h-3.5 w-3.5 mr-1.5" /> Regime & Guardrails
              </TabsTrigger>
              <TabsTrigger value="audit" data-testid="tab-audit">
                <Clock className="h-3.5 w-3.5 mr-1.5" /> Audit Trail
              </TabsTrigger>
            </TabsList>

            <TabsContent value="agents">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <AgentCard agent={result.agentOutputs.technical} agentName="Technical Analyst" icon={BarChart3} />
                <AgentCard agent={result.agentOutputs.fundamental} agentName="Fundamental Analyst" icon={Brain} />
                <AgentCard agent={result.agentOutputs.sentiment} agentName="Sentiment Analyst" icon={Activity} />
                <AgentCard agent={result.agentOutputs.risk} agentName="Risk Assessor" icon={Shield} />
              </div>
            </TabsContent>

            <TabsContent value="regime">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <RegimePanel regime={result.regime} />
                <GuardrailsPanel guardrails={result.guardrails} />
              </div>
            </TabsContent>

            <TabsContent value="audit">
              <AuditTrailPanel entries={result.auditLog} />
            </TabsContent>
          </Tabs>
        </>
      )}

      <SignalHistoryCard signals={signals} tickers={tickers} />
    </div>
  );
}
