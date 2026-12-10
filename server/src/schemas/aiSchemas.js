import { z } from 'zod';

export const ProvenanceEnum = z.enum(['confirmed', 'inferred', 'assumed', 'client-approved']);

const BriefChecks = z.array(z.object({
  item: z.enum(['deliverables', 'responsibilities', 'dependencies']),
  question: z.string().min(1),
  source_quote: z.string().optional(),
})).default([]);

export const ExtractionSchema = z.object({
  project_name: z.string().min(1),
  objectives: z.array(z.string()).default([]),
  features: z.array(
    z.object({
      name: z.string().min(1),
      description: z.string().min(1),
      priority: z.enum(['high', 'medium', 'low']).default('medium'),
      provenance: ProvenanceEnum.optional().default('confirmed'),
      source_quote: z.string().optional(),
    })
  ).default([]),
  constraints: z.object({
    budget: z.string().default('Not specified'),
    timeline: z.string().default('Not specified'),
    technical: z.array(z.string()).default([]),
  }).default({ budget: 'Not specified', timeline: 'Not specified', technical: [] }),
  missing_info: z.array(z.string()).default([]),
  review_checks: BriefChecks,
  follow_up_question: z.string().min(1),
});

export const ClarificationSchema = z.object({
  question: z.string().min(1),
  new_requirements: z.array(
    z.object({
      category: z.string().default('feature'),
      description: z.string().min(1),
      priority: z.enum(['high', 'medium', 'low']).default('medium'),
      provenance: ProvenanceEnum.optional().default('confirmed'),
      source_quote: z.string().optional(),
    })
  ).default([]),
  topics_covered: z.array(z.string()).default([]),
  topics_remaining: z.array(z.string()).default([]),
  review_checks: BriefChecks,
  ready_for_scope: z.boolean().default(false),
});

export const ScopeSchema = z.object({
  project_overview: z.string().min(1),
  objectives: z.array(z.string()).default([]),
  functional_requirements: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string().min(1),
      description: z.string().min(1),
      acceptance_criteria: z.array(z.string()).default([]),
    })
  ).default([]),
  deliverables: z.array(z.string()).default([]),
  exclusions: z.array(z.string()).default([]),
  assumptions: z.array(z.string()).default([]),
  technical_dependencies: z.array(z.string()).default([]),
  timeline: z.object({
    total_weeks: z.union([z.number(), z.string()]).optional(),
    phases: z.array(
      z.object({
        name: z.string().min(1),
        duration: z.string().min(1),
        deliverables: z.array(z.string()).default([]),
      })
    ).default([]),
  }).default({ phases: [] }),
  budget: z.object({
    total: z.string().default('Not specified'),
    breakdown: z.array(
      z.object({
        item: z.string().min(1),
        estimate: z.string().min(1),
      })
    ).default([]),
    assumptions: z.string().default(''),
  }).default({ total: 'Not specified', breakdown: [], assumptions: '' }),
  acceptance_criteria: z.array(z.string()).default([]),
  pending_questions: z.array(z.string()).default([]),
});

export const ComparisonSchema = z.object({
  classifications: z.array(
    z.object({
      aspect: z.string().min(1),
      classification: z.enum(['already_included', 'outside_scope', 'modification', 'conflict', 'needs_clarification']),
      explanation: z.string().min(1),
      original_scope_reference: z.string().default(''),
      confirm: z.string().optional(),
      impact: z.enum(['high', 'medium', 'low']).default('medium'),
    })
  ).default([]),
  overall_assessment: z.string().min(1),
  change_request: z.object({
    new_requirements: z.array(z.string()).default([]),
    reason_for_change: z.string().default(''),
    additional_work: z.string().default(''),
    technical_dependencies: z.array(z.string()).default([]),
    estimated_additional_timeline: z.string().default('TBD'),
    proposed_additional_budget: z.string().default('TBD'),
    assumptions: z.array(z.string()).default([]),
    confidence_level: z.enum(['high', 'medium', 'low']).default('medium'),
  }),
});

export const FeasibilityReportSchema = z.object({
  question: z.string().min(1),
  conclusion: z.enum(['feasible', 'feasible_with_changes', 'unclear', 'not_feasible']),
  repo_connected: z.boolean().default(false),
  summary: z.string().min(1),
  verified_findings: z.array(
    z.object({
      claim: z.string().min(1),
      file_path: z.string().min(1),
      start_line: z.number().int().min(1),
      end_line: z.number().int().min(1),
      snippet: z.string().default(''),
    })
  ).default([]),
  dependencies: z.array(z.string()).default([]),
  impacts: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
  assumptions: z.array(z.string()).default([]),
  unknowns: z.array(z.string()).default([]),
  suggested_poc: z.string().default(''),
});
