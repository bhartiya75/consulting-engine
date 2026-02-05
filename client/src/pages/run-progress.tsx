import { useQuery } from "@tanstack/react-query";
import { useParams, Link, useLocation } from "wouter";
import { 
  ArrowLeft, 
  Loader2, 
  CheckCircle2, 
  AlertCircle,
  Clock,
  FileText,
  Brain,
  Lightbulb,
  TrendingUp,
  BookOpen,
  Eye
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { Run, Artifact } from "@shared/schema";
import { useEffect } from "react";
import { queryClient } from "@/lib/queryClient";

const PROCESSING_STEPS = [
  { id: "extract", label: "Extracting document content", icon: FileText, threshold: 15 },
  { id: "analyze", label: "Analyzing key themes", icon: Brain, threshold: 35 },
  { id: "hypotheses", label: "Generating hypotheses", icon: Lightbulb, threshold: 55 },
  { id: "levers", label: "Identifying value levers", icon: TrendingUp, threshold: 75 },
  { id: "summary", label: "Creating executive summary", icon: BookOpen, threshold: 90 },
  { id: "complete", label: "Finalizing artifacts", icon: CheckCircle2, threshold: 100 },
];

function getActiveStep(progress: number) {
  for (let i = PROCESSING_STEPS.length - 1; i >= 0; i--) {
    if (progress >= PROCESSING_STEPS[i].threshold) {
      return i + 1 < PROCESSING_STEPS.length ? i + 1 : i;
    }
  }
  return 0;
}

export default function RunProgress() {
  const params = useParams<{ id: string; runId: string }>();
  const projectId = parseInt(params.id || "0");
  const runId = parseInt(params.runId || "0");
  const [, navigate] = useLocation();

  const { data: run, isLoading: runLoading } = useQuery<Run>({
    queryKey: ["/api/runs", runId],
    enabled: runId > 0,
    refetchInterval: (data) => {
      // Poll every 2 seconds while running
      if (data?.state?.data?.status === "running") return 2000;
      return false;
    },
  });

  const { data: artifact } = useQuery<Artifact>({
    queryKey: ["/api/runs", runId, "artifact"],
    enabled: run?.status === "completed",
  });

  // Navigate to artifact when complete
  useEffect(() => {
    if (run?.status === "completed" && artifact) {
      // Small delay to show completion state
      const timer = setTimeout(() => {
        navigate(`/projects/${projectId}/artifacts/${artifact.id}`);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [run?.status, artifact, navigate, projectId]);

  if (runLoading) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <Skeleton className="h-8 w-64" />
        <Card>
          <CardContent className="p-8">
            <Skeleton className="h-4 w-full mb-4" />
            <Skeleton className="h-32" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!run) {
    return (
      <Card className="max-w-2xl mx-auto">
        <CardContent className="p-8 text-center">
          <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-lg font-medium mb-2">Run not found</h2>
          <Link href={`/projects/${projectId}`}>
            <Button>Back to Project</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const progress = run.progress || 0;
  const activeStepIndex = getActiveStep(progress);
  const isComplete = run.status === "completed";
  const isFailed = run.status === "failed";

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <Button 
          variant="ghost" 
          onClick={() => navigate(`/projects/${projectId}`)}
          className="mb-4"
          data-testid="button-back-to-project"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Project
        </Button>
        
        <h1 className="text-2xl font-bold tracking-tight">
          {isComplete ? "Analysis Complete" : isFailed ? "Analysis Failed" : "Analysis in Progress"}
        </h1>
        <p className="text-muted-foreground mt-1">
          {run.mode === "pre" ? "Pre-Diagnostic" : "Deep Diagnostic"} Run
        </p>
      </div>

      {/* Status Card */}
      <Card>
        <CardContent className="p-6">
          {isFailed ? (
            <div className="text-center py-4">
              <div className="rounded-full bg-destructive/10 p-4 w-fit mx-auto mb-4">
                <AlertCircle className="h-8 w-8 text-destructive" />
              </div>
              <h3 className="font-medium text-lg mb-2">Analysis Failed</h3>
              <p className="text-muted-foreground text-sm mb-4">
                {run.progressMessage || "An error occurred during processing. Please try again."}
              </p>
              <Link href={`/projects/${projectId}`}>
                <Button>Return to Project</Button>
              </Link>
            </div>
          ) : isComplete ? (
            <div className="text-center py-4">
              <div className="rounded-full bg-chart-3/10 p-4 w-fit mx-auto mb-4">
                <CheckCircle2 className="h-8 w-8 text-chart-3" />
              </div>
              <h3 className="font-medium text-lg mb-2">Analysis Complete</h3>
              <p className="text-muted-foreground text-sm mb-4">
                Your consulting artifacts have been generated successfully.
              </p>
              {artifact ? (
                <Link href={`/projects/${projectId}/artifacts/${artifact.id}`}>
                  <Button data-testid="button-view-results">
                    <Eye className="h-4 w-4 mr-2" />
                    View Results
                  </Button>
                </Link>
              ) : (
                <div className="flex items-center justify-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading results...</span>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-full bg-primary/10 p-2">
                    <Loader2 className="h-5 w-5 text-primary animate-spin" />
                  </div>
                  <div>
                    <h3 className="font-medium">Processing Documents</h3>
                    <p className="text-sm text-muted-foreground">
                      {run.progressMessage || "Analyzing your data..."}
                    </p>
                  </div>
                </div>
                <Badge variant="default">{progress}%</Badge>
              </div>

              <Progress value={progress} className="h-2 mb-6" />

              <div className="space-y-3">
                {PROCESSING_STEPS.map((step, index) => {
                  const StepIcon = step.icon;
                  const isActive = index === activeStepIndex;
                  const isCompleted = progress >= step.threshold;
                  const isPending = index > activeStepIndex;

                  return (
                    <div 
                      key={step.id}
                      className={`flex items-center gap-3 p-3 rounded-md transition-colors ${
                        isActive ? "bg-primary/5 border border-primary/20" : 
                        isCompleted ? "bg-chart-3/5" : 
                        "opacity-50"
                      }`}
                    >
                      <div className={`rounded-full p-1.5 ${
                        isCompleted ? "bg-chart-3/10" : 
                        isActive ? "bg-primary/10" : 
                        "bg-muted"
                      }`}>
                        {isActive ? (
                          <Loader2 className="h-4 w-4 text-primary animate-spin" />
                        ) : isCompleted ? (
                          <CheckCircle2 className="h-4 w-4 text-chart-3" />
                        ) : (
                          <StepIcon className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                      <span className={`text-sm ${
                        isActive ? "font-medium text-foreground" : 
                        isCompleted ? "text-muted-foreground" : 
                        "text-muted-foreground"
                      }`}>
                        {step.label}
                      </span>
                      {isCompleted && !isActive && (
                        <CheckCircle2 className="h-3 w-3 text-chart-3 ml-auto" />
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Info Card */}
      {!isComplete && !isFailed && (
        <Card className="bg-muted/50 border-dashed">
          <CardContent className="p-4 flex items-start gap-3">
            <Clock className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium">Estimated Time</p>
              <p className="text-xs text-muted-foreground mt-1">
                Analysis typically takes 2-5 minutes depending on document size and complexity. 
                You can safely navigate away - results will be saved automatically.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
