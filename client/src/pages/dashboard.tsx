import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { 
  FolderKanban, 
  TrendingUp, 
  Clock, 
  CheckCircle2, 
  ArrowRight,
  Zap,
  FileText,
  AlertCircle,
  BarChart3,
  Search,
  Activity,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { Project, Ticker, TradingSignal } from "@shared/schema";

function StatCard({ 
  title, 
  value, 
  description, 
  icon: Icon,
  trend
}: { 
  title: string; 
  value: string | number; 
  description: string; 
  icon: React.ComponentType<{ className?: string }>;
  trend?: string;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        <p className="text-xs text-muted-foreground mt-1">
          {description}
          {trend && <span className="text-chart-3 ml-1">{trend}</span>}
        </p>
      </CardContent>
    </Card>
  );
}

function ProjectStatusBadge({ status }: { status: string }) {
  const variants: Record<string, { variant: "default" | "secondary" | "outline"; label: string }> = {
    draft: { variant: "secondary", label: "Draft" },
    intake: { variant: "outline", label: "Intake" },
    analyzing: { variant: "default", label: "Analyzing" },
    review: { variant: "outline", label: "Review" },
    complete: { variant: "secondary", label: "Complete" },
  };
  const config = variants[status] || variants.draft;
  return <Badge variant={config.variant}>{config.label}</Badge>;
}

function RecentProjectCard({ project }: { project: Project }) {
  return (
    <Link href={`/projects/${project.id}`}>
      <Card className="hover-elevate cursor-pointer transition-all">
        <CardContent className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <h3 className="font-medium truncate" data-testid={`text-project-name-${project.id}`}>
                {project.name}
              </h3>
              <p className="text-sm text-muted-foreground truncate">
                {project.clientName}
              </p>
            </div>
            <ProjectStatusBadge status={project.status} />
          </div>
          <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {new Date(project.createdAt).toLocaleDateString()}
            </div>
            <div className="flex items-center gap-1">
              <Badge variant="outline" className="text-xs">
                {project.mode === "pre" ? "Pre-Diagnostic" : "Deep Diagnostic"}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function EmptyState() {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center justify-center py-12 text-center">
        <div className="rounded-full bg-muted p-4 mb-4">
          <FolderKanban className="h-8 w-8 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-medium mb-2">No projects yet</h3>
        <p className="text-sm text-muted-foreground mb-6 max-w-sm">
          Start your first AI-powered consulting diagnostic to generate hypotheses, 
          value levers, and executive insights.
        </p>
        <Link href="/projects/new">
          <Button data-testid="button-create-first-project">
            <Zap className="h-4 w-4 mr-2" />
            Start New Analysis
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const { data: projects, isLoading, error } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  const { data: tickers } = useQuery<Ticker[]>({
    queryKey: ["/api/tickers"],
  });

  const { data: signals } = useQuery<TradingSignal[]>({
    queryKey: ["/api/trading/signals"],
  });

  const stats = {
    total: projects?.length || 0,
    analyzing: projects?.filter(p => p.status === "analyzing").length || 0,
    completed: projects?.filter(p => p.status === "complete").length || 0,
    inReview: projects?.filter(p => p.status === "review").length || 0,
  };

  const recentProjects = projects?.slice(0, 5) || [];
  const activeTickers = tickers?.filter(t => t.isActive) || [];
  const activeSignals = signals?.filter(s => s.status === "active") || [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-dashboard-title">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          AI-powered intelligence platform overview
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {isLoading ? (
          <>
            {[...Array(4)].map((_, i) => (
              <Card key={i}>
                <CardHeader className="pb-2">
                  <Skeleton className="h-4 w-24" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-8 w-12 mb-1" />
                  <Skeleton className="h-3 w-32" />
                </CardContent>
              </Card>
            ))}
          </>
        ) : (
          <>
            <StatCard
              title="Total Projects"
              value={stats.total}
              description="All consulting engagements"
              icon={FolderKanban}
            />
            <StatCard
              title="In Analysis"
              value={stats.analyzing}
              description="Currently processing"
              icon={TrendingUp}
            />
            <StatCard
              title="Awaiting Review"
              value={stats.inReview}
              description="Ready for human validation"
              icon={Clock}
            />
            <StatCard
              title="Completed"
              value={stats.completed}
              description="Client-ready diagnostics"
              icon={CheckCircle2}
            />
          </>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Consulting</CardTitle>
            <CardDescription>Start a new analysis or review pending work</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link href="/projects/new">
              <Button data-testid="button-new-analysis">
                <Zap className="h-4 w-4 mr-2" />
                New Pre-Diagnostic
              </Button>
            </Link>
            <Link href="/projects">
              <Button variant="outline" data-testid="button-view-all-projects">
                <FileText className="h-4 w-4 mr-2" />
                View All Projects
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Trading Intelligence</CardTitle>
            <CardDescription>Market analysis and AI-powered signals</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4 mb-3 text-sm flex-wrap">
              <div className="flex items-center gap-1">
                <Search className="h-4 w-4 text-muted-foreground" />
                <span>{activeTickers.length} tickers</span>
              </div>
              <div className="flex items-center gap-1">
                <Activity className="h-4 w-4 text-muted-foreground" />
                <span>{activeSignals.length} signals</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/trading">
                <Button data-testid="button-trading-dashboard">
                  <BarChart3 className="h-4 w-4 mr-2" />
                  Market Overview
                </Button>
              </Link>
              <Link href="/trading/tickers">
                <Button variant="outline" data-testid="button-manage-watchlist">
                  <Search className="h-4 w-4 mr-2" />
                  Watchlist
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Projects */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Recent Projects</h2>
          {recentProjects.length > 0 && (
            <Link href="/projects">
              <Button variant="ghost" size="sm" data-testid="button-see-all-projects">
                See all
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </Link>
          )}
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(3)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <Skeleton className="h-5 w-3/4 mb-2" />
                  <Skeleton className="h-4 w-1/2 mb-3" />
                  <Skeleton className="h-3 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : error ? (
          <Card className="border-destructive">
            <CardContent className="p-4 text-destructive">
              Failed to load projects. Please try again.
            </CardContent>
          </Card>
        ) : recentProjects.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {recentProjects.map((project) => (
              <RecentProjectCard key={project.id} project={project} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
