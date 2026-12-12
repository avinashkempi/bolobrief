import { bathroomSample } from './workflows/bathroom.js';

const DEMO_TRANSCRIPTS = {
  'en-IN': 'We agreed to share an update by Friday. The update should list outstanding questions and next steps. We still need to confirm who will review it.',
  'hi-IN': 'Humne tay kiya ki Friday tak update share karenge. Update mein baaki sawaal aur agle kadam likhenge. Abhi confirm karna hai ki review kaun karega.',
  'kn-IN': 'Shukravaarada olage update hanchikollona endu oppikondvi. Update nalli baaki prashnegalu mattu mundina kramagalu irabeku. Yaaru review maadthare anta innu khachitapadisabeku.',
};

const DEMO_CHANGE_TRANSCRIPTS = {
  'en-IN': 'Add a follow-up meeting after the update is shared.',
  'hi-IN': 'Update share karne ke baad ek follow-up meeting jod dijiye.',
  'kn-IN': 'Update hanchikonda mele ondu follow-up meeting serisi.',
};

const followUpQuestion = 'Who should review the update before it is shared?';
const objective = 'Share a written update by Friday.';
const deliverable = 'Written update covering outstanding questions and next steps';
const criteria = ['List each outstanding question.', 'Describe the next step for each open item.'];

export function getDemoTranscription(language = 'en-IN', context = 'initial') {
  if (context === 'renovation-quote') {
    return { text: bathroomSample, language: 'en-IN', notice: 'Demo sample. Replace it with your own notes or explore the checklist.' };
  }
  const source = context === 'change_request' ? DEMO_CHANGE_TRANSCRIPTS : DEMO_TRANSCRIPTS;
  const key = Object.keys(source).find((k) => language.startsWith(k.split('-')[0])) || 'en-IN';
  return { text: source[key], language: key, confidence: 0.92 };
}

export function getDemoExtraction() {
  return {
    project_name: 'Written update',
    objectives: [objective],
    features: [{ name: 'Update', description: deliverable, priority: 'high' }],
    constraints: { timeline: 'Friday', technical: [] },
    missing_info: ['Who will review the update before it is shared'],
    follow_up_question: followUpQuestion,
  };
}

export function getDemoFollowUp() {
  return {
    question: followUpQuestion,
    topics_covered: ['Outcome', 'Timing'],
    topics_remaining: ['Review responsibility'],
  };
}

export function getDemoScope() {
  return {
    project_overview: objective,
    objectives: [objective],
    functional_requirements: [{
      id: 'FR-001', title: 'Written update', description: deliverable, acceptance_criteria: criteria,
    }],
    deliverables: [deliverable],
    exclusions: ['Follow-up meeting'],
    assumptions: [],
    technical_dependencies: [],
    timeline: { phases: [{ name: 'Share update', duration: 'By Friday', deliverables: [deliverable] }] },
    budget: { total: 'To be confirmed', breakdown: [], assumptions: '' },
    acceptance_criteria: criteria,
    pending_questions: [followUpQuestion],
  };
}

export function getDemoComparison(newRequest = '', scope = {}) {
  const request = newRequest.trim();
  const comparable = (text) => text.trim().toLowerCase().replace(/[.!?]+$/, '');
  const target = comparable(request).replace(/^(?:add|include)\s+(?:an?\s+)?/, '');
  const included = [...(scope.deliverables || []), ...(scope.functional_requirements || []).map(({ description }) => description)]
    .find((entry) => entry && comparable(entry) === target);
  const excluded = (scope.exclusions || []).find((entry) => comparable(entry) === target);
  const conflict = /\bconflicts?\b/i.test(request);
  const addition = /\b(?:add|now wants?)\b/i.test(request);
  const classification = conflict ? 'conflict' : included ? 'already_included' : excluded || addition ? 'outside_scope' : 'needs_clarification';
  const explanation = {
    conflict: 'The request flags a conflict. Confirm which approved term is affected.',
    already_included: 'The request matches a written item in the approved scope.',
    outside_scope: 'The request may add work. Confirm its coverage before approving the change.',
    needs_clarification: 'Check the requested outcome against the approved scope and clarify any differences.',
  }[classification];

  return {
    classifications: [{
      aspect: request.slice(0, 240) || 'Requested change',
      classification,
      explanation,
      original_scope_reference: included || excluded || '',
      confirm: 'Which agreed item would change if this request is approved?',
      impact: conflict ? 'high' : included ? 'low' : 'medium',
    }],
    overall_assessment: explanation,
    change_request: {
      new_requirements: request && !included ? [request] : [],
      reason_for_change: explanation,
      additional_work: included ? 'Covered by the saved scope.' : 'Confirm the work affected by the request.',
      technical_dependencies: [],
      estimated_additional_timeline: included ? 'No additional time' : 'To be confirmed',
      proposed_additional_budget: included ? 'No additional cost' : 'To be confirmed',
      assumptions: [],
      confidence_level: 'low',
    },
  };
}
