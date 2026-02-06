import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Activity, TrendingUp, TrendingDown, Shield, Brain,
  BarChart3, Target, AlertTriangle, CheckCircle2, XCircle,
  Eye, Minus, ChevronDown, ChevronUp, Loader2, Zap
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

function signalColor(signal: SignalDirection): string {
  switch (signal) {
    case "BUY": return "text-emerald-600 dark:text-emerald-400";
    case "SELL": return "text-red-600 dark:text-red-400";
    case "HOLD": return "text-blue-600 dark:text-blue-400";
    case "WATCH": return "text-amber-600 dark:text-amber-400";
    case "NO_TRADE": return "text-muted-foreground";
    default: return "text-foreground";
  }
}

function signalBg(signal: SignalDirection): string {
  switch (signal) {
    case "BUY": return "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800";
    case "SELL": return "bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800";
    case "HOLD": return "bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800";
    case "WATCH": return "bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800";
    case "NO_TRADE": return "bg-muted text-muted-foreground border-border";
    default: return "bg-muted text-muted-foreground";
  }
}

function SignalIcon({ signal }: { signal: SignalDirection }) {
  switch (signal) {
    case "BUY": return <TrendingUp className="h-5 w-5" />;
    case "SELL": return <TrendingDown className="h-5 w-5" />;
    case "HOLD": return <Minus className="h-5 w-5" />;
    case "WATCH": return <Eye className="h-5 w-5" />;
    case "NO_TRADE": return <XCircle className="h-5 w-5" />;
    default: return null;
  }
}

function ScoreBar({ score, label }: { score: number; label: string }) {
  const normalized = ((score + 1) / 2) * 100;
  const isPositive = score > 0;
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-muted-foreground w-20 shrink-0">{label}</span>
      <div className="flex-1 h-2 rounded-full bg-muted overflow-visible relative">
        <div className="absolute top-0 left-1/2 w-px h-2 bg-border" />
        <div
          className={`absolute top-0 h-2 rounded-full transition-all ${isPositive ? "bg-emerald-500" : "bg-red-500"}`}
          style={{
            left: isPositive ? "50%" : `${normalized}%`,
            width: `${Math.abs(normalized - 50)}%`,
          }}
        />
      </div>
      <span className={`text-xs font-medium w-12 text-right ${isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
        {score > 0 ? "+" : ""}{score.toFixed(2)}
      </span>
    </div>
  );
}

function AgentCard({ agent, agentName, icon: Icon }: { agent: AgentOutput; agentName: string; icon: React.ElementType }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card data-testid={`card-agent-${agent.agent}`}>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm font-medium">{agentName}</CardTitle>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className={signalBg(agent.signal)}>
            <SignalIcon signal={agent.signal} />
            <span className="ml-1">{agent.signal}</span>
          </Badge>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setExpanded(!expanded)}
            data-testid={`button-expand-${agent.agent}`}
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <ScoreBar score={agent.score} label="Score" />
        <div className="mt-2 flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Confidence:</span>
          <div className="flex-1 h-1.5 rounded-full bg-muted">
            <div
              className="h-1.5 rounded-full bg-primary transition-all"
              style={{ width: `${agent.confidence * 100}%` }}
            />
          </div>
          <span className="text-xs font-medium">{(agent.confidence * 100).toFixed(0)}%</span>
        </div>

        {expanded && (
          <div className="mt-4 space-y-3">
            <div>
              <h4 className="text-xs font-medium text-muted-foreground mb-1">Analysis</h4>
              <ul className="space-y-1">
                {agent.rationaleBullets.map((b, i) => (
                  <li key={i} className="text-xs flex items-start gap-1.5">
                    <span className="text-muted-foreground mt-0.5 shrink-0">-</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
            {agent.riskFlags.length > 0 && (
              <div>
                <h4 className="text-xs font-medium text-amber-600 dark:text-amber-400 mb-1 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Risk Flags
                </h4>
                <ul className="space-y-1">
                  {agent.riskFlags.map((f, i) => (
                    <li key={i} className="text-xs text-amber-600 dark:text-amber-400">- {f}</li>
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

function RegimeCard({ regime }: { regime: RegimeFeatures }) {
  const regimeLabel: Record<string, string> = {
    trending_up: "Trending Up",
    trending_down: "Trending Down",
    ranging: "Ranging / Sideways",
    high_volatility: "High Volatility",
    low_volatility: "Low Volatility",
  };

  return (
    <Card data-testid="card-regime">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm font-medium">Market Regime</CardTitle>
        </div>
        <Badge variant="outline">{regimeLabel[regime.regime] ?? regime.regime}</Badge>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <span className="text-muted-foreground">Momentum</span>
          <span className="font-medium capitalize">{regime.momentum}</span>
          <span className="text-muted-foreground">Volatility</span>
          <span className="font-medium capitalize">{regime.volatilityLevel}</span>
          <span className="text-muted-foreground">Trend Strength</span>
          <span className="font-medium">{(Math.abs(regime.trendStrength) * 100).toFixed(0)}%</span>
        </div>
        <div className="pt-2 border-t">
          <h4 className="text-xs text-muted-foreground mb-1">Agent Weights (regime-adjusted)</h4>
          <div className="flex gap-1">
            {Object.entries(regime.weights).map(([k, v]) => (
              <div key={k} className="flex-1 text-center">
                <div className="h-12 bg-muted rounded-sm relative overflow-visible">
                  <div
                    className="absolute bottom-0 left-0 right-0 bg-primary/30 rounded-sm"
                    style={{ height: `${v * 100}%` }}
                  />
                </div>
                <span className="text-[10px] text-muted-foreground capitalize mt-1 block">{k.slice(0, 4)}</span>
                <span className="text-[10px] font-medium">{(v * 100).toFixed(0)}%</span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function GuardrailsCard({ guardrails }: { guardrails: FullResult["guardrails"] }) {
  return (
    <Card data-testid="card-guardrails">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm font-medium">Guardrails</CardTitle>
        </div>
        <Badge variant={guardrails.passed ? "outline" : "destructive"}>
          {guardrails.passed ? "All Passed" : "Issues Found"}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-2">
        {guardrails.checks.map((check, i) => (
          <div key={i} className="flex items-start gap-2 text-xs">
            {check.passed
              ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
              : <XCircle className="h-3.5 w-3.5 text-red-500 mt-0.5 shrink-0" />
            }
            <span className={check.passed ? "text-muted-foreground" : "text-red-600 dark:text-red-400"}>
              {check.detail}
            </span>
          </div>
        ))}
        {guardrails.adjustments.length > 0 && (
          <div className="pt-2 border-t">
            <h4 className="text-xs text-amber-600 dark:text-amber-400 mb-1 font-medium">Adjustments</h4>
            {guardrails.adjustments.map((a, i) => (
              <p key={i} className="text-xs text-amber-600 dark:text-amber-400">- {a}</p>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AuditTrail({ entries }: { entries: AuditEntry[] }) {
  const [open, setOpen] = useState(false);

  return (
    <Card data-testid="card-audit">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm font-medium">Audit Trail</CardTitle>
        </div>
        <Button size="sm" variant="ghost" onClick={() => setOpen(!open)} data-testid="button-toggle-audit">
          {open ? "Hide" : "Show"} ({entries.length} entries)
        </Button>
      </CardHeader>
      {open && (
        <CardContent>
          <div className="space-y-1 max-h-64 overflow-auto">
            {entries.map((e, i) => (
              <div key={i} className="flex items-start gap-2 text-xs py-1 border-b border-border/50 last:border-0">
                <Badge variant="outline" className="shrink-0 text-[10px]">{e.agent}</Badge>
                <span className="text-muted-foreground shrink-0">{e.action}</span>
                <span className="flex-1">{e.detail}</span>
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

function SignalHistoryCard({ signals, tickers }: { signals: TradingSignal[]; tickers: Ticker[] }) {
  const recentSignals = signals.slice(0, 10);

  if (recentSignals.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground text-sm">
          No signals generated yet. Select a company and run analysis.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="card-signal-history">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Recent Signals</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {recentSignals.map((s) => {
            const ticker = tickers.find(t => t.id === s.tickerId);
            return (
              <div key={s.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-border/50 last:border-0" data-testid={`row-signal-${s.id}`}>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{ticker?.symbol ?? "?"}</span>
                  <Badge variant="outline" className={signalBg(s.signalType as SignalDirection)}>
                    {s.signalType}
                  </Badge>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  {s.entryPrice && <span>Entry: ${s.entryPrice.toFixed(2)}</span>}
                  {s.targetPrice && <span>Target: ${s.targetPrice.toFixed(2)}</span>}
                  {s.stopLoss && <span>Stop: ${s.stopLoss.toFixed(2)}</span>}
                  <span>{s.confidence}%</span>
                  <span>{new Date(s.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            );
          })}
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

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" data-testid="text-page-title">Trading Intelligence</h1>
        <p className="text-sm text-muted-foreground mt-1">Multi-agent analysis: Technical, Fundamental, Sentiment, Risk</p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex items-end gap-4 flex-wrap">
            <div className="flex-1 min-w-[200px]">
              <label className="text-sm font-medium mb-1.5 block">Company</label>
              <Select value={selectedTicker} onValueChange={setSelectedTicker} data-testid="select-ticker">
                <SelectTrigger data-testid="select-ticker-trigger">
                  <SelectValue placeholder="Select a company..." />
                </SelectTrigger>
                <SelectContent>
                  {readyTickers.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)} data-testid={`option-ticker-${t.symbol}`}>
                      {t.symbol} - {t.companyName}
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
                <><Zap className="h-4 w-4" /> Run Multi-Agent Analysis</>
              )}
            </Button>
          </div>
          {readyTickers.length === 0 && (
            <p className="text-sm text-muted-foreground mt-3">No companies with data ready. Add tickers in the Watchlist first.</p>
          )}
        </CardContent>
      </Card>

      {result && (
        <>
          <Card className={`${signalBg(result.signal)} border`} data-testid="card-final-signal">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-4">
                  <div className={`flex items-center gap-2 text-3xl font-bold ${signalColor(result.signal)}`}>
                    <SignalIcon signal={result.signal} />
                    {result.signal}
                  </div>
                  <div>
                    <div className="text-lg font-semibold">{result.ticker}</div>
                    <div className="text-sm text-muted-foreground">
                      Confidence: {result.confidence}% | Horizon: {result.timeHorizonDays} days
                    </div>
                  </div>
                </div>
                <div className="flex gap-6 text-sm">
                  {result.entryPrice && (
                    <div className="text-center">
                      <div className="text-muted-foreground text-xs">Entry</div>
                      <div className="font-semibold" data-testid="text-entry-price">${result.entryPrice.toFixed(2)}</div>
                    </div>
                  )}
                  {result.targetPrice && (
                    <div className="text-center">
                      <div className="text-muted-foreground text-xs">Target</div>
                      <div className="font-semibold text-emerald-600 dark:text-emerald-400" data-testid="text-target-price">${result.targetPrice.toFixed(2)}</div>
                    </div>
                  )}
                  {result.stopLoss && (
                    <div className="text-center">
                      <div className="text-muted-foreground text-xs">Stop</div>
                      <div className="font-semibold text-red-600 dark:text-red-400" data-testid="text-stop-loss">${result.stopLoss.toFixed(2)}</div>
                    </div>
                  )}
                  {result.riskRewardRatio && (
                    <div className="text-center">
                      <div className="text-muted-foreground text-xs">R:R</div>
                      <div className="font-semibold" data-testid="text-rr-ratio">{result.riskRewardRatio.toFixed(2)}</div>
                    </div>
                  )}
                  <div className="text-center">
                    <div className="text-muted-foreground text-xs">Position</div>
                    <div className="font-semibold" data-testid="text-position-size">{result.positionSizePct}%</div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AgentCard agent={result.agentOutputs.technical} agentName="Technical Analyst" icon={BarChart3} />
            <AgentCard agent={result.agentOutputs.fundamental} agentName="Fundamental Analyst" icon={Brain} />
            <AgentCard agent={result.agentOutputs.sentiment} agentName="Sentiment Analyst" icon={Activity} />
            <AgentCard agent={result.agentOutputs.risk} agentName="Risk Assessor" icon={Shield} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <RegimeCard regime={result.regime} />
            <GuardrailsCard guardrails={result.guardrails} />
          </div>

          <AuditTrail entries={result.auditLog} />
        </>
      )}

      <SignalHistoryCard signals={signals} tickers={tickers} />
    </div>
  );
}
