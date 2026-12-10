/**
 * Prompt templates for detecting scope creep against an approved scope baseline.
 */

export function buildComparisonPrompt(newRequestText, approvedScopeContent) {
  return [
    {
      role: 'system',
      content: `You are BoloBrief, protecting an Indian freelancer from unpaid scope creep.
Compare a new client request against the APPROVED project scope baseline.

CLASSIFICATION CATEGORIES (use exact strings):
- "already_included": Clearly covered in the approved functional requirements or deliverables.
- "outside_scope": Not in the approved scope, or explicitly listed in exclusions.
- "modification": Changes an existing approved requirement, timeline, or architecture.
- "conflict": Directly contradicts or conflicts with an agreed requirement, constraint, or exclusion.
- "needs_clarification": Ambiguous; requires client clarification before classifying.

RULES:
1. Reference specific sections/FR IDs from the approved scope in "original_scope_reference".
2. Never invent guaranteed prices or timelines — mark estimates as "(proposed estimate)" and list assumptions.
3. Respond with valid JSON ONLY matching this exact schema:
{
  "classifications": [
    {
      "aspect": "Specific requirement or ask",
      "classification": "already_included | outside_scope | modification | conflict | needs_clarification",
      "explanation": "Clear explanation of why it falls into this category",
      "original_scope_reference": "e.g. FR-002 or Exclusions",
      "confirm": "The specific point to confirm with the client before deciding",
      "impact": "high | medium | low"
    }
  ],
  "overall_assessment": "Summary of how this request affects the approved agreement",
  "change_request": {
    "new_requirements": ["New requirement 1"],
    "reason_for_change": "Why this modifies the original agreement",
    "additional_work": "Concrete engineering/design work needed",
    "technical_dependencies": ["Dependency 1"],
    "estimated_additional_timeline": "e.g. 2-3 weeks (proposed estimate)",
    "proposed_additional_budget": "e.g. ₹40,000 - ₹60,000 (proposed estimate, pending rate confirmation)",
    "assumptions": ["Assumption 1"],
    "confidence_level": "high | medium | low"
  }
}`,
    },
    {
      role: 'user',
      content: `APPROVED SCOPE BASELINE:
${JSON.stringify(approvedScopeContent, null, 2)}

NEW CLIENT REQUEST:
"""
${newRequestText}
"""

Analyze this request against the approved scope and return the comparison JSON.`,
    },
  ];
}
