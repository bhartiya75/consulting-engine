import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, Link, useLocation } from "wouter";
import { 
  ArrowLeft, 
  FileText, 
  TrendingUp, 
  AlertTriangle,
  CheckCircle2,
  Target,
  Map,
  BookOpen,
  Lightbulb,
  BarChart3,
  Check,
  X,
  Loader2,
  Download,
  Presentation
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Artifact, Hypothesis, ValueLever, Evidence, RoadmapItem, Risk, Assumption, SlideOutline } from "@shared/schema";
import { useState } from "react";

function ConfidenceBadge({ confidence }: { confidence: number }) {
  const color = confidence >= 70 ? "text-chart-3" : confidence >= 40 ? "text-chart-4" : "text-destructive";
  return (
    <Badge variant="outline" className={`${color} border-current`}>
      {confidence}% confidence
    </Badge>
  );
}

function ComplexityBadge({ complexity }: { complexity: "low" | "medium" | "high" }) {
  const colors = {
    low: "bg-chart-3/10 text-chart-3",
    medium: "bg-chart-4/10 text-chart-4",
    high: "bg-destructive/10 text-destructive",
  };
  return (
    <Badge variant="outline" className={colors[complexity]}>
      {complexity} complexity
    </Badge>
  );
}

function ExecutiveSummaryTab({ summary }: { summary: string | null }) {
  if (!summary) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-muted-foreground">
          No executive summary available yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-primary" />
          <CardTitle>Executive Summary</CardTitle>
        </div>
        <CardDescription>AI-generated overview based on document analysis</CardDescription>
      </CardHeader>
      <CardContent className="prose prose-sm dark:prose-invert max-w-none">
        <p className="whitespace-pre-wrap">{summary}</p>
      </CardContent>
    </Card>
  );
}

function HypothesesTab({ hypotheses }: { hypotheses: Hypothesis[] }) {
  if (!hypotheses || hypotheses.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-muted-foreground">
          No hypotheses generated yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {hypotheses.map((hypothesis, index) => (
        <Card key={hypothesis.id || index}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <Lightbulb className="h-4 w-4 text-chart-4" />
                  <Badge variant="secondary">{hypothesis.category}</Badge>
                  <ConfidenceBadge confidence={hypothesis.confidence} />
                </div>
                <p className="font-medium" data-testid={`text-hypothesis-${index}`}>
                  {hypothesis.statement}
                </p>
                {hypothesis.evidence && hypothesis.evidence.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-muted-foreground mb-1">Supporting Evidence:</p>
                    <ul className="text-sm text-muted-foreground space-y-1">
                      {hypothesis.evidence.map((e, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="h-3 w-3 mt-1 text-chart-3 shrink-0" />
                          {e}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {hypothesis.assumptions && hypothesis.assumptions.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-muted-foreground mb-1">Key Assumptions:</p>
                    <ul className="text-sm text-muted-foreground space-y-1">
                      {hypothesis.assumptions.map((a, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <AlertTriangle className="h-3 w-3 mt-1 text-chart-4 shrink-0" />
                          {a}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function ValueLeversTab({ levers }: { levers: ValueLever[] }) {
  if (!levers || levers.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-muted-foreground">
          No value levers identified yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {levers.map((lever, index) => (
        <Card key={lever.id || index}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-chart-3" />
                <h3 className="font-medium" data-testid={`text-lever-${index}`}>{lever.name}</h3>
              </div>
              <div className="flex items-center gap-2">
                <ComplexityBadge complexity={lever.complexity} />
                <ConfidenceBadge confidence={lever.confidence} />
              </div>
            </div>
            
            <div className="grid gap-4 md:grid-cols-3 text-sm">
              <div>
                <p className="text-muted-foreground mb-1">Category</p>
                <Badge variant="outline">{lever.category}</Badge>
              </div>
              <div>
                <p className="text-muted-foreground mb-1">Potential Impact</p>
                <p className="font-medium">{lever.potentialImpact}</p>
                {lever.impactRange && (
                  <p className="text-xs text-muted-foreground">
                    Range: ${lever.impactRange.low.toLocaleString()} - ${lever.impactRange.high.toLocaleString()}
                  </p>
                )}
              </div>
              <div>
                <p className="text-muted-foreground mb-1">Time to Value</p>
                <p className="font-medium">{lever.timeToValue}</p>
              </div>
            </div>

            {lever.evidence && lever.evidence.length > 0 && (
              <div className="mt-3 pt-3 border-t">
                <p className="text-xs font-medium text-muted-foreground mb-1">Evidence:</p>
                <ul className="text-sm text-muted-foreground space-y-1">
                  {lever.evidence.map((e, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <FileText className="h-3 w-3 mt-1 shrink-0" />
                      {e}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function EvidenceMapTab({ evidence }: { evidence: Evidence[] }) {
  if (!evidence || evidence.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-muted-foreground">
          No evidence mapped yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {evidence.map((item, index) => (
        <Card key={item.id || index} className="hover-elevate">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-md bg-muted shrink-0">
                <FileText className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <p className="font-medium text-sm">{item.source}</p>
                  {item.page && (
                    <Badge variant="outline" className="text-xs">Page {item.page}</Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground italic">"{item.excerpt}"</p>
                <p className="text-xs text-muted-foreground mt-2">
                  <span className="font-medium">Relevance:</span> {item.relevance}
                </p>
                {(item.linkedHypotheses?.length > 0 || item.linkedLevers?.length > 0) && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {item.linkedHypotheses?.map((h, i) => (
                      <Badge key={i} variant="secondary" className="text-xs">H: {h}</Badge>
                    ))}
                    {item.linkedLevers?.map((l, i) => (
                      <Badge key={i} variant="outline" className="text-xs">L: {l}</Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function SlideOutlineTab({ slides }: { slides: SlideOutline[] }) {
  if (!slides || slides.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-muted-foreground">
          No slide outline generated yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {slides.map((slide, index) => (
        <Card key={index}>
          <CardContent className="p-4">
            <div className="flex items-start gap-4">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground font-medium text-sm shrink-0">
                {slide.slideNumber}
              </div>
              <div className="flex-1">
                <h3 className="font-medium mb-2" data-testid={`text-slide-${index}`}>{slide.title}</h3>
                <ul className="text-sm text-muted-foreground space-y-1 mb-3">
                  {slide.keyPoints.map((point, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-primary">•</span>
                      {point}
                    </li>
                  ))}
                </ul>
                {slide.visualSuggestion && (
                  <p className="text-xs text-muted-foreground italic">
                    <Presentation className="h-3 w-3 inline mr-1" />
                    Visual: {slide.visualSuggestion}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function HumanReviewSection({ 
  artifact, 
  onUpdate 
}: { 
  artifact: Artifact; 
  onUpdate: (updates: Partial<Artifact>) => void;
}) {
  const [notes, setNotes] = useState(artifact.reviewNotes || "");
  const { toast } = useToast();

  const updateArtifact = useMutation({
    mutationFn: async (updates: Partial<Artifact>) => {
      const response = await apiRequest("PATCH", `/api/artifacts/${artifact.id}`, updates);
      return response.json();
    },
    onSuccess: (data) => {
      onUpdate(data);
      toast({
        title: "Updated",
        description: "Review status saved successfully.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to save review status.",
        variant: "destructive",
      });
    },
  });

  const handleReviewToggle = (checked: boolean) => {
    updateArtifact.mutate({ humanReviewed: checked, reviewNotes: notes });
  };

  const handleClientReadyToggle = (checked: boolean) => {
    updateArtifact.mutate({ clientReady: checked });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-chart-3" />
          Human Review Checklist
        </CardTitle>
        <CardDescription>
          Validate AI-generated insights before marking as client-ready
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3">
          <div className="flex items-center space-x-3">
            <Checkbox 
              id="reviewed" 
              checked={artifact.humanReviewed || false}
              onCheckedChange={handleReviewToggle}
              data-testid="checkbox-human-reviewed"
            />
            <Label htmlFor="reviewed" className="text-sm font-medium cursor-pointer">
              I have reviewed all hypotheses and value levers
            </Label>
          </div>
          
          <div className="flex items-center space-x-3">
            <Checkbox 
              id="clientReady" 
              checked={artifact.clientReady || false}
              onCheckedChange={handleClientReadyToggle}
              disabled={!artifact.humanReviewed}
              data-testid="checkbox-client-ready"
            />
            <Label 
              htmlFor="clientReady" 
              className={`text-sm font-medium cursor-pointer ${!artifact.humanReviewed ? "text-muted-foreground" : ""}`}
            >
              Mark as Client-Ready
            </Label>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="notes">Review Notes</Label>
          <Textarea
            id="notes"
            placeholder="Add notes about adjustments, corrections, or additional context..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            data-testid="textarea-review-notes"
          />
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => updateArtifact.mutate({ reviewNotes: notes })}
            disabled={updateArtifact.isPending}
          >
            Save Notes
          </Button>
        </div>

        {artifact.clientReady && (
          <div className="flex items-center gap-2 p-3 rounded-md bg-chart-3/10 text-chart-3">
            <CheckCircle2 className="h-4 w-4" />
            <span className="text-sm font-medium">This artifact is marked as client-ready</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function ArtifactViewer() {
  const params = useParams<{ id: string; artifactId: string }>();
  const projectId = parseInt(params.id || "0");
  const artifactId = parseInt(params.artifactId || "0");
  const [, navigate] = useLocation();

  const { data: artifact, isLoading, refetch } = useQuery<Artifact>({
    queryKey: ["/api/artifacts", artifactId],
    enabled: artifactId > 0,
  });

  const handleArtifactUpdate = (updates: Partial<Artifact>) => {
    refetch();
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96" />
        <div className="grid gap-4">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </div>
    );
  }

  if (!artifact) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <AlertTriangle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-lg font-medium mb-2">Artifact not found</h2>
          <Link href={`/projects/${projectId}`}>
            <Button>Back to Project</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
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
        
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Analysis Results</h1>
            <div className="flex items-center gap-3 mt-2">
              <ConfidenceBadge confidence={artifact.overallConfidence || 0} />
              {artifact.humanReviewed && (
                <Badge variant="outline" className="text-chart-3 border-chart-3">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Reviewed
                </Badge>
              )}
              {artifact.clientReady && (
                <Badge className="bg-chart-3 text-white">
                  Client-Ready
                </Badge>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <Button variant="outline" data-testid="button-export-pdf">
              <Download className="h-4 w-4 mr-2" />
              Export PDF
            </Button>
            <Button variant="outline" data-testid="button-export-slides">
              <Presentation className="h-4 w-4 mr-2" />
              Export Slides
            </Button>
          </div>
        </div>
      </div>

      {/* Overall Confidence */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Overall Confidence Score</span>
            <span className="text-sm font-bold">{artifact.overallConfidence || 0}%</span>
          </div>
          <Progress value={artifact.overallConfidence || 0} className="h-2" />
          <p className="text-xs text-muted-foreground mt-2">
            Based on evidence quality, data completeness, and cross-reference validation
          </p>
        </CardContent>
      </Card>

      {/* Content Tabs */}
      <Tabs defaultValue="summary">
        <TabsList className="flex-wrap">
          <TabsTrigger value="summary" data-testid="tab-summary">
            <BookOpen className="h-4 w-4 mr-1" />
            Summary
          </TabsTrigger>
          <TabsTrigger value="hypotheses" data-testid="tab-hypotheses">
            <Lightbulb className="h-4 w-4 mr-1" />
            Hypotheses
          </TabsTrigger>
          <TabsTrigger value="levers" data-testid="tab-levers">
            <TrendingUp className="h-4 w-4 mr-1" />
            Value Levers
          </TabsTrigger>
          <TabsTrigger value="evidence" data-testid="tab-evidence">
            <FileText className="h-4 w-4 mr-1" />
            Evidence
          </TabsTrigger>
          <TabsTrigger value="slides" data-testid="tab-slides">
            <Presentation className="h-4 w-4 mr-1" />
            Slides
          </TabsTrigger>
        </TabsList>

        <TabsContent value="summary" className="mt-4">
          <ExecutiveSummaryTab summary={artifact.executiveSummary} />
        </TabsContent>

        <TabsContent value="hypotheses" className="mt-4">
          <HypothesesTab hypotheses={artifact.hypotheses as Hypothesis[] || []} />
        </TabsContent>

        <TabsContent value="levers" className="mt-4">
          <ValueLeversTab levers={artifact.valueLevers as ValueLever[] || []} />
        </TabsContent>

        <TabsContent value="evidence" className="mt-4">
          <EvidenceMapTab evidence={artifact.evidenceMap as Evidence[] || []} />
        </TabsContent>

        <TabsContent value="slides" className="mt-4">
          <SlideOutlineTab slides={artifact.slideOutline as SlideOutline[] || []} />
        </TabsContent>
      </Tabs>

      {/* Human Review Section */}
      <HumanReviewSection artifact={artifact} onUpdate={handleArtifactUpdate} />

      {/* Disclaimer */}
      <Card className="bg-chart-4/5 border-chart-4/20">
        <CardContent className="p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-chart-4 shrink-0" />
          <div>
            <p className="font-medium text-sm">Important Disclaimer</p>
            <p className="text-xs text-muted-foreground mt-1">
              These outputs are <strong>directional hypotheses and preliminary estimates</strong> based on public data analysis. 
              All findings require human consultant validation before client presentation. Confidence scores reflect data quality 
              and cross-reference validation, not guaranteed accuracy.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
