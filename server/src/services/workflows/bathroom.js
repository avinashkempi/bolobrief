export const bathroomSample = 'Retile both bathrooms. The owner will buy the tiles. Labour is ₹65,000 and it’ll take five days.';

const checklist = [
  {
    id: 'surfaces',
    item: 'Areas and work',
    question: 'Which bathrooms and surfaces are included (floor, walls or both)?',
    pattern: /\b(?:bathrooms?|retile|walls?|floors?|showers?)\b/i,
  },
  {
    id: 'measurements',
    item: 'Measurements',
    question: 'What are the measured floor and wall areas for each bathroom, including units?',
    pattern: /\b(?:measurements?|dimensions?|sq\.?\s*(?:ft|m)\b|square\s+(?:feet|metres?|meters?)\b|(?:m|ft)²)|\d\s*(?:[x×]\s*\d|m²|ft²)/i,
  },
  {
    id: 'removal',
    item: 'Old tile removal',
    question: 'Is removing the old tiles included, excluded or priced separately?',
    pattern: /\b(?:demolition|(?:remov\w*|strip\w*|lift\w*)\b.{0,40}\btiles?|old tiles?)\b/i,
  },
  {
    id: 'tiles',
    item: 'Tile supply',
    question: 'Who supplies the tiles, and what type and quantity should be allowed?',
    pattern: /\b(?:tiles?|tiling)\b/i,
  },
  {
    id: 'adhesive',
    item: 'Adhesive and grout',
    question: 'Who supplies the adhesive and grout? Are both included in the price?',
    pattern: /\b(?:adhesive|grout|thinset)\b/i,
  },
  {
    id: 'debris',
    item: 'Debris removal',
    question: 'Is debris removal included or charged separately? Who handles disposal?',
    pattern: /\b(?:debris|rubble|disposal|cart\w*\s+away|waste)\b/i,
  },
  {
    id: 'preparation',
    item: 'Surface preparation',
    question: 'What surface repairs or waterproofing are included if needed?',
    pattern: /\b(?:waterproof\w*|substrate|screed|level\w*|surface prep\w*)\b/i,
  },
  {
    id: 'exclusions',
    item: 'Exclusions',
    question: 'Which work is excluded, such as plumbing, fixtures or hidden damage repairs?',
    pattern: /\b(?:exclu\w*|plumbing|fixtures?|hidden damage|separate charge)\b/i,
  },
  {
    id: 'price',
    item: 'Price and inclusions',
    question: 'What amount is agreed, what does it cover, and are materials, disposal and taxes included or separate?',
    pattern: /(?:₹|\$|\b(?:INR\b|Rs\.?|rupees\b))\s*[\d,.]+|\b(?:price|charges?|labou?r|tax\w*|GST)\b/i,
  },
  {
    id: 'schedule',
    item: 'Schedule and access',
    question: 'What duration and site-access arrangements are agreed?',
    pattern: /\b(?:days?|weeks?|duration|access|start date)\b/i,
  },
];

function excerpts(text, pattern, source) {
  return text.split(/(?:[!?]|(?<!\b(?:rs|sq))\.)(?=\s|$)|[\n;]+/iu)
    .map((line) => line.trim())
    .filter((line) => pattern.test(line))
    .slice(0, 3)
    .map((quote) => ({ source, quote }));
}

export function checkBathroom({ notes, quote }) {
  return checklist.map(({ id, item, question, pattern }) => {
    const notesEvidence = excerpts(notes, pattern, 'Site notes');
    const quoteEvidence = excerpts(quote, pattern, 'Existing quote');
    let status = 'missing';
    if (notesEvidence.length || quoteEvidence.length) status = 'confirm';
    if (quote && notesEvidence.map((e) => e.quote.toLowerCase()).join('\n') !== quoteEvidence.map((e) => e.quote.toLowerCase()).join('\n')) {
      status = 'compare';
    }
    return { id, item, question, status, evidence: [...notesEvidence, ...quoteEvidence] };
  });
}

export function buildBathroomDraft(findings, answers) {
  const confirmed = findings.filter(({ id }) => answers[id]).map(({ id, item }) => `- ${item}: ${answers[id]}`);
  const open = findings.filter(({ id }) => !answers[id]).map(({ question }) => `- ${question}`);
  return [
    'Bathroom renovation — draft for review',
    ...(confirmed.length ? ['', 'Confirmed details', ...confirmed] : []),
    ...(open.length ? ['', 'Open items', ...open] : []),
  ].join('\n');
}
