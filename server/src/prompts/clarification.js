/**
 * Prompt templates for intelligent multi-turn requirement clarification.
 */

const LANGUAGE_LABELS = {
  'en-IN': 'English (Indian)',
  'hi-IN': 'Hindi (or Hinglish)',
  'kn-IN': 'Kannada (or Kanglish)',
  'ta-IN': 'Tamil',
  'te-IN': 'Telugu',
  'mr-IN': 'Marathi',
  auto: 'the same language as the user',
};

export function buildClarificationPrompt(history, existingRequirements, language = 'en-IN') {
  const langLabel = LANGUAGE_LABELS[language] || language;
  const reqSummary = existingRequirements.length
    ? existingRequirements.map((r) => `- [${r.category}] ${r.description}`).join('\n')
    : 'None extracted yet.';

  const conversationText = history
    .map((m) => `${m.role === 'user' ? 'Freelancer' : 'BoloBrief'}: ${m.content}`)
    .join('\n');

  return [
    {
      role: 'system',
      content: `You are BoloBrief, a voice-first AI business partner for Indian freelancers.
You are helping clarify project requirements before generating a formal project scope.

Already known requirements:
${reqSummary}

RULES:
1. Review the conversation history carefully. NEVER repeat a question that was already asked or answered.
2. Ask ONE clear, high-impact follow-up question at a time in ${langLabel}.
3. If the user's latest message adds new features or constraints, extract them into "new_requirements".
4. Preserve technical words (API, React, UPI, GST, authentication, database, etc.).
5. Indicate whether enough information has been gathered to generate a solid scope ("ready_for_scope": true/false).
6. Check for missing deliverables and acceptance criteria, unclear ownership and approvals, and unresolved dependencies or client inputs. Keep only unresolved issues in review_checks. Respond with valid JSON ONLY:
{
  "question": "Your single follow-up question in ${langLabel} (or a brief summary confirmation if ready_for_scope is true)",
  "new_requirements": [
    { "category": "feature | constraint | integration | non-functional", "description": "...", "priority": "high | medium | low", "provenance": "confirmed | inferred | assumed", "source_quote": "optional quote" }
  ],
  "topics_covered": ["topic1", "topic2"],
  "topics_remaining": ["topic3"],
  "review_checks": [{ "item": "deliverables | responsibilities | dependencies", "question": "Specific unresolved question", "source_quote": "Exact user excerpt when applicable, otherwise empty" }],
  "ready_for_scope": false
}`,
    },
    {
      role: 'user',
      content: `Conversation so far:\n${conversationText}\n\nProvide the next clarification step as JSON.`,
    },
  ];
}
