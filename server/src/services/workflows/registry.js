import { bathroomSample, checkBathroom, buildBathroomDraft } from './bathroom.js';
import { reviewBathroom } from './bathroom-review.js';
import { reviewClientBrief } from './client-brief.js';
import { reviewRenovation } from './renovation.js';
import { reviewDelivery } from './delivery.js';
import { reviewLesson } from './lesson.js';

const workflows = new Map([
  ['client-brief', {
    title: 'Review a client brief',
    description: 'Clarify deliverables, responsibilities and dependencies, or compare a new request with approved scope.',
    startPath: '/projects/new',
    examples: ['Check the software scope for a clinic booking portal.'],
    excludes: 'Physical renovation quotes and goods received.',
    references: ['approved-scope', 'other'], required: 'Brief or new request to compare.',
    output: 'Clarifying questions, scope draft or proposed change summary.',
    review: reviewClientBrief,
  }],
  ['renovation-quote', {
    title: 'Check a renovation quote',
    description: 'Start with a bathroom. Compare site notes with an optional quote and draft the agreed work.',
    startPath: '/workflows/renovation-quote/new',
    examples: [bathroomSample],
    excludes: 'Non-bathroom work, or an explicit request for a broader pre-quote review.',
    references: ['quote'], required: 'Bathroom site notes.',
    output: 'Bathroom checklist, notes and quote excerpts, and a draft from confirmed answers.',
    sample: bathroomSample,
    analyze: checkBathroom,
    buildDraft: buildBathroomDraft,
    review: reviewBathroom,
  }],
  ['renovation-scope', {
    title: 'Renovation Quote Check',
    description: 'Check what still needs to be specified before quoting renovation work.',
    examples: ['Check my kitchen renovation notes before I quote.'],
    excludes: 'Bathroom-specific checklist requests and delivery reconciliation.',
    references: ['quote'], required: 'Site notes.',
    output: 'Pre-quote questions and editable scope draft.',
    review: reviewRenovation,
  }],
  ['supplier-delivery', {
    title: 'Supplier Delivery Check',
    description: 'Reconcile ordered and received quantities and record damage.',
    examples: ['The invoice says 24 boxes, but I counted 20.'],
    excludes: 'Approving quotes and comparing prices.',
    references: ['order', 'received'], required: 'Order lines and confirmed received counts with matching units.',
    output: 'Item differences and a draft supplier message.',
    review: reviewDelivery,
  }],
  ['lesson-learning-gap', {
    title: 'Lesson Learning-Gap Review',
    description: 'Review classroom evidence against a lesson objective.',
    examples: ['What misconception might explain this fraction work sample?'],
    excludes: 'Learner diagnosis and staff performance review.',
    references: ['objective', 'observations'], required: 'Lesson objective and anonymised observations.',
    output: 'Tentative interpretation, reteaching activity and a check for understanding.',
    review: reviewLesson,
  }],
]);

export function listWorkflows() {
  return workflowContracts().flatMap(({ id, title, description }) => {
    const { startPath } = getWorkflow(id);
    return startPath ? [{ id, title, description, startPath }] : [];
  });
}

export function workflowContracts() {
  return Array.from(workflows, ([id, { title, description, examples, excludes, references, required, output }]) =>
    ({ id, title, description, examples, excludes, references, required, output }));
}

export function getWorkflow(id) {
  return workflows.get(id);
}
