import { useState } from "react";
import { useLocation } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { 
  ArrowLeft, 
  ArrowRight, 
  FileText, 
  Building2, 
  Zap,
  Upload,
  Check,
  Loader2,
  Globe,
  Lock
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

const INDUSTRIES = [
  "Technology",
  "Financial Services",
  "Healthcare",
  "Manufacturing",
  "Retail",
  "Energy",
  "Telecommunications",
  "Consumer Goods",
  "Automotive",
  "Real Estate",
  "Other"
];

type WizardStep = "mode" | "details" | "confirm";

interface ProjectFormData {
  mode: "pre" | "deep";
  name: string;
  clientName: string;
  industry: string;
  description: string;
}

function ModeSelectionStep({ 
  selected, 
  onSelect 
}: { 
  selected: "pre" | "deep" | null;
  onSelect: (mode: "pre" | "deep") => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Select Analysis Mode</h2>
        <p className="text-muted-foreground mt-1">
          Choose the type of diagnostic you want to run
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card 
          className={`cursor-pointer transition-all hover-elevate ${
            selected === "pre" ? "ring-2 ring-primary border-primary" : ""
          }`}
          onClick={() => onSelect("pre")}
          data-testid="card-mode-pre"
        >
          <CardHeader className="pb-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-md bg-primary/10">
                <Globe className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-base">Pre-Diagnostic</CardTitle>
                <CardDescription className="text-xs">Public data analysis</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="text-sm text-muted-foreground space-y-2">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-chart-3 shrink-0 mt-0.5" />
                Annual reports & investor decks
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-chart-3 shrink-0 mt-0.5" />
                Financial statements
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-chart-3 shrink-0 mt-0.5" />
                Hypotheses & value levers
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-chart-3 shrink-0 mt-0.5" />
                Executive memo outline
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card 
          className={`cursor-pointer transition-all hover-elevate relative ${
            selected === "deep" ? "ring-2 ring-primary border-primary" : "opacity-60"
          }`}
          onClick={() => onSelect("deep")}
          data-testid="card-mode-deep"
        >
          <div className="absolute top-3 right-3">
            <span className="text-xs bg-muted px-2 py-1 rounded-full text-muted-foreground">
              Coming Soon
            </span>
          </div>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-md bg-chart-4/10">
                <Lock className="h-5 w-5 text-chart-4" />
              </div>
              <div>
                <CardTitle className="text-base">Deep Diagnostic</CardTitle>
                <CardDescription className="text-xs">Private data analysis</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="text-sm text-muted-foreground space-y-2">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-muted-foreground/50 shrink-0 mt-0.5" />
                Client internal data
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-muted-foreground/50 shrink-0 mt-0.5" />
                Quantified leakage analysis
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-muted-foreground/50 shrink-0 mt-0.5" />
                Validated findings
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-muted-foreground/50 shrink-0 mt-0.5" />
                Full roadmap & governance
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function DetailsStep({ 
  data, 
  onChange 
}: { 
  data: ProjectFormData;
  onChange: (updates: Partial<ProjectFormData>) => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Project Details</h2>
        <p className="text-muted-foreground mt-1">
          Provide information about the consulting engagement
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="name">Project Name *</Label>
          <Input
            id="name"
            placeholder="e.g., Q4 Efficiency Review"
            value={data.name}
            onChange={(e) => onChange({ name: e.target.value })}
            data-testid="input-project-name"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="clientName">Client Name *</Label>
          <Input
            id="clientName"
            placeholder="e.g., Acme Corporation"
            value={data.clientName}
            onChange={(e) => onChange({ clientName: e.target.value })}
            data-testid="input-client-name"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="industry">Industry</Label>
          <Select 
            value={data.industry} 
            onValueChange={(value) => onChange({ industry: value })}
          >
            <SelectTrigger id="industry" data-testid="select-industry">
              <SelectValue placeholder="Select industry" />
            </SelectTrigger>
            <SelectContent>
              {INDUSTRIES.map((industry) => (
                <SelectItem key={industry} value={industry}>
                  {industry}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            placeholder="Brief description of the engagement scope and objectives..."
            value={data.description}
            onChange={(e) => onChange({ description: e.target.value })}
            rows={3}
            data-testid="textarea-description"
          />
        </div>
      </div>
    </div>
  );
}

function ConfirmStep({ data }: { data: ProjectFormData }) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Review & Confirm</h2>
        <p className="text-muted-foreground mt-1">
          Verify the project details before creation
        </p>
      </div>

      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="text-sm text-muted-foreground">Project Name</p>
              <p className="font-medium">{data.name || "-"}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Client</p>
              <p className="font-medium">{data.clientName || "-"}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Industry</p>
              <p className="font-medium">{data.industry || "-"}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Analysis Mode</p>
              <p className="font-medium">
                {data.mode === "pre" ? "Pre-Diagnostic (Public Data)" : "Deep Diagnostic (Private Data)"}
              </p>
            </div>
          </div>
          {data.description && (
            <div>
              <p className="text-sm text-muted-foreground">Description</p>
              <p className="text-sm mt-1">{data.description}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-muted/50 border-dashed">
        <CardContent className="p-4 flex items-start gap-3">
          <FileText className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium">Next Step: Document Upload</p>
            <p className="text-xs text-muted-foreground mt-1">
              After creating the project, you'll be able to connect to Google Drive 
              and select documents for analysis.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ProjectNew() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  
  const [step, setStep] = useState<WizardStep>("mode");
  const [formData, setFormData] = useState<ProjectFormData>({
    mode: "pre",
    name: "",
    clientName: "",
    industry: "",
    description: "",
  });

  const createProject = useMutation({
    mutationFn: async (data: ProjectFormData) => {
      const response = await apiRequest("POST", "/api/projects", data);
      return response.json();
    },
    onSuccess: (project) => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({
        title: "Project created",
        description: "You can now upload documents for analysis.",
      });
      navigate(`/projects/${project.id}`);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create project. Please try again.",
        variant: "destructive",
      });
    },
  });

  const updateFormData = (updates: Partial<ProjectFormData>) => {
    setFormData((prev) => ({ ...prev, ...updates }));
  };

  const canProceed = () => {
    switch (step) {
      case "mode":
        return formData.mode !== null;
      case "details":
        return formData.name.trim() && formData.clientName.trim();
      case "confirm":
        return true;
      default:
        return false;
    }
  };

  const nextStep = () => {
    if (step === "mode") setStep("details");
    else if (step === "details") setStep("confirm");
    else if (step === "confirm") createProject.mutate(formData);
  };

  const prevStep = () => {
    if (step === "details") setStep("mode");
    else if (step === "confirm") setStep("details");
  };

  const steps = [
    { id: "mode", label: "Mode", icon: Zap },
    { id: "details", label: "Details", icon: Building2 },
    { id: "confirm", label: "Confirm", icon: Check },
  ];

  const currentStepIndex = steps.findIndex((s) => s.id === step);

  return (
    <div className="max-w-3xl mx-auto space-y-8">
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
        <h1 className="text-2xl font-bold tracking-tight">New Analysis</h1>
        <p className="text-muted-foreground mt-1">
          Set up a new consulting diagnostic project
        </p>
      </div>

      {/* Progress Steps */}
      <div className="flex items-center justify-center gap-2">
        {steps.map((s, index) => (
          <div key={s.id} className="flex items-center">
            <div 
              className={`flex items-center justify-center w-8 h-8 rounded-full border-2 transition-colors ${
                index <= currentStepIndex 
                  ? "bg-primary border-primary text-primary-foreground" 
                  : "border-muted-foreground/30 text-muted-foreground"
              }`}
            >
              <s.icon className="h-4 w-4" />
            </div>
            {index < steps.length - 1 && (
              <div 
                className={`w-12 h-0.5 mx-2 ${
                  index < currentStepIndex ? "bg-primary" : "bg-muted-foreground/30"
                }`}
              />
            )}
          </div>
        ))}
      </div>

      {/* Step Content */}
      <Card>
        <CardContent className="p-6">
          {step === "mode" && (
            <ModeSelectionStep
              selected={formData.mode}
              onSelect={(mode) => updateFormData({ mode })}
            />
          )}
          {step === "details" && (
            <DetailsStep
              data={formData}
              onChange={updateFormData}
            />
          )}
          {step === "confirm" && (
            <ConfirmStep data={formData} />
          )}
        </CardContent>
      </Card>

      {/* Navigation */}
      <div className="flex justify-between">
        <Button
          variant="outline"
          onClick={prevStep}
          disabled={step === "mode"}
          data-testid="button-wizard-back"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>

        <Button
          onClick={nextStep}
          disabled={!canProceed() || createProject.isPending}
          data-testid="button-wizard-next"
        >
          {createProject.isPending ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Creating...
            </>
          ) : step === "confirm" ? (
            <>
              Create Project
              <Check className="h-4 w-4 ml-2" />
            </>
          ) : (
            <>
              Continue
              <ArrowRight className="h-4 w-4 ml-2" />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
