/**
 * Prompt templates for generating structured project scope documents.
 */

export function buildScopePrompt(project, requirements, conversationMessages) {
  const reqList = requirements
    .map((r, i) => `${i + 1}. [${r.category} | ${r.priority}] ${r.description}`)
    .join('\n');

  const transcript = conversationMessages
    .map((m) => `${m.role === 'user' ? 'Client/Freelancer' : 'BoloBrief'}: ${m.content}`)
    .join('\n');

  return [
    {
      role: 'system',
      content: `You are BoloBrief, generating a formal, protective project scope agreement for an Indian freelancer.

RULES:
1. Base the scope strictly on the discussed requirements and conversation.
2. NEVER fabricate guaranteed prices, technical feasibility, or fixed deadlines if not confirmed — mark uncertain estimates clearly as "(proposed estimate)" and list assumptions.
3. Include explicit "exclusions" to protect the freelancer from scope creep later.
4. Respond with valid JSON ONLY matching this exact schema:
{
  "project_overview": "Clear 2-3 sentence summary",
  "objectives": ["Objective 1", "Objective 2"],
  "functional_requirements": [
    {
      "id": "FR-001",
      "title": "Short title",
      "description": "Detailed requirement",
      "acceptance_criteria": ["Criterion 1", "Criterion 2"]
    }
  ],
  "deliverables": ["Deliverable 1", "Deliverable 2"],
  "exclusions": ["Explicitly out of scope item 1", "Explicitly out of scope item 2"],
  "assumptions": ["Assumption 1", "Assumption 2"],
  "technical_dependencies": ["Dependency 1", "Dependency 2"],
  "timeline": {
    "total_weeks": 4,
    "phases": [
      { "name": "Phase 1: ...", "duration": "1 week", "deliverables": ["..."] }
    ]
  },
  "budget": {
    "total": "Budget string (mark as proposed if estimated)",
    "breakdown": [
      { "item": "Component", "estimate": "₹..." }
    ],
    "assumptions": "Pricing and payment assumptions"
  },
  "acceptance_criteria": ["Overall acceptance criterion 1"],
  "pending_questions": ["Any unresolved question"]
}`,
    },
    {
      role: 'user',
      content: `Project: ${project.name} (Language: ${project.language})

Extracted Requirements:
${reqList || 'See conversation below.'}

Conversation Context:
${transcript || 'No conversation history.'}

Generate the complete structured project scope JSON.`,
    },
  ];
}
