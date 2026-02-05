// Seed data for Consulting Engine demo
import { storage } from "./storage";

export async function seedDatabase() {
  try {
    // Check if we already have projects
    const existingProjects = await storage.getAllProjects();
    if (existingProjects.length > 0) {
      console.log("Database already seeded, skipping...");
      return;
    }

    console.log("Seeding database with demo data...");

    // Create sample projects
    const project1 = await storage.createProject({
      tenantId: "default",
      name: "Q4 Operational Efficiency Review",
      clientName: "TechCorp Industries",
      industry: "Technology",
      description: "Comprehensive pre-diagnostic analysis of TechCorp's operational efficiency, focusing on cost optimization and digital transformation opportunities.",
      mode: "pre",
      status: "complete",
    });

    const project2 = await storage.createProject({
      tenantId: "default",
      name: "Market Expansion Strategy",
      clientName: "GlobalRetail Inc",
      industry: "Retail",
      description: "Pre-diagnostic assessment for APAC market entry, analyzing competitive landscape and go-to-market strategies.",
      mode: "pre",
      status: "review",
    });

    const project3 = await storage.createProject({
      tenantId: "default",
      name: "Supply Chain Optimization",
      clientName: "ManuFlex Corp",
      industry: "Manufacturing",
      description: "Analysis of supply chain vulnerabilities and identification of cost reduction opportunities.",
      mode: "pre",
      status: "draft",
    });

    // Create sample documents for project 1
    await storage.createDocument({
      projectId: project1.id,
      name: "TechCorp Annual Report 2024.pdf",
      mimeType: "application/pdf",
      driveFileId: "demo-file-1",
      driveWebViewLink: "https://drive.google.com/demo",
      size: 2450000,
      status: "ready",
      content: "Annual report content extracted...",
    });

    await storage.createDocument({
      projectId: project1.id,
      name: "Investor Presentation Q4.pptx",
      mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      driveFileId: "demo-file-2",
      driveWebViewLink: "https://drive.google.com/demo",
      size: 1850000,
      status: "ready",
      content: "Investor deck content extracted...",
    });

    // Create sample run for project 1
    const run1 = await storage.createRun({
      projectId: project1.id,
      mode: "pre",
      status: "completed",
      progress: 100,
      progressMessage: "Analysis complete",
    });

    // Create sample artifact for project 1
    await storage.createArtifact({
      runId: run1.id,
      projectId: project1.id,
      executiveSummary: `TechCorp Industries demonstrates strong financial fundamentals with 8% YoY revenue growth to $2.4B. The analysis reveals significant opportunities in operational efficiency and digital transformation. Key findings suggest potential cost savings of $45-65M through supply chain optimization and process automation.

The company's investment in R&D (7.5% of revenue) positions it well for long-term competitive advantage, though execution risks remain around talent acquisition and market expansion timing. This pre-diagnostic identifies 5 priority hypotheses and 4 high-impact value levers for further validation.`,
      hypotheses: [
        {
          id: "H1",
          statement: "TechCorp can achieve 15-20% reduction in operational costs through automation of manual processes in supply chain and finance functions",
          category: "Cost",
          confidence: 72,
          evidence: ["Current manual process rate at 45%", "Industry benchmark shows 25% for digital leaders"],
          assumptions: ["Technology investment of $15-20M required", "12-month implementation timeline feasible"],
        },
        {
          id: "H2",
          statement: "Cloud migration can reduce infrastructure costs by $8-12M annually while improving system reliability",
          category: "Operations",
          confidence: 68,
          evidence: ["Legacy infrastructure accounts for 22% of IT budget", "Comparable migrations achieved 40% cost reduction"],
          assumptions: ["No major regulatory barriers to cloud adoption", "Existing vendor contracts can be restructured"],
        },
        {
          id: "H3",
          statement: "Pricing optimization across enterprise products can increase revenue by 5-8% without significant volume loss",
          category: "Revenue",
          confidence: 65,
          evidence: ["Current pricing 12% below market average", "Strong customer satisfaction scores (92% retention)"],
          assumptions: ["Competitive dynamics remain stable", "Customer willingness to pay has not been tested"],
        },
        {
          id: "H4",
          statement: "Working capital improvements in receivables can release $25-35M in cash flow",
          category: "Operations",
          confidence: 75,
          evidence: ["DSO at 58 days vs industry benchmark of 42 days", "No systematic collection process in place"],
          assumptions: ["Customer relationships allow tighter terms", "Systems can support improved tracking"],
        },
      ],
      valueLevers: [
        {
          id: "L1",
          name: "Process Automation Program",
          category: "Cost Reduction",
          potentialImpact: "Reduce operational costs through RPA and workflow automation",
          impactRange: { low: 12000000, high: 20000000 },
          timeToValue: "12-24 months",
          complexity: "high",
          confidence: 70,
          evidence: ["Manual process mapping shows 45% automation potential", "Similar programs achieved 3x ROI"],
        },
        {
          id: "L2",
          name: "Cloud Infrastructure Migration",
          category: "Cost Reduction",
          potentialImpact: "Reduce infrastructure costs and improve scalability",
          impactRange: { low: 8000000, high: 12000000 },
          timeToValue: "6-12 months",
          complexity: "medium",
          confidence: 68,
          evidence: ["Legacy systems represent 22% of IT spend", "Hybrid cloud benchmarks show 35-45% savings"],
        },
        {
          id: "L3",
          name: "Strategic Pricing Optimization",
          category: "Revenue Growth",
          potentialImpact: "Increase revenue through value-based pricing",
          impactRange: { low: 12000000, high: 19000000 },
          timeToValue: "6-12 months",
          complexity: "medium",
          confidence: 65,
          evidence: ["Pricing 12% below market", "High customer loyalty enables premium positioning"],
        },
        {
          id: "L4",
          name: "Working Capital Optimization",
          category: "Working Capital",
          potentialImpact: "Release cash through improved receivables management",
          impactRange: { low: 25000000, high: 35000000 },
          timeToValue: "0-6 months",
          complexity: "low",
          confidence: 75,
          evidence: ["DSO 16 days above benchmark", "Quick win with high confidence"],
        },
      ],
      evidenceMap: [
        {
          id: "E1",
          source: "Annual Report 2024",
          excerpt: "Revenue reached $2.4 billion, representing 8% year-over-year growth driven by enterprise segment expansion.",
          page: 12,
          relevance: "Confirms overall financial health and growth trajectory",
          linkedHypotheses: ["H3"],
          linkedLevers: ["L3"],
        },
        {
          id: "E2",
          source: "Annual Report 2024",
          excerpt: "Operating margins improved to 15.2% from 13.8%, with further improvement potential identified in supply chain and administrative functions.",
          page: 15,
          relevance: "Validates cost optimization opportunity hypothesis",
          linkedHypotheses: ["H1"],
          linkedLevers: ["L1"],
        },
        {
          id: "E3",
          source: "Investor Presentation Q4",
          excerpt: "Digital transformation investment of $50M planned over 3 years, including cloud infrastructure modernization.",
          page: 8,
          relevance: "Confirms executive commitment to technology investment",
          linkedHypotheses: ["H2"],
          linkedLevers: ["L2"],
        },
        {
          id: "E4",
          source: "Annual Report 2024",
          excerpt: "Customer retention rate maintained at 92%, with average contract value increasing 15% to $125K.",
          page: 22,
          relevance: "Supports pricing power hypothesis",
          linkedHypotheses: ["H3"],
          linkedLevers: ["L3"],
        },
        {
          id: "E5",
          source: "Annual Report 2024",
          excerpt: "Days Sales Outstanding (DSO) at 58 days, primarily due to large enterprise contract terms.",
          page: 28,
          relevance: "Confirms working capital improvement opportunity",
          linkedHypotheses: ["H4"],
          linkedLevers: ["L4"],
        },
      ],
      slideOutline: [
        {
          slideNumber: 1,
          title: "Executive Summary",
          keyPoints: ["$2.4B revenue with 8% growth", "4 priority value levers identified", "$57-86M total opportunity range"],
          visualSuggestion: "Key metrics dashboard with opportunity waterfall",
        },
        {
          slideNumber: 2,
          title: "Engagement Scope & Approach",
          keyPoints: ["Pre-diagnostic methodology", "Public data analysis", "Hypothesis-driven framework"],
          visualSuggestion: "Process flow diagram",
        },
        {
          slideNumber: 3,
          title: "Financial Performance Overview",
          keyPoints: ["Revenue and margin trends", "Key financial ratios", "Peer comparison"],
          visualSuggestion: "Line charts and benchmark comparison",
        },
        {
          slideNumber: 4,
          title: "Strategic Priorities & Investment",
          keyPoints: ["Digital transformation roadmap", "R&D investment allocation", "Market expansion plans"],
          visualSuggestion: "Strategic priority matrix",
        },
        {
          slideNumber: 5,
          title: "Hypothesis 1: Process Automation",
          keyPoints: ["Current state assessment", "Automation potential", "Investment requirements"],
          visualSuggestion: "Process automation opportunity heatmap",
        },
        {
          slideNumber: 6,
          title: "Hypothesis 2: Cloud Migration",
          keyPoints: ["Infrastructure cost breakdown", "Migration approach", "Expected benefits"],
          visualSuggestion: "Cost comparison chart",
        },
        {
          slideNumber: 7,
          title: "Hypothesis 3: Pricing Optimization",
          keyPoints: ["Current vs market pricing", "Customer value analysis", "Revenue impact model"],
          visualSuggestion: "Pricing waterfall chart",
        },
        {
          slideNumber: 8,
          title: "Hypothesis 4: Working Capital",
          keyPoints: ["DSO benchmark comparison", "Collection process gaps", "Cash release timeline"],
          visualSuggestion: "Receivables aging analysis",
        },
        {
          slideNumber: 9,
          title: "Implementation Roadmap",
          keyPoints: ["Quick wins (0-6 months)", "Medium-term (6-12 months)", "Strategic initiatives (12-24 months)"],
          visualSuggestion: "Gantt chart timeline",
        },
        {
          slideNumber: 10,
          title: "Next Steps & Validation Plan",
          keyPoints: ["Data requirements", "Stakeholder interviews", "Deep-dive analysis scope"],
          visualSuggestion: "Action plan checklist",
        },
      ],
      assumptions: [
        {
          id: "A1",
          statement: "Technology investment budget of $50M is available as stated",
          category: "Financial",
          validated: false,
          validationMethod: "CFO interview and budget review",
          source: "Investor Presentation",
        },
        {
          id: "A2",
          statement: "No major regulatory barriers to cloud migration",
          category: "Operational",
          validated: false,
          validationMethod: "Legal and compliance review",
          source: "Industry standard assumption",
        },
        {
          id: "A3",
          statement: "Customer relationships support pricing adjustments",
          category: "Market",
          validated: false,
          validationMethod: "Customer interviews and win/loss analysis",
          source: "Retention rate data",
        },
      ],
      risks: [
        {
          id: "R1",
          description: "Talent acquisition challenges may delay automation implementation",
          category: "Execution",
          likelihood: "medium",
          impact: "high",
          mitigation: "Partner with system integrators for implementation support",
        },
        {
          id: "R2",
          description: "Competitive response to pricing changes could erode market share",
          category: "Market",
          likelihood: "medium",
          impact: "medium",
          mitigation: "Phased rollout with customer feedback loops",
        },
      ],
      overallConfidence: 70,
      humanReviewed: true,
      clientReady: false,
      reviewNotes: "Initial review completed. Recommend additional validation of pricing hypothesis before client presentation.",
    });

    // Create documents for project 2
    await storage.createDocument({
      projectId: project2.id,
      name: "GlobalRetail Market Analysis.pdf",
      mimeType: "application/pdf",
      status: "ready",
      size: 1200000,
    });

    console.log("Database seeded successfully!");
  } catch (error) {
    console.error("Error seeding database:", error);
  }
}
