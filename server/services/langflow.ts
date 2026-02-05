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

// Agent definitions for multi-agent orchestration
interface AgentDefinition {
  name: string;
  role: string;
  systemPrompt: string;
  outputKey: string;
}

const CONSULTING_AGENTS: AgentDefinition[] = [
  {
    name: "Hypothesis Generator",
    role: "hypothesis",
    systemPrompt: `You are a senior management consultant specializing in hypothesis generation.
Analyze the document content and generate 4-6 testable business hypotheses.
For each hypothesis, provide: statement, confidence (0-100), category, and supporting evidence excerpts.
Respond with a JSON object: { "hypotheses": [...] }`,
    outputKey: "hypotheses",
  },
  {
    name: "Value Lever Identifier",
    role: "value-levers",
    systemPrompt: `You are a senior management consultant specializing in value creation.
Based on the document analysis, identify 4-6 value levers.
For each lever, provide: name, description, impactLow, impactHigh, timeToValue, complexity (1-5).
Respond with a JSON object: { "valueLevers": [...] }`,
    outputKey: "valueLevers",
  },
  {
    name: "Evidence Mapper",
    role: "evidence",
    systemPrompt: `You are a research analyst specializing in evidence mapping.
Extract specific evidence points from the document and map them to insights.
For each evidence item: quote, source, relevance, linkedTo (hypothesis or lever name).
Respond with a JSON object: { "evidenceMap": [...] }`,
    outputKey: "evidenceMap",
  },
  {
    name: "Executive Synthesizer",
    role: "synthesizer",
    systemPrompt: `You are a senior partner at a consulting firm.
Synthesize the analysis into an executive summary and presentation outline.
Provide: executiveSummary (2-3 paragraphs), slideOutline (10 slides with title and bullets).
Respond with a JSON object: { "executiveSummary": "...", "slideOutline": [...] }`,
    outputKey: "synthesis",
  },
];

// Required output keys with validation rules
const OUTPUT_REQUIREMENTS = {
  hypotheses: { type: "array", minLength: 1 },
  valueLevers: { type: "array", minLength: 1 },
  evidenceMap: { type: "array", minLength: 0 }, // Can be empty if no direct quotes
  executiveSummary: { type: "string", minLength: 50 },
  slideOutline: { type: "array", minLength: 1 },
};

// Validate a single output field
function validateOutput(key: string, value: any): string | null {
  const req = OUTPUT_REQUIREMENTS[key as keyof typeof OUTPUT_REQUIREMENTS];
  if (!req) return null;
  
  if (req.type === "array") {
    if (!Array.isArray(value)) return `${key} must be an array`;
    if (value.length < req.minLength) return `${key} must have at least ${req.minLength} items`;
  } else if (req.type === "string") {
    if (typeof value !== "string") return `${key} must be a string`;
    if (value.length < req.minLength) return `${key} must be at least ${req.minLength} characters`;
  }
  return null;
}

// Execute multi-agent analysis by chaining agent flows (strict mode)
async function runMultiAgentChain(
  documentContent: string,
  projectContext: { clientName: string; industry: string; projectName: string }
): Promise<any> {
  const flows = await listFlows();
  
  if (flows.length === 0) {
    throw new Error("No Langflow flows available. Cannot execute multi-agent chain.");
  }
  
  // Pre-check: All agent flows must exist
  const missingAgentFlows: string[] = [];
  for (const agent of CONSULTING_AGENTS) {
    const agentFlow = flows.find(f => 
      f.name.toLowerCase().includes(agent.role) || 
      f.name.toLowerCase().includes(agent.name.toLowerCase())
    );
    if (!agentFlow) {
      missingAgentFlows.push(`${agent.name} (${agent.role})`);
    }
  }
  
  if (missingAgentFlows.length > 0) {
    throw new Error(
      `Missing required agent flows: ${missingAgentFlows.join(", ")}. ` +
      `Cannot run multi-agent chain. Falling back to direct AI.`
    );
  }
  
  const results: Record<string, any> = {};
  const errors: string[] = [];
  
  const contextPrefix = `
CLIENT: ${projectContext.clientName}
INDUSTRY: ${projectContext.industry}
PROJECT: ${projectContext.projectName}

DOCUMENT CONTENT:
${documentContent}
`;

  // Execute each agent flow in sequence, passing accumulated context
  for (const agent of CONSULTING_AGENTS) {
    const agentFlow = flows.find(f => 
      f.name.toLowerCase().includes(agent.role) || 
      f.name.toLowerCase().includes(agent.name.toLowerCase())
    )!; // Safe because we pre-checked

    try {
      // Build input with system prompt and accumulated context
      const accumulatedContext = Object.keys(results).length > 0
        ? `\n\nPREVIOUS AGENT OUTPUTS:\n${JSON.stringify(results, null, 2)}`
        : "";
      
      // Pass agent's system prompt in input to ensure deterministic behavior
      const agentInput = `${agent.systemPrompt}\n\n${contextPrefix}${accumulatedContext}`;
      
      const response = await executeFlow(agentFlow.id, {
        input_value: agentInput,
        output_type: "chat",
        input_type: "chat",
        tweaks: {
          system_prompt: agent.systemPrompt,
          agent_role: agent.role,
        },
      });
      
      const parsed = parseJsonResult<any>(response);
      if (parsed) {
        Object.assign(results, parsed);
      } else {
        errors.push(`Agent ${agent.name} returned unparseable output`);
      }
    } catch (flowError) {
      errors.push(`Agent ${agent.name} failed: ${flowError}`);
    }
  }
  
  // Validate all required outputs are present and valid
  const validationErrors: string[] = [];
  
  for (const key of Object.keys(OUTPUT_REQUIREMENTS)) {
    if (!(key in results)) {
      validationErrors.push(`Missing required output: ${key}`);
      continue;
    }
    
    const error = validateOutput(key, results[key]);
    if (error) {
      validationErrors.push(error);
    }
  }
  
  if (validationErrors.length > 0) {
    throw new Error(
      `Multi-agent chain output validation failed: ${validationErrors.join("; ")}. ` +
      `Agent errors: ${errors.join("; ")}. Falling back to direct AI.`
    );
  }
  
  // Log any partial failures for debugging
  if (errors.length > 0) {
    console.warn("Multi-agent chain partial failures:", errors);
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
  } catch (flowError) {
    // Fallback: Try multi-agent chain if named flow doesn't exist
    console.log("Named flow not found, attempting multi-agent chain:", flowError);
    
    try {
      const chainResult = await runMultiAgentChain(documentContent, projectContext);
      
      return {
        executiveSummary: chainResult.executiveSummary || "",
        hypotheses: chainResult.hypotheses || [],
        valueLevers: chainResult.valueLevers || [],
        evidenceMap: chainResult.evidenceMap || [],
        slideOutline: chainResult.slideOutline || [],
        assumptions: chainResult.assumptions || [],
        risks: chainResult.risks || [],
        overallConfidence: chainResult.overallConfidence || 55,
      };
    } catch (chainError) {
      // Both approaches failed, throw to trigger OpenAI fallback
      throw new Error(`Langflow execution failed: ${flowError}. Chain fallback also failed: ${chainError}`);
    }
  }
}
