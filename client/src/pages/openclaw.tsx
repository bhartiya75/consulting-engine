import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Power, 
  Square,
  CheckCircle2,
  XCircle,
  Loader2,
  MessageSquare,
  Bot,
  Webhook,
  Copy,
  ExternalLink,
  Terminal,
  Zap,
  Shield,
  Globe,
  Gamepad2,
  Send,
  Smartphone,
  Briefcase
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface OpenClawHealth {
  status: "running" | "stopped";
  port?: number;
  error?: string;
  processRunning?: boolean;
  starting?: boolean;
}

const MESSAGING_PLATFORMS = [
  {
    name: "Discord",
    icon: Gamepad2,
    description: "Connect to Discord servers and DMs",
    setupCommand: "openclaw pairing discord",
  },
  {
    name: "Telegram",
    icon: Send,
    description: "Connect to Telegram chats and groups",
    setupCommand: "openclaw pairing telegram",
  },
  {
    name: "WhatsApp",
    icon: Smartphone,
    description: "Connect to WhatsApp conversations",
    setupCommand: "openclaw pairing whatsapp",
  },
  {
    name: "Slack",
    icon: Briefcase,
    description: "Connect to Slack workspaces",
    setupCommand: "openclaw pairing slack",
  },
];

const FEATURES = [
  {
    title: "Multi-Platform Messaging",
    description: "Connect to Discord, Telegram, WhatsApp, Slack, and 50+ platforms",
    icon: MessageSquare,
  },
  {
    title: "AI-Powered Assistant",
    description: "Uses Claude, GPT, or local LLMs for intelligent responses",
    icon: Bot,
  },
  {
    title: "Extensible Skills",
    description: "3,000+ community skills available, or build your own",
    icon: Zap,
  },
  {
    title: "Webhook Integration",
    description: "Trigger Langflow analysis from any messaging platform",
    icon: Webhook,
  },
];

export default function OpenClawPage() {
  const { toast } = useToast();
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const { data: health, isLoading: healthLoading, refetch: refetchHealth } = useQuery<OpenClawHealth>({
    queryKey: ["/api/openclaw/health"],
    refetchInterval: 10000,
  });

  const startMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/openclaw/start", {});
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Starting OpenClaw",
        description: data.message || "OpenClaw gateway is starting...",
      });
      setTimeout(() => refetchHealth(), 3000);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to start OpenClaw",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const stopMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/openclaw/stop", {});
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "OpenClaw Stopped",
        description: data.message || "OpenClaw gateway has been stopped.",
      });
      refetchHealth();
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to stop OpenClaw",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    toast({ title: "Copied!", description: `${label} copied to clipboard` });
    setTimeout(() => setCopiedText(null), 2000);
  };

  const isRunning = health?.status === "running";
  const isStarting = health?.starting || startMutation.isPending;
  const isStopping = stopMutation.isPending;

  const webhookUrl = typeof window !== 'undefined' 
    ? `${window.location.origin}/api/openclaw/webhook`
    : '/api/openclaw/webhook';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold" data-testid="text-page-title">OpenClaw Assistant</h1>
          <p className="text-muted-foreground mt-1">
            Personal AI assistant with messaging platform integration
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => refetchHealth()}
          data-testid="button-refresh-status"
        >
          <Loader2 className={`h-4 w-4 mr-2 ${healthLoading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5" />
            OpenClaw Gateway
          </CardTitle>
          <CardDescription>
            Control the OpenClaw gateway to connect AI assistants with messaging platforms
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            {healthLoading ? (
              <Badge variant="secondary" data-testid="badge-status-loading">
                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                Checking...
              </Badge>
            ) : isRunning ? (
              <Badge variant="default" data-testid="badge-status-running">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Running
              </Badge>
            ) : (
              <Badge variant="destructive" data-testid="badge-status-stopped">
                <XCircle className="h-3 w-3 mr-1" />
                Stopped
              </Badge>
            )}
            {health?.port && (
              <span className="text-sm text-muted-foreground" data-testid="text-port">
                Port: {health.port}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!isRunning ? (
              <Button
                onClick={() => startMutation.mutate()}
                disabled={isStarting}
                data-testid="button-start-openclaw"
              >
                {isStarting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Starting...
                  </>
                ) : (
                  <>
                    <Power className="h-4 w-4 mr-2" />
                    Start OpenClaw
                  </>
                )}
              </Button>
            ) : (
              <Button
                variant="destructive"
                onClick={() => stopMutation.mutate()}
                disabled={isStopping}
                data-testid="button-stop-openclaw"
              >
                {isStopping ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Stopping...
                  </>
                ) : (
                  <>
                    <Square className="h-4 w-4 mr-2" />
                    Stop OpenClaw
                  </>
                )}
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => window.open('https://docs.openclaw.ai/', '_blank')}
              data-testid="button-docs"
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Documentation
            </Button>
          </div>

          {!isRunning && !isStarting && (
            <div className="mt-4 p-4 bg-muted rounded-md">
              <p className="text-sm text-muted-foreground">
                Start the OpenClaw gateway to enable messaging platform integrations with your AI agents.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="features" className="space-y-4">
        <TabsList data-testid="tabs-openclaw">
          <TabsTrigger value="features" data-testid="tab-features">
            <Zap className="h-4 w-4 mr-2" />
            Features
          </TabsTrigger>
          <TabsTrigger value="platforms" data-testid="tab-platforms">
            <MessageSquare className="h-4 w-4 mr-2" />
            Platforms
          </TabsTrigger>
          <TabsTrigger value="integration" data-testid="tab-integration">
            <Webhook className="h-4 w-4 mr-2" />
            Langflow Integration
          </TabsTrigger>
          <TabsTrigger value="setup" data-testid="tab-setup">
            <Terminal className="h-4 w-4 mr-2" />
            Setup Guide
          </TabsTrigger>
        </TabsList>

        <TabsContent value="features" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {FEATURES.map((feature) => (
              <Card key={feature.title} data-testid={`card-feature-${feature.title.toLowerCase().replace(/\s+/g, '-')}`}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <feature.icon className="h-5 w-5" />
                    {feature.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="platforms" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {MESSAGING_PLATFORMS.map((platform) => (
              <Card key={platform.name} data-testid={`card-platform-${platform.name.toLowerCase()}`}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <platform.icon className="h-5 w-5" />
                    {platform.name}
                  </CardTitle>
                  <CardDescription>{platform.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 bg-muted px-3 py-2 rounded text-xs font-mono">
                      {platform.setupCommand}
                    </code>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => copyToClipboard(platform.setupCommand, platform.name)}
                      data-testid={`button-copy-${platform.name.toLowerCase()}`}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="integration" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Webhook className="h-5 w-5" />
                Connect OpenClaw to Langflow Agents
              </CardTitle>
              <CardDescription>
                Use this webhook to trigger consulting analysis from any messaging platform
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium">Webhook URL</label>
                <div className="flex items-center gap-2 mt-1">
                  <code className="flex-1 bg-muted px-3 py-2 rounded text-sm font-mono break-all">
                    {webhookUrl}
                  </code>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => copyToClipboard(webhookUrl, 'Webhook URL')}
                    data-testid="button-copy-webhook"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="p-4 bg-muted rounded-md space-y-3">
                <p className="text-sm font-medium">OpenClaw Skill Configuration</p>
                <p className="text-sm text-muted-foreground">
                  Create an OpenClaw skill to trigger Langflow analysis:
                </p>
                <pre className="bg-background p-3 rounded text-xs overflow-x-auto">
{`// OpenClaw skill to trigger consulting analysis
export async function analyzeDocument(input: string) {
  const response = await fetch('${webhookUrl}', {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'X-Webhook-Secret': process.env.OPENCLAW_WEBHOOK_SECRET 
    },
    body: JSON.stringify({
      action: 'analyze',
      input: input,
      flow: 'consulting-analysis'
    })
  });
  return response.json();
}`}
                </pre>
                <p className="text-xs text-muted-foreground mt-2">
                  Set <code className="bg-muted px-1 rounded">OPENCLAW_WEBHOOK_SECRET</code> environment variable for secure webhook authentication.
                </p>
              </div>

              <div className="flex items-start gap-3 p-4 border rounded-md">
                <Globe className="h-5 w-5 mt-0.5" />
                <div>
                  <p className="text-sm font-medium">How it works</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    When you message OpenClaw via Discord/Telegram/WhatsApp asking for analysis,
                    it calls this webhook which triggers your Langflow consulting agents.
                    Results are sent back through the messaging platform.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="setup" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Terminal className="h-5 w-5" />
                Quick Start Guide
              </CardTitle>
              <CardDescription>
                Get OpenClaw running and connected to your consulting platform
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <div className="flex gap-4">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                    1
                  </div>
                  <div className="flex-1">
                    <p className="font-medium">Start the Gateway</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Click the "Start OpenClaw" button above, or run manually:
                    </p>
                    <code className="block bg-muted px-3 py-2 rounded text-xs font-mono mt-2">
                      openclaw gateway --port 18789 --verbose
                    </code>
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                    2
                  </div>
                  <div className="flex-1">
                    <p className="font-medium">Run Onboarding</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Configure your AI provider and preferences:
                    </p>
                    <code className="block bg-muted px-3 py-2 rounded text-xs font-mono mt-2">
                      openclaw onboard
                    </code>
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                    3
                  </div>
                  <div className="flex-1">
                    <p className="font-medium">Connect a Messaging Platform</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Pair with Discord, Telegram, WhatsApp, or other platforms:
                    </p>
                    <code className="block bg-muted px-3 py-2 rounded text-xs font-mono mt-2">
                      openclaw pairing discord
                    </code>
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                    4
                  </div>
                  <div className="flex-1">
                    <p className="font-medium">Add Langflow Integration Skill</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Tell OpenClaw to use your consulting agents by messaging it:
                    </p>
                    <code className="block bg-muted px-3 py-2 rounded text-xs font-mono mt-2">
                      "Create a skill that calls {webhookUrl} to run consulting analysis"
                    </code>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 border rounded-md border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800">
                <Shield className="h-5 w-5 text-amber-600 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-amber-800 dark:text-amber-200">Security Note</p>
                  <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                    OpenClaw has broad permissions. Use DM pairing mode and review skills before installation.
                    See the <a href="https://docs.openclaw.ai/" target="_blank" rel="noopener noreferrer" className="underline">documentation</a> for security best practices.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
