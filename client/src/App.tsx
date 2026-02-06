import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/lib/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarProvider, SidebarTrigger, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";

import Dashboard from "@/pages/dashboard";
import ProjectsList from "@/pages/projects-list";
import ProjectNew from "@/pages/project-new";
import ProjectDetail from "@/pages/project-detail";
import ArtifactViewer from "@/pages/artifact-viewer";
import RunProgress from "@/pages/run-progress";
import LangflowPage from "@/pages/langflow";
import OpenClawPage from "@/pages/openclaw";
import TradingDashboard from "@/pages/trading-dashboard";
import TickersPage from "@/pages/tickers";
import TradingOrdersPage from "@/pages/trading-orders";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/projects" component={ProjectsList} />
      <Route path="/projects/new" component={ProjectNew} />
      <Route path="/projects/:id" component={ProjectDetail} />
      <Route path="/projects/:id/runs/:runId" component={RunProgress} />
      <Route path="/projects/:id/artifacts/:artifactId" component={ArtifactViewer} />
      <Route path="/langflow" component={LangflowPage} />
      <Route path="/openclaw" component={OpenClawPage} />
      <Route path="/trading" component={TradingDashboard} />
      <Route path="/trading/tickers" component={TickersPage} />
      <Route path="/trading/orders" component={TradingOrdersPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const sidebarStyle = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light" storageKey="consulting-engine-theme">
        <TooltipProvider>
          <SidebarProvider style={sidebarStyle as React.CSSProperties}>
            <div className="flex h-screen w-full">
              <AppSidebar />
              <SidebarInset className="flex flex-col flex-1 overflow-hidden">
                <header className="flex h-14 items-center justify-between gap-4 border-b px-4 shrink-0">
                  <SidebarTrigger data-testid="button-sidebar-toggle" />
                  <ThemeToggle />
                </header>
                <main className="flex-1 overflow-auto p-6">
                  <Router />
                </main>
              </SidebarInset>
            </div>
          </SidebarProvider>
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
