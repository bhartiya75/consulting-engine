import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  Send,
  Loader2,
  AlertCircle,
  BarChart3,
  Briefcase,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle2,
  XCircle,
  Target,
  Shield,
  Zap,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  DollarSign,
  Activity,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Ticker, Analysis } from "@shared/schema";

function AnalysisStatusBadge({ status }: { status: string }) {
  const config: Record<string, { variant: "default" | "secondary" | "outline" | "destructive"; icon: React.ReactNode; label: string }> = {
    pending: { variant: "secondary", icon: <Clock className="h-3 w-3" />, label: "Pending" },
    running: { variant: "default", icon: <Loader2 className="h-3 w-3 animate-spin" />, label: "Running" },
    completed: { variant: "outline", icon: <CheckCircle2 className="h-3 w-3" />, label: "Completed" },
    failed: { variant: "destructive", icon: <XCircle className="h-3 w-3" />, label: "Failed" },
  };
  const c = config[status] || config.pending;
  return (
    <Badge variant={c.variant} className="gap-1">
      {c.icon}
      {c.label}
    </Badge>
  );
}

interface TradingAnalysis {
  investmentThesis?: { bullCase?: string; bearCase?: string };
  recommendation?: string;
  priceTargets?: { base?: number; bull?: number; bear?: number };
  risks?: string[] | string;
  catalysts?: string[] | string;
  technicalAnalysis?: Record<string, unknown> | string;
  overallConfidence?: number | string;
}

function tryParseJSON(text: string): TradingAnalysis | null {
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed === "object" && parsed !== null && (parsed.investmentThesis || parsed.recommendation || parsed.risks)) {
      return parsed as TradingAnalysis;
    }
    return null;
  } catch {
    return null;
  }
}

function recBadgeVariant(rec: string): "default" | "secondary" | "outline" | "destructive" {
  const r = rec.toLowerCase();
  if (r === "buy" || r === "strong buy") return "default";
  if (r === "sell" || r === "strong sell") return "destructive";
  return "secondary";
}

function formatTechnicalValue(key: string, value: unknown): string {
  if (typeof value === "number") return `$${value}`;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(v => typeof v === "number" ? `$${v}` : String(v)).join(", ");
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).map(([k, v]) => `${k}: ${typeof v === "number" ? `$${v}` : v}`).join(", ");
  }
  return String(value);
}

function formatTechnicalKey(key: string): string {
  return key.replace(/([A-Z])/g, " $1").replace(/^./, s => s.toUpperCase()).trim();
}

function StructuredResult({ data, analysisId }: { data: TradingAnalysis; analysisId: number }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="space-y-4 border-t pt-4" data-testid={`text-analysis-result-${analysisId}`}>
      {data.recommendation && (
        <div className="flex items-center gap-3 flex-wrap" data-testid={`text-recommendation-${analysisId}`}>
          <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Recommendation</span>
          <Badge variant={recBadgeVariant(data.recommendation)}>
            {data.recommendation.toLowerCase().includes("buy") ? <TrendingUp className="h-3 w-3 mr-1" /> :
             data.recommendation.toLowerCase().includes("sell") ? <TrendingDown className="h-3 w-3 mr-1" /> :
             <Activity className="h-3 w-3 mr-1" />}
            {data.recommendation}
          </Badge>
          {data.overallConfidence != null && (
            <span className="text-xs text-muted-foreground" data-testid={`text-confidence-${analysisId}`}>
              Confidence: {typeof data.overallConfidence === "number" ? `${data.overallConfidence}%` : data.overallConfidence}
            </span>
          )}
        </div>
      )}

      {data.priceTargets && (
        <div className="grid grid-cols-3 gap-3" data-testid={`text-price-targets-${analysisId}`}>
          {data.priceTargets.bear != null && (
            <div className="rounded-md bg-red-500/10 dark:bg-red-500/15 p-3 text-center">
              <span className="text-[11px] text-muted-foreground block mb-1">Bear Case</span>
              <span className="text-lg font-bold tabular-nums text-red-600 dark:text-red-400" data-testid={`text-price-bear-${analysisId}`}>${data.priceTargets.bear}</span>
            </div>
          )}
          {data.priceTargets.base != null && (
            <div className="rounded-md bg-muted/50 p-3 text-center">
              <span className="text-[11px] text-muted-foreground block mb-1">Base Case</span>
              <span className="text-lg font-bold tabular-nums" data-testid={`text-price-base-${analysisId}`}>${data.priceTargets.base}</span>
            </div>
          )}
          {data.priceTargets.bull != null && (
            <div className="rounded-md bg-emerald-500/10 dark:bg-emerald-500/15 p-3 text-center">
              <span className="text-[11px] text-muted-foreground block mb-1">Bull Case</span>
              <span className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400" data-testid={`text-price-bull-${analysisId}`}>${data.priceTargets.bull}</span>
            </div>
          )}
        </div>
      )}

      {data.investmentThesis && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.investmentThesis.bullCase && (
            <div className="rounded-md bg-emerald-500/5 dark:bg-emerald-500/10 p-4" data-testid={`text-bull-case-${analysisId}`}>
              <div className="flex items-center gap-2 flex-wrap mb-2">
                <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Bull Case</span>
              </div>
              <p className="text-sm leading-relaxed">{data.investmentThesis.bullCase}</p>
            </div>
          )}
          {data.investmentThesis.bearCase && (
            <div className="rounded-md bg-red-500/5 dark:bg-red-500/10 p-4" data-testid={`text-bear-case-${analysisId}`}>
              <div className="flex items-center gap-2 flex-wrap mb-2">
                <TrendingDown className="h-4 w-4 text-red-600 dark:text-red-400" />
                <span className="text-xs font-medium text-red-600 dark:text-red-400 uppercase tracking-wider">Bear Case</span>
              </div>
              <p className="text-sm leading-relaxed">{data.investmentThesis.bearCase}</p>
            </div>
          )}
        </div>
      )}

      {data.risks && (typeof data.risks === "string" ? data.risks.length > 0 : data.risks.length > 0) && (
        <div data-testid={`text-risks-${analysisId}`}>
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <Shield className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400 uppercase tracking-wider">Risks</span>
          </div>
          {typeof data.risks === "string" ? (
            <p className="text-sm leading-relaxed">{data.risks}</p>
          ) : (
            <ul className="space-y-1.5">
              {data.risks.map((risk, i) => (
                <li key={i} className="text-sm flex items-start gap-2">
                  <ArrowRight className="h-3 w-3 text-muted-foreground mt-1 shrink-0" />
                  <span>{risk}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {data.catalysts && (typeof data.catalysts === "string" ? data.catalysts.length > 0 : data.catalysts.length > 0) && (
        <div data-testid={`text-catalysts-${analysisId}`}>
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <Zap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Catalysts</span>
          </div>
          {typeof data.catalysts === "string" ? (
            <p className="text-sm leading-relaxed">{data.catalysts}</p>
          ) : (
            <ul className="space-y-1.5">
              {data.catalysts.map((catalyst, i) => (
                <li key={i} className="text-sm flex items-start gap-2">
                  <ArrowRight className="h-3 w-3 text-muted-foreground mt-1 shrink-0" />
                  <span>{catalyst}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {data.technicalAnalysis && (
        <div data-testid={`text-technical-${analysisId}`}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(!expanded)}
            className="w-full text-[11px] text-muted-foreground"
            data-testid={`button-expand-technical-${analysisId}`}
          >
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {expanded ? "Hide Technical Details" : "Show Technical Details"}
          </Button>
          {expanded && (
            <div className="mt-2 rounded-md bg-muted/30 p-4 space-y-2">
              {typeof data.technicalAnalysis === "string" ? (
                <p className="text-sm leading-relaxed">{data.technicalAnalysis}</p>
              ) : (
                Object.entries(data.technicalAnalysis).map(([key, value]) => (
                  <div key={key} className="flex items-start gap-3 flex-wrap">
                    <span className="text-xs text-muted-foreground shrink-0 w-32">{formatTechnicalKey(key)}</span>
                    <span className="text-xs font-medium flex-1">{formatTechnicalValue(key, value)}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AnalysisCard({ analysis, tickers }: { analysis: Analysis; tickers: Ticker[] }) {
  const ticker = tickers.find(t => t.id === analysis.tickerId);
  const parsedResult = analysis.result ? tryParseJSON(analysis.result) : null;

  return (
    <Card data-testid={`card-analysis-${analysis.id}`}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold" data-testid={`text-analysis-ticker-${analysis.id}`}>
              {ticker?.symbol || "Unknown"}
            </span>
            <Badge variant={analysis.analysisType === "consulting" ? "secondary" : "outline"}>
              {analysis.analysisType === "consulting" ? (
                <Briefcase className="h-3 w-3 mr-1" />
              ) : (
                <TrendingUp className="h-3 w-3 mr-1" />
              )}
              {analysis.analysisType}
            </Badge>
          </div>
          <AnalysisStatusBadge status={analysis.status} />
        </div>
        {analysis.question && (
          <p className="text-sm text-muted-foreground">{analysis.question}</p>
        )}
        {analysis.result && (
          parsedResult ? (
            <StructuredResult data={parsedResult} analysisId={analysis.id} />
          ) : (
            <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap text-sm border-t pt-3" data-testid={`text-analysis-result-${analysis.id}`}>
              {analysis.result}
            </div>
          )
        )}
        {!parsedResult && analysis.confidence !== null && analysis.confidence !== undefined && (
          <div className="text-xs text-muted-foreground">
            Confidence: {analysis.confidence}%
          </div>
        )}
        <div className="text-xs text-muted-foreground" data-testid={`text-analysis-date-${analysis.id}`}>
          {new Date(analysis.createdAt).toLocaleString()}
        </div>
      </CardContent>
    </Card>
  );
}

export default function AnalysisPage() {
  const [selectedTickerId, setSelectedTickerId] = useState<string>("");
  const [analysisType, setAnalysisType] = useState<string>("trading");
  const [question, setQuestion] = useState("");

  const { data: tickers, isLoading: tickersLoading } = useQuery<Ticker[]>({
    queryKey: ["/api/tickers"],
  });

  const { data: analyses, isLoading: analysesLoading } = useQuery<Analysis[]>({
    queryKey: ["/api/analyses"],
    refetchInterval: 5000,
  });

  const runMutation = useMutation({
    mutationFn: async (payload: { tickerId: number; analysisType: string; question: string }) => {
      const res = await apiRequest("POST", "/api/analyses", payload);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/analyses"] });
      setQuestion("");
    },
  });

  const readyTickers = tickers?.filter(t => t.dataStatus === "ready") || [];
  const allTickers = tickers || [];

  const handleRunAnalysis = () => {
    if (!selectedTickerId) return;
    runMutation.mutate({
      tickerId: parseInt(selectedTickerId),
      analysisType,
      question: question || (analysisType === "consulting"
        ? "Provide a comprehensive consulting diagnostic including hypotheses, value levers, risks, and executive summary."
        : "Provide a detailed trading analysis including buy/sell signals, price targets, and risk assessment."),
    });
  };

  const selectedTicker = allTickers.find(t => t.id === parseInt(selectedTickerId));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-analysis-title">Analysis</h1>
        <p className="text-muted-foreground mt-1">
          Run consulting or trading analysis on any company in your watchlist
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Send className="h-5 w-5" />
            New Analysis
          </CardTitle>
          <CardDescription>
            Select a company, choose analysis type, and optionally ask a specific question
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Company</label>
              <Select value={selectedTickerId} onValueChange={setSelectedTickerId}>
                <SelectTrigger data-testid="select-ticker">
                  <SelectValue placeholder="Select a company..." />
                </SelectTrigger>
                <SelectContent>
                  {readyTickers.length > 0 ? (
                    readyTickers.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)} data-testid={`option-ticker-${t.symbol}`}>
                        {t.symbol} - {t.companyName || t.symbol}
                      </SelectItem>
                    ))
                  ) : (
                    allTickers.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)} data-testid={`option-ticker-${t.symbol}`}>
                        {t.symbol} - {t.companyName || t.symbol}
                        {t.dataStatus !== "ready" ? ` (${t.dataStatus})` : ""}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {selectedTicker && selectedTicker.dataStatus !== "ready" && (
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  Data is {selectedTicker.dataStatus}. Analysis works best with fully loaded data.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Analysis Type</label>
              <Select value={analysisType} onValueChange={setAnalysisType}>
                <SelectTrigger data-testid="select-analysis-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="consulting">
                    Consulting - Hypotheses, Value Levers, Risks
                  </SelectItem>
                  <SelectItem value="trading">
                    Trading - Signals, Price Targets, Risk Assessment
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Question (optional)</label>
            <Textarea
              placeholder={analysisType === "consulting"
                ? "e.g. What are the main growth opportunities for this company?"
                : "e.g. Should I buy this stock at the current price? What's the risk/reward?"}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="resize-none min-h-[80px]"
              data-testid="input-analysis-question"
            />
          </div>

          <div className="flex items-center justify-between gap-4 flex-wrap">
            <p className="text-xs text-muted-foreground">
              {readyTickers.length === 0
                ? "Add companies to your watchlist first. Data will be fetched automatically."
                : `${readyTickers.length} companies ready for analysis`}
            </p>
            <Button
              onClick={handleRunAnalysis}
              disabled={!selectedTickerId || runMutation.isPending}
              data-testid="button-run-analysis"
            >
              {runMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              Run Analysis
            </Button>
          </div>

          {runMutation.isError && (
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
        <h2 className="text-lg font-semibold mb-4">Analysis History</h2>

        {analysesLoading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <Skeleton className="h-5 w-32 mb-2" />
                  <Skeleton className="h-4 w-full mb-1" />
                  <Skeleton className="h-4 w-3/4" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : !analyses || analyses.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className="rounded-full bg-muted p-4 mb-4">
                <BarChart3 className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-medium mb-2">No analyses yet</h3>
              <p className="text-sm text-muted-foreground max-w-sm">
                Select a company and run your first analysis above.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {analyses.map((analysis) => (
              <AnalysisCard key={analysis.id} analysis={analysis} tickers={allTickers} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
