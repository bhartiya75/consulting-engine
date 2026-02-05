import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { 
  Plus, 
  Search, 
  Filter,
  FolderKanban,
  Clock,
  MoreHorizontal,
  Trash2,
  Eye,
  Zap
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useState } from "react";
import type { Project } from "@shared/schema";

function ProjectStatusBadge({ status }: { status: string }) {
  const variants: Record<string, { variant: "default" | "secondary" | "outline" | "destructive"; label: string; className?: string }> = {
    draft: { variant: "secondary", label: "Draft" },
    intake: { variant: "outline", label: "Intake" },
    analyzing: { variant: "default", label: "Analyzing" },
    review: { variant: "outline", label: "Review", className: "border-chart-4 text-chart-4" },
    complete: { variant: "secondary", label: "Complete", className: "bg-chart-3/10 text-chart-3 border-chart-3" },
  };
  const config = variants[status] || variants.draft;
  return <Badge variant={config.variant} className={config.className}>{config.label}</Badge>;
}

function ModeBadge({ mode }: { mode: string }) {
  return (
    <Badge variant="outline" className="text-xs">
      {mode === "pre" ? "Pre-Diagnostic" : "Deep Diagnostic"}
    </Badge>
  );
}

function EmptyState() {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4 mb-4">
          <FolderKanban className="h-10 w-10 text-muted-foreground" />
        </div>
        <h3 className="text-xl font-medium mb-2">No projects yet</h3>
        <p className="text-sm text-muted-foreground mb-6 max-w-md">
          Create your first AI-powered consulting diagnostic. Upload public documents 
          like annual reports and investor decks to generate actionable hypotheses.
        </p>
        <Link href="/projects/new">
          <Button size="lg" data-testid="button-create-first-project">
            <Zap className="h-4 w-4 mr-2" />
            Start New Analysis
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}

function ProjectsTable({ projects }: { projects: Project[] }) {
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Project Name</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>Mode</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Created</TableHead>
            <TableHead className="w-[50px]"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((project) => (
            <TableRow key={project.id} className="hover-elevate">
              <TableCell>
                <Link href={`/projects/${project.id}`}>
                  <span 
                    className="font-medium hover:underline cursor-pointer"
                    data-testid={`link-project-${project.id}`}
                  >
                    {project.name}
                  </span>
                </Link>
                {project.industry && (
                  <p className="text-xs text-muted-foreground mt-0.5">{project.industry}</p>
                )}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {project.clientName}
              </TableCell>
              <TableCell>
                <ModeBadge mode={project.mode} />
              </TableCell>
              <TableCell>
                <ProjectStatusBadge status={project.status} />
              </TableCell>
              <TableCell className="text-muted-foreground text-sm">
                <div className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {new Date(project.createdAt).toLocaleDateString()}
                </div>
              </TableCell>
              <TableCell>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" data-testid={`button-project-menu-${project.id}`}>
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <Link href={`/projects/${project.id}`}>
                      <DropdownMenuItem data-testid={`menu-view-project-${project.id}`}>
                        <Eye className="h-4 w-4 mr-2" />
                        View Details
                      </DropdownMenuItem>
                    </Link>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem 
                      className="text-destructive focus:text-destructive"
                      data-testid={`menu-delete-project-${project.id}`}
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function ProjectsList() {
  const [searchQuery, setSearchQuery] = useState("");
  
  const { data: projects, isLoading, error } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  const filteredProjects = projects?.filter(p => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.clientName.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects</h1>
          <p className="text-muted-foreground mt-1">
            Manage your consulting diagnostics and analysis runs
          </p>
        </div>
        <Link href="/projects/new">
          <Button data-testid="button-new-project">
            <Plus className="h-4 w-4 mr-2" />
            New Project
          </Button>
        </Link>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search projects..."
            className="pl-9"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            data-testid="input-search-projects"
          />
        </div>
        <Button variant="outline" data-testid="button-filter-projects">
          <Filter className="h-4 w-4 mr-2" />
          Filters
        </Button>
      </div>

      {/* Projects List */}
      {isLoading ? (
        <Card>
          <CardContent className="p-6">
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex items-center gap-4">
                  <Skeleton className="h-10 w-10 rounded" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                  <Skeleton className="h-6 w-20" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : error ? (
        <Card className="border-destructive">
          <CardContent className="p-6 text-center text-destructive">
            Failed to load projects. Please try again.
          </CardContent>
        </Card>
      ) : filteredProjects.length === 0 && !searchQuery ? (
        <EmptyState />
      ) : filteredProjects.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <p className="text-muted-foreground">
              No projects match your search for "{searchQuery}"
            </p>
          </CardContent>
        </Card>
      ) : (
        <ProjectsTable projects={filteredProjects} />
      )}
    </div>
  );
}
