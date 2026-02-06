import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  Send,
  Loader2,
  AlertCircle,
  Search,
  BarChart3,
  Briefcase,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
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

function AnalysisCard({ analysis, tickers }: { analysis: Analysis; tickers: Ticker[] }) {
  const ticker = tickers.find(t => t.id === analysis.tickerId);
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
          <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap text-sm border-t pt-3" data-testid={`text-analysis-result-${analysis.id}`}>
            {analysis.result}
          </div>
        )}
        {analysis.confidence !== null && analysis.confidence !== undefined && (
          <div className="text-xs text-muted-foreground">
            Confidence: {analysis.confidence}%
          </div>
        )}
        <div className="text-xs text-muted-foreground">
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
