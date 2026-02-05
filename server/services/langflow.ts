// Langflow API client for executing flows and multi-agent orchestration
// Communicates with the Langflow server running on port 7860

const LANGFLOW_BASE_URL = process.env.LANGFLOW_URL || "http://127.0.0.1:7860";

export interface LangflowInput {
  input_value: string;
  output_type?: string;
  input_type?: string;
  tweaks?: Record<string, any>;
}

export interface LangflowResponse {
  outputs: Array<{
    outputs: Array<{
      results: {
        message?: {
          text: string;
        };
        data?: any;
      };
    }>;
  }>;
  session_id?: string;
}

export interface FlowInfo {
  id: string;
  name: string;
  description?: string;
  is_component: boolean;
  updated_at: string;
}

// Execute a flow by ID
export async function executeFlow(
  flowId: string, 
  input: LangflowInput,
  stream: boolean = false
): Promise<LangflowResponse> {
  const endpoint = `${LANGFLOW_BASE_URL}/api/v1/run/${flowId}`;
  
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...input,
      stream,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Langflow execution failed: ${error}`);
  }

  return response.json();
}

// Execute a flow by name (searches for the flow first)
export async function executeFlowByName(
  flowName: string,
  input: LangflowInput
): Promise<LangflowResponse> {
  const flows = await listFlows();
  const flow = flows.find(f => f.name.toLowerCase() === flowName.toLowerCase());
  
  if (!flow) {
    throw new Error(`Flow "${flowName}" not found. Available flows: ${flows.map(f => f.name).join(", ")}`);
  }

  return executeFlow(flow.id, input);
}

// List all available flows
export async function listFlows(): Promise<FlowInfo[]> {
  const endpoint = `${LANGFLOW_BASE_URL}/api/v1/flows/`;
  
  const response = await fetch(endpoint, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to list flows: ${error}`);
  }

  return response.json();
}

// Get flow details
export async function getFlow(flowId: string): Promise<any> {
  const endpoint = `${LANGFLOW_BASE_URL}/api/v1/flows/${flowId}`;
  
  const response = await fetch(endpoint, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to get flow: ${error}`);
  }

  return response.json();
}

// Create a new flow from JSON
export async function createFlow(flowData: any): Promise<FlowInfo> {
  const endpoint = `${LANGFLOW_BASE_URL}/api/v1/flows/`;
  
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(flowData),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to create flow: ${error}`);
  }

  return response.json();
}

// Check if Langflow server is healthy
export async function checkHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${LANGFLOW_BASE_URL}/health`, {
      method: "GET",
      signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

// Extract text result from Langflow response
export function extractTextResult(response: LangflowResponse): string {
  try {
    const output = response.outputs?.[0]?.outputs?.[0]?.results;
    if (output?.message?.text) {
      return output.message.text;
    }
    if (output?.data) {
      return typeof output.data === "string" ? output.data : JSON.stringify(output.data);
    }
    return JSON.stringify(response);
  } catch {
    return JSON.stringify(response);
  }
}

// Parse JSON from Langflow text response
export function parseJsonResult<T>(response: LangflowResponse): T | null {
  try {
    const text = extractTextResult(response);
    // Try to find JSON in the text
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Multi-agent orchestration: Chain multiple flows together
export async function chainFlows(
  flowSequence: Array<{ flowId: string; tweaks?: Record<string, any> }>,
  initialInput: string
): Promise<string[]> {
  const results: string[] = [];
  let currentInput = initialInput;

  for (const step of flowSequence) {
    const response = await executeFlow(step.flowId, {
      input_value: currentInput,
      tweaks: step.tweaks,
    });
    
    const result = extractTextResult(response);
    results.push(result);
    
    // Pass output to next flow as input
    currentInput = result;
  }

  return results;
}

// Run consulting analysis through Langflow agents
export async function runConsultingAnalysis(
  documentContent: string,
  projectContext: {
    clientName: string;
    industry: string;
    projectName: string;
  }
): Promise<{
  executiveSummary: string;
  hypotheses: any[];
  valueLevers: any[];
  evidenceMap: any[];
  slideOutline: any[];
  assumptions: any[];
  risks: any[];
  overallConfidence: number;
}> {
  // Check if Langflow is available
  const isHealthy = await checkHealth();
  
  if (!isHealthy) {
    throw new Error("Langflow server is not available. Please ensure it's running on port 7860.");
  }

  // Prepare the analysis prompt for the consulting agent
  const analysisInput = `
CONSULTING PRE-DIAGNOSTIC ANALYSIS REQUEST

CLIENT: ${projectContext.clientName}
INDUSTRY: ${projectContext.industry}
PROJECT: ${projectContext.projectName}

DOCUMENT CONTENT TO ANALYZE:
${documentContent}

Please analyze this document and generate:
1. An executive summary (2-3 paragraphs)
2. 4-6 business hypotheses with confidence scores
3. 4-6 value levers with impact ranges
4. Evidence mapping to source document
5. A 10-slide presentation outline
6. Key assumptions to validate
7. Risks and mitigation strategies

Respond in valid JSON format.
`;

  try {
    // Try to execute the "Consulting Analysis" flow if it exists
    const response = await executeFlowByName("Consulting Analysis", {
      input_value: analysisInput,
      output_type: "chat",
      input_type: "chat",
    });

    const result = parseJsonResult<any>(response);
    
    if (result) {
      return {
        executiveSummary: result.executiveSummary || "",
        hypotheses: result.hypotheses || [],
        valueLevers: result.valueLevers || [],
        evidenceMap: result.evidenceMap || [],
        slideOutline: result.slideOutline || [],
        assumptions: result.assumptions || [],
        risks: result.risks || [],
        overallConfidence: result.overallConfidence || 60,
      };
    }

    // If parsing failed, return the raw text as summary
    return {
      executiveSummary: extractTextResult(response),
      hypotheses: [],
      valueLevers: [],
      evidenceMap: [],
      slideOutline: [],
      assumptions: [],
      risks: [],
      overallConfidence: 50,
    };
  } catch (error) {
    // If flow doesn't exist or fails, throw error to fallback to direct OpenAI
    throw error;
  }
}
