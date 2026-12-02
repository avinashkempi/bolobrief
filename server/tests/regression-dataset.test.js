import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectCriticalValues } from '../src/utils/criticalValues.js';
import { toWhisperLanguage, normalizeDetectedLanguage } from '../src/services/stt-client.js';
import { getDemoComparison } from '../src/services/demo.js';

const REGRESSION_SAMPLES = [
  {
    id: 'en-ecommerce',
    language: 'en-IN',
    expectedWhisper: 'en',
    transcript: 'We need an e-commerce store for 500 products with UPI checkout. Budget is ₹2.5 lakhs and launch in 8 weeks.',
    expectedTypes: ['budget', 'deadline', 'quantity'],
  },
  {
    id: 'kn-en-kanglish',
    language: 'kn-IN',
    expectedWhisper: 'kn',
    transcript: 'Namge ondu delivery app beku for 20 stores, budget ₹80,000, 6 weeks alli ready aagbeku.',
    expectedTypes: ['budget', 'deadline', 'quantity'],
  },
  {
    id: 'hi-en-hinglish',
    language: 'hi-IN',
    expectedWhisper: 'hi',
    transcript: 'Humein 150 users ke liye CRM portal chahiye, budget Rs. 1,50,000 hai aur 3 months mein launch karna hai.',
    expectedTypes: ['budget', 'deadline', 'quantity'],
  },
  {
    id: 'en-usd-pages',
    language: 'en-IN',
    expectedWhisper: 'en',
    transcript: 'Marketing site with 12 pages and blog CMS. Target budget $4500 by Dec 2026.',
    expectedTypes: ['budget', 'deadline', 'quantity'],
  },
];

describe('Phase 7 — Multilingual & Critical-Field Regression Dataset', () => {
  it('extracts critical budgets, deadlines, and quantities across English, Kanglish, and Hinglish', () => {
    for (const sample of REGRESSION_SAMPLES) {
      assert.equal(toWhisperLanguage(sample.language), sample.expectedWhisper);
      assert.equal(normalizeDetectedLanguage(sample.expectedWhisper, sample.language), sample.language);

      const detected = detectCriticalValues(sample.transcript);
      const foundTypes = new Set(detected.map((d) => d.type));
      for (const expectedType of sample.expectedTypes) {
        assert.ok(
          foundTypes.has(expectedType),
          `Sample ${sample.id} missed critical type "${expectedType}". Found: ${JSON.stringify(detected)}`
        );
      }
    }
  });

  it('demo comparison classifies conflict, modification, and out-of-scope deterministically', () => {
    const baseline = {
      project_overview: 'Single-vendor e-commerce app',
      functional_requirements: [{ id: 'REQ-1', description: 'UPI checkout' }],
      deliverables: ['Storefront'],
      exclusions: ['Mobile app'],
    };

    const conflictResult = getDemoComparison('This conflicts with our GST invoicing requirement.', baseline);
    assert.equal(conflictResult.classifications[0].classification, 'conflict');

    const inScopeResult = getDemoComparison('Can customers pay with UPI and get GST invoices?', baseline);
    assert.equal(inScopeResult.classifications[0].classification, 'already_included');

    const scopeCreepResult = getDemoComparison('Add multi-vendor seller dashboards and payouts.', baseline);
    assert.ok(scopeCreepResult.classifications.some((c) => c.classification === 'outside_scope'));
  });
});
