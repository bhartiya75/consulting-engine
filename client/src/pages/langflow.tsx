import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  Activity, 
  Play, 
  RefreshCw, 
  Workflow, 
  Bot, 
  Zap,
  CheckCircle2,
  XCircle,
  Loader2,
  Send,
  Code,
  Settings2,
  Brain,
  Power,
  Square
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface LangflowHealth {
  status: "connected" | "disconnected";
  url: string;
  error?: string;
  processRunning?: boolean;
  starting?: boolean;
}

interface FlowInfo {
  id: string;
  name: string;
  description?: string;
  is_component: boolean;
  updated_at: string;
}

const CONSULTING_AGENTS = [
  {
    name: "Hypothesis Generator",
    role: "hypothesis",
    description: "Analyzes documents and generates testable business hypotheses with confidence scores",
    icon: Brain,
  },
  {
    name: "Value Lever Identifier",
    role: "value-levers",
    description: "Identifies value creation opportunities with impact ranges and implementation complexity",
    icon: Zap,
  },
  {
    name: "Evidence Mapper",
    role: "evidence",
    description: "Links insights to source documents with specific excerpts and relevance mapping",
    icon: Code,
  },
  {
    name: "Executive Synthesizer",
    role: "synthesizer",
    description: "Creates executive summaries and presentation outlines for C-level audiences",
    icon: Settings2,
  },
];

export default function LangflowPage() {
  const { toast } = useToast();
  const [testInput, setTestInput] = useState("");
  const [testResult, setTestResult] = useState<string | null>(null);
  const [selectedFlowId, setSelectedFlowId] = useState<string | null>(null);

  const { data: health, isLoading: healthLoading, refetch: refetchHealth } = useQuery<LangflowHealth>({
    queryKey: ["/api/langflow/health"],
    refetchInterval: 10000,
  });

  const { data: flows, isLoading: flowsLoading, refetch: refetchFlows } = useQuery<FlowInfo[]>({
    queryKey: ["/api/langflow/flows"],
    enabled: health?.status === "connected",
  });

  const runFlowMutation = useMutation({
    mutationFn: async ({ flowId, input }: { flowId: string; input: string }) => {
      const response = await apiRequest("POST", `/api/langflow/flows/${flowId}/run`, {
        input_value: input,
        output_type: "chat",
        input_type: "chat",
      });
      return response.json();
    },
    onSuccess: (data) => {
      const text = data?.outputs?.[0]?.outputs?.[0]?.results?.message?.text || JSON.stringify(data, null, 2);
      setTestResult(text);
      toast({
        title: "Flow executed successfully",
        description: "Check the results below",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Flow execution failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const startServerMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/langflow/start", {});
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Starting Langflow Server",
        description: data.message || "Server is starting up. This may take 30-60 seconds.",
      });
      setTimeout(() => {
        refetchHealth();
      }, 5000);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to start server",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const stopServerMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/langflow/stop", {});
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Server Stopped",
        description: data.message || "Langflow server has been stopped.",
      });
      refetchHealth();
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to stop server",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleRunFlow = () => {
    if (!selectedFlowId || !testInput.trim()) {
      toast({
        title: "Missing input",
        description: "Please select a flow and enter test input",
        variant: "destructive",
      });
      return;
    }
    runFlowMutation.mutate({ flowId: selectedFlowId, input: testInput });
  };

  const isConnected = health?.status === "connected";
  const isStarting = health?.starting || startServerMutation.isPending;
  const isStopping = stopServerMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold" data-testid="text-page-title">Langflow Agent Manager</h1>
          <p className="text-muted-foreground mt-1">
            Configure and test AI agent workflows for consulting analysis
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            refetchHealth();
            if (isConnected) refetchFlows();
          }}
          data-testid="button-refresh-status"
        >
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh Status
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            Server Status
          </CardTitle>
          <CardDescription>
            Langflow server connection and health status
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            {healthLoading ? (
              <Badge variant="secondary">
                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                Checking...
              </Badge>
            ) : isConnected ? (
              <Badge variant="default" className="bg-green-600" data-testid="badge-status-connected">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Connected
              </Badge>
            ) : (
              <Badge variant="destructive" data-testid="badge-status-disconnected">
                <XCircle className="h-3 w-3 mr-1" />
                Disconnected
              </Badge>
            )}
            <span className="text-sm text-muted-foreground" data-testid="text-server-url">
              {health?.url || "http://127.0.0.1:7860"}
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {!isConnected ? (
              <Button
                onClick={() => startServerMutation.mutate()}
                disabled={isStarting}
                data-testid="button-start-server"
              >
                {isStarting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Starting...
                  </>
                ) : (
                  <>
                    <Power className="h-4 w-4 mr-2" />
                    Start Server
                  </>
                )}
              </Button>
            ) : (
              <Button
                variant="destructive"
                onClick={() => stopServerMutation.mutate()}
                disabled={isStopping}
                data-testid="button-stop-server"
              >
                {isStopping ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Stopping...
                  </>
                ) : (
                  <>
                    <Square className="h-4 w-4 mr-2" />
                    Stop Server
                  </>
                )}
              </Button>
            )}
            {isStarting && (
              <span className="text-sm text-muted-foreground">
                Server is starting. This may take 30-60 seconds...
              </span>
            )}
          </div>
          {!isConnected && !isStarting && (
            <div className="mt-4 p-4 bg-muted rounded-md">
              <p className="text-sm text-muted-foreground">
                The platform will automatically use direct OpenAI API calls as fallback when Langflow is unavailable.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="agents" className="space-y-4">
        <TabsList data-testid="tabs-langflow">
          <TabsTrigger value="agents" data-testid="tab-agents">
            <Bot className="h-4 w-4 mr-2" />
            Consulting Agents
          </TabsTrigger>
          <TabsTrigger value="flows" data-testid="tab-flows">
            <Workflow className="h-4 w-4 mr-2" />
            Active Flows
          </TabsTrigger>
          <TabsTrigger value="test" data-testid="tab-test">
            <Play className="h-4 w-4 mr-2" />
            Test Flow
          </TabsTrigger>
        </TabsList>

        <TabsContent value="agents" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {CONSULTING_AGENTS.map((agent) => (
              <Card key={agent.role} data-testid={`card-agent-${agent.role}`}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <agent.icon className="h-5 w-5 text-primary" />
                    {agent.name}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{agent.description}</p>
                  <div className="mt-3 flex items-center gap-2">
                    <Badge variant="outline">{agent.role}</Badge>
                    {isConnected && flows?.some(f => 
                      f.name.toLowerCase().includes(agent.role) ||
                      f.name.toLowerCase().includes(agent.name.toLowerCase())
                    ) ? (
                      <Badge variant="default" className="bg-green-600">Flow Active</Badge>
                    ) : (
                      <Badge variant="secondary">Fallback Mode</Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Workflow className="h-5 w-5" />
                Orchestrator Agent
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Coordinates all specialist agents, manages inter-agent communication, and compiles final consulting artifacts.
                Agents pass their outputs to subsequent agents in the chain, enabling collaborative analysis.
              </p>
              <div className="mt-4 p-4 bg-muted rounded-md">
                <p className="text-sm font-medium">Agent Communication Flow:</p>
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  <Badge variant="outline">Document Input</Badge>
                  <span className="text-muted-foreground">→</span>
                  <Badge variant="outline">Hypothesis Generator</Badge>
                  <span className="text-muted-foreground">→</span>
                  <Badge variant="outline">Value Lever Identifier</Badge>
                  <span className="text-muted-foreground">→</span>
                  <Badge variant="outline">Evidence Mapper</Badge>
                  <span className="text-muted-foreground">→</span>
                  <Badge variant="outline">Executive Synthesizer</Badge>
                  <span className="text-muted-foreground">→</span>
                  <Badge variant="default">Final Artifact</Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="flows" className="space-y-4">
          {!isConnected ? (
            <Card>
              <CardContent className="py-8 text-center">
                <XCircle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-muted-foreground">
                  Connect to Langflow server to view active flows
                </p>
              </CardContent>
            </Card>
          ) : flowsLoading ? (
            <Card>
              <CardContent className="py-8 text-center">
                <Loader2 className="h-12 w-12 mx-auto text-muted-foreground mb-4 animate-spin" />
                <p className="text-muted-foreground">Loading flows...</p>
              </CardContent>
            </Card>
          ) : flows && flows.length > 0 ? (
            <div className="grid gap-4">
              {flows.map((flow) => (
                <Card key={flow.id} data-testid={`card-flow-${flow.id}`}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg" data-testid={`text-flow-name-${flow.id}`}>{flow.name}</CardTitle>
                      <Badge variant={flow.is_component ? "secondary" : "default"} data-testid={`badge-flow-type-${flow.id}`}>
                        {flow.is_component ? "Component" : "Flow"}
                      </Badge>
                    </div>
                    {flow.description && (
                      <CardDescription data-testid={`text-flow-description-${flow.id}`}>{flow.description}</CardDescription>
                    )}
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground" data-testid={`text-flow-id-${flow.id}`}>
                        ID: {flow.id}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedFlowId(flow.id);
                          const tabTrigger = document.querySelector('[data-testid="tab-test"]') as HTMLButtonElement;
                          tabTrigger?.click();
                        }}
                        data-testid={`button-test-flow-${flow.id}`}
                      >
                        <Play className="h-4 w-4 mr-2" />
                        Test
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="py-8 text-center">
                <Workflow className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-muted-foreground">No flows found in Langflow</p>
                <p className="text-sm text-muted-foreground mt-2">
                  Import a flow from the <code>flows/</code> directory or create one in the Langflow UI
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="test" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Test Flow Execution</CardTitle>
              <CardDescription>
                Test a Langflow agent with sample input to verify it's working correctly
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!isConnected ? (
                <div className="p-4 bg-muted rounded-md text-center">
                  <p className="text-muted-foreground">
                    Connect to Langflow server to test flows
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="flow-select">Select Flow</Label>
                    <Select
                      value={selectedFlowId || ""}
                      onValueChange={(value) => {
                        setSelectedFlowId(value || null);
                        setTestResult(null);
                      }}
                    >
                      <SelectTrigger id="flow-select" data-testid="select-flow">
                        <SelectValue placeholder="Select a flow..." />
                      </SelectTrigger>
                      <SelectContent>
                        {flows?.map((flow) => (
                          <SelectItem key={flow.id} value={flow.id} data-testid={`select-flow-item-${flow.id}`}>
                            {flow.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="test-input">Test Input</Label>
                    <Textarea
                      id="test-input"
                      placeholder="Enter sample document content or analysis prompt..."
                      value={testInput}
                      onChange={(e) => setTestInput(e.target.value)}
                      className="min-h-32"
                      data-testid="textarea-test-input"
                    />
                  </div>

                  <Button
                    onClick={handleRunFlow}
                    disabled={!selectedFlowId || !testInput.trim() || runFlowMutation.isPending}
                    data-testid="button-run-test"
                  >
                    {runFlowMutation.isPending ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4 mr-2" />
                    )}
                    Run Flow
                  </Button>

                  {testResult && (
                    <div className="space-y-2">
                      <Label>Result</Label>
                      <div className="p-4 bg-muted rounded-md overflow-auto max-h-96">
                        <pre className="text-sm whitespace-pre-wrap" data-testid="text-test-result">
                          {testResult}
                        </pre>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
