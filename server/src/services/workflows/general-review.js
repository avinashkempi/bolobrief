import { createHash } from 'node:crypto';
import { finding } from './review-contract.js';
import { reasonAboutReview } from './reasoning-review.js';

export const generalLimits = 'Findings are based on the material you supplied. External facts remain unverified.';

const checks = ['Outcome and criteria', 'Responsibility and timing', 'Consistency and evidence'];
const fields = /^(?<label>[\p{L}][\p{L}\p{N} /&()-]{0,59}):\s*(?<value>.*)$/u;
const pending = /^(?:\?|[-—]|tbd|tbc|unknown|unclear|unconfirmed|undecided|pending|to be (?:decided|confirmed|determined)|not yet (?:known|set|confirmed|decided))[.!]?$/i;
const uncertainty = /\b(?:not sure (?:who|what|when|where|which|whether|how)|(?:still )?need(?:s)? to (?:clarify|confirm|decide|verify)|(?:has|have) not (?:been )?(?:confirmed|decided|specified)|to be (?:confirmed|decided|determined)|tbd|tbc)\b/i;
const normalize = (text) => text.replace(/\s+/g, ' ').trim().toLowerCase();
const keyFor = (value) => createHash('sha256').update(value).digest('hex').slice(0, 20);
const cite = (source, quote) => ({ sourceId: source.sourceId, quote });

function checkOffline(sources) {
  const byLabel = new Map();
  const findings = new Map();
  for (const source of sources) {
    for (const line of source.text.split(/\r?\n/).map((text) => text.trim()).filter(Boolean)) {
      const field = line.match(fields)?.groups;
      if (field) {
        const { label, value } = field;
        const key = normalize(label);
        const entries = byLabel.get(key) ?? [];
        entries.push({ label, value: normalize(value), open: !value || pending.test(value) || uncertainty.test(value),
          standard: source.kind === 'standard', evidence: cite(source, line) });
        byLabel.set(key, entries);
      } else if (source.kind !== 'standard') {
        for (const sentence of line.split(/(?<=[.!?])\s+/u)) {
          if (!uncertainty.test(sentence)) continue;
          const id = `open-${keyFor(`${source.sourceId}:${sentence}`)}`;
          findings.set(id, finding(id, 'ambiguous', 'Unresolved detail',
            'The material flags a detail that still needs confirmation.',
            'What would confirm the open detail in this excerpt?', [cite(source, sentence)]));
        }
      }
    }
  }
  for (const [key, entries] of byLabel) {
    const { label } = entries[0];
    const stated = entries.filter((entry) => !entry.standard);
    const expected = entries.filter((entry) => entry.standard && !entry.open);
    const open = entries.filter((entry) => entry.open);
    if (!stated.some((entry) => !entry.open) && (stated.length || expected.length)) {
      const id = `missing-${keyFor(key)}`;
      findings.set(id, finding(id, 'missing', label, expected.length
        ? 'The standard specifies this detail, which remains open in the material being checked.'
        : 'The material leaves this detail open.',
      `What should be recorded for “${label}”?`, [...expected, ...open].slice(0, 3).map(({ evidence }) => evidence)));
    }
    const distinct = new Map(entries.filter((entry) => !entry.open).map((entry) => [entry.value, entry.evidence]));
    if (distinct.size > 1) {
      const id = `conflict-${keyFor(key)}`;
      findings.set(id, finding(id, 'conflicting', `Different values for “${label}”`,
        'The same label has different values in the supplied material.',
        'Which value applies, or do these entries refer to different things?', [...distinct.values()].slice(0, 3)));
    }
  }
  return [...findings.values()];
}

export async function reviewGeneral(context) {
  const { sources, references, answers } = context;
  const material = sources.filter(({ kind }) => kind !== 'standard');
  if (!material.length) return { needed: ['Add the notes or reference you want checked.'] };
  const standard = references.find(({ type }) => type === 'standard')?.text || answers.goal || null;
  const result = await reasonAboutReview(context, [
    generalLimits,
    'Use one review method for all material. Check for consequential omissions, ambiguous statements, conflicting claims and claims that need evidence.',
    'Use the person’s goal when supplied, and check any reference against the notes or other sources. Ask for missing information only when it affects a decision or the intended outcome.',
    'Quote both passages for a conflict. Preserve exact source attribution, distinguish facts stated in the material from interpretations, and avoid assumptions based on roles or settings.',
    'Keep IDs stable for the same issues across follow-ups. Use confirmed answers and return only findings that remain open.',
  ].join('\n'), checks);

  let findings;
  if (result) {
    findings = result.findings.filter(({ id }) => !Object.hasOwn(answers, id));
  } else {
    const detected = checkOffline(sources);
    findings = detected.filter(({ id }) => !Object.hasOwn(answers, id)).slice(0, 30);
    const hasOutcome = material.some(({ text }) => /^(?:goal|outcome|objective):[^\S\r\n]*\S/im.test(text));
    if (!detected.length && !standard && !hasOutcome && Object.keys(answers).length === 0) {
      findings.push(finding('goal', 'unverified', checks[0], 'An explicit outcome helps determine which gaps matter.',
        'What outcome are you trying to reach, or what standard should the material meet?', [], checks[0]));
    }
  }

  return {
    findings,
    output: { clear: [material[0].text.slice(0, 1000)], standard, nextQuestion: findings[0]?.nextAction ?? null },
    limits: result ? generalLimits : `${generalLimits} Offline review checks explicit uncertainty and repeated field labels.`,
    ...(result ? { execution: result.execution } : {}),
  };
}
