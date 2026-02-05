import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, Link, useLocation } from "wouter";
import { 
  ArrowLeft, 
  FileText, 
  Upload, 
  Play,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  ExternalLink,
  Trash2,
  RefreshCw
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Project, Document as ProjectDocument, Run, Artifact } from "@shared/schema";

function StatusBadge({ status }: { status: string }) {
  const config: Record<string, { variant: "default" | "secondary" | "outline" | "destructive"; icon: React.ComponentType<{ className?: string }>; label: string }> = {
    draft: { variant: "secondary", icon: FileText, label: "Draft" },
    intake: { variant: "outline", icon: Upload, label: "Intake" },
    analyzing: { variant: "default", icon: Loader2, label: "Analyzing" },
    review: { variant: "outline", icon: Eye, label: "Review" },
    complete: { variant: "secondary", icon: CheckCircle2, label: "Complete" },
  };
  const { variant, icon: Icon, label } = config[status] || config.draft;
  return (
    <Badge variant={variant} className="gap-1">
      <Icon className={`h-3 w-3 ${status === "analyzing" ? "animate-spin" : ""}`} />
      {label}
    </Badge>
  );
}

function DocumentCard({ document }: { document: ProjectDocument }) {
  const statusIcon = {
    pending: Clock,
    processing: Loader2,
    ready: CheckCircle2,
    error: AlertCircle,
  }[document.status] || Clock;
  const StatusIcon = statusIcon;

  return (
    <Card className="hover-elevate">
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-md bg-muted">
            <FileText className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-medium text-sm truncate" data-testid={`text-document-${document.id}`}>
              {document.name}
            </p>
            <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
              <StatusIcon className={`h-3 w-3 ${document.status === "processing" ? "animate-spin" : ""}`} />
              <span className="capitalize">{document.status}</span>
              {document.size && (
                <span>{(document.size / 1024).toFixed(1)} KB</span>
              )}
            </div>
          </div>
          {document.driveWebViewLink && (
            <a 
              href={document.driveWebViewLink} 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-foreground"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function RunCard({ run, projectId }: { run: Run; projectId: number }) {
  const [, navigate] = useLocation();
  
  return (
    <Card 
      className="hover-elevate cursor-pointer" 
      onClick={() => navigate(`/projects/${projectId}/runs/${run.id}`)}
    >
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-md ${
              run.status === "completed" ? "bg-chart-3/10" : 
              run.status === "running" ? "bg-primary/10" : 
              run.status === "failed" ? "bg-destructive/10" : "bg-muted"
            }`}>
              {run.status === "running" ? (
                <Loader2 className="h-4 w-4 text-primary animate-spin" />
              ) : run.status === "completed" ? (
                <CheckCircle2 className="h-4 w-4 text-chart-3" />
              ) : run.status === "failed" ? (
                <AlertCircle className="h-4 w-4 text-destructive" />
              ) : (
                <Clock className="h-4 w-4 text-muted-foreground" />
              )}
            </div>
            <div>
              <p className="font-medium text-sm">
                {run.mode === "pre" ? "Pre-Diagnostic" : "Deep Diagnostic"} Run
              </p>
              <p className="text-xs text-muted-foreground">
                {run.createdAt ? new Date(run.createdAt).toLocaleString() : ""}
              </p>
            </div>
          </div>
          <Badge variant={run.status === "completed" ? "secondary" : run.status === "running" ? "default" : "outline"}>
            {run.status}
          </Badge>
        </div>
        {run.status === "running" && run.progress !== null && (
          <div className="mt-3 space-y-1">
            <Progress value={run.progress} className="h-2" />
            <p className="text-xs text-muted-foreground">{run.progressMessage || "Processing..."}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyDocuments({ onUpload }: { onUpload: () => void }) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center justify-center py-8 text-center">
        <div className="rounded-full bg-muted p-3 mb-3">
          <Upload className="h-6 w-6 text-muted-foreground" />
        </div>
        <h3 className="font-medium mb-1">No documents yet</h3>
        <p className="text-sm text-muted-foreground mb-4 max-w-sm">
          Upload annual reports, investor decks, and financial statements from Google Drive
        </p>
        <Button onClick={onUpload} data-testid="button-upload-documents">
          <Upload className="h-4 w-4 mr-2" />
          Connect Google Drive
        </Button>
      </CardContent>
    </Card>
  );
}

export default function ProjectDetail() {
  const params = useParams<{ id: string }>();
  const projectId = parseInt(params.id || "0");
  const [, navigate] = useLocation();
  const { toast } = useToast();

  const { data: project, isLoading: projectLoading } = useQuery<Project>({
    queryKey: ["/api/projects", projectId],
    enabled: projectId > 0,
  });

  const { data: documents, isLoading: docsLoading } = useQuery<ProjectDocument[]>({
    queryKey: ["/api/projects", projectId, "documents"],
    enabled: projectId > 0,
  });

  const { data: runs, isLoading: runsLoading } = useQuery<Run[]>({
    queryKey: ["/api/projects", projectId, "runs"],
    enabled: projectId > 0,
  });

  const { data: artifacts } = useQuery<Artifact[]>({
    queryKey: ["/api/projects", projectId, "artifacts"],
    enabled: projectId > 0,
  });

  const startRun = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", `/api/projects/${projectId}/runs`, {
        mode: project?.mode || "pre",
      });
      return response.json();
    },
    onSuccess: (run) => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects", projectId, "runs"] });
      toast({
        title: "Analysis started",
        description: "The AI is now processing your documents.",
      });
      navigate(`/projects/${projectId}/runs/${run.id}`);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to start analysis. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleUploadDocuments = () => {
    toast({
      title: "Google Drive",
      description: "Opening file picker...",
    });
    // This will be connected to Google Drive picker
  };

  if (projectLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-lg font-medium mb-2">Project not found</h2>
          <p className="text-muted-foreground mb-4">The project you're looking for doesn't exist.</p>
          <Link href="/projects">
            <Button>Back to Projects</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const readyDocuments = documents?.filter(d => d.status === "ready") || [];
  const canStartAnalysis = readyDocuments.length > 0;
  const latestArtifact = artifacts?.[0];
  const hasCompletedRun = runs?.some(r => r.status === "completed");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <Button 
          variant="ghost" 
          onClick={() => navigate("/projects")}
          className="mb-4"
          data-testid="button-back-to-projects"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Projects
        </Button>
        
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight" data-testid="text-project-name">
                {project.name}
              </h1>
              <StatusBadge status={project.status} />
            </div>
            <p className="text-muted-foreground mt-1">
              {project.clientName} {project.industry && `• ${project.industry}`}
            </p>
          </div>
          
          <div className="flex items-center gap-2">
            {hasCompletedRun && latestArtifact && (
              <Link href={`/projects/${projectId}/artifacts/${latestArtifact.id}`}>
                <Button variant="outline" data-testid="button-view-artifacts">
                  <Eye className="h-4 w-4 mr-2" />
                  View Results
                </Button>
              </Link>
            )}
            <Button 
              onClick={() => startRun.mutate()}
              disabled={!canStartAnalysis || startRun.isPending}
              data-testid="button-start-analysis"
            >
              {startRun.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Starting...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 mr-2" />
                  Start Analysis
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Project Info */}
      {project.description && (
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">{project.description}</p>
          </CardContent>
        </Card>
      )}

      {/* Tabs */}
      <Tabs defaultValue="documents">
        <TabsList>
          <TabsTrigger value="documents" data-testid="tab-documents">
            Documents ({documents?.length || 0})
          </TabsTrigger>
          <TabsTrigger value="runs" data-testid="tab-runs">
            Analysis Runs ({runs?.length || 0})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="documents" className="mt-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">Source Documents</h3>
            <Button variant="outline" size="sm" onClick={handleUploadDocuments} data-testid="button-add-documents">
              <Upload className="h-4 w-4 mr-2" />
              Add Documents
            </Button>
          </div>

          {docsLoading ? (
            <div className="grid gap-3 md:grid-cols-2">
              {[...Array(4)].map((_, i) => (
                <Card key={i}>
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                      <Skeleton className="h-8 w-8 rounded" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-3 w-1/2" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : !documents || documents.length === 0 ? (
            <EmptyDocuments onUpload={handleUploadDocuments} />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {documents.map((doc) => (
                <DocumentCard key={doc.id} document={doc} />
              ))}
            </div>
          )}

          {!canStartAnalysis && documents && documents.length > 0 && (
            <Card className="bg-chart-4/5 border-chart-4/20">
              <CardContent className="p-4 flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-chart-4 shrink-0" />
                <div>
                  <p className="font-medium text-sm">Documents processing</p>
                  <p className="text-xs text-muted-foreground">
                    Wait for all documents to finish processing before starting analysis.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="runs" className="mt-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">Analysis History</h3>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/projects", projectId, "runs"] })}
              data-testid="button-refresh-runs"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>

          {runsLoading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <Card key={i}>
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-8 w-8 rounded" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-1/3" />
                        <Skeleton className="h-3 w-1/4" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : !runs || runs.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-8 text-center">
                <div className="rounded-full bg-muted p-3 mb-3">
                  <Play className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="font-medium mb-1">No analysis runs yet</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Upload documents and start your first analysis
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {runs.map((run) => (
                <RunCard key={run.id} run={run} projectId={projectId} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
