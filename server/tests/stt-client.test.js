import test from 'node:test';
import assert from 'node:assert/strict';
import { toWhisperLanguage, normalizeDetectedLanguage } from '../src/services/stt-client.js';

test('toWhisperLanguage converts locale codes and full language names to ISO-639-1', () => {
  assert.equal(toWhisperLanguage('kn-IN'), 'kn');
  assert.equal(toWhisperLanguage('en-IN'), 'en');
  assert.equal(toWhisperLanguage('hi-IN'), 'hi');
  assert.equal(toWhisperLanguage('kannada'), 'kn');
  assert.equal(toWhisperLanguage('Kannada'), 'kn');
  assert.equal(toWhisperLanguage('english'), 'en');
  assert.equal(toWhisperLanguage('hindi'), 'hi');
  assert.equal(toWhisperLanguage('auto'), null);
  assert.equal(toWhisperLanguage(''), null);
  assert.equal(toWhisperLanguage(null), null);
  assert.equal(toWhisperLanguage('unknown-lang'), null);
});

test('normalizeDetectedLanguage preserves app locale codes and maps Groq full names', () => {
  assert.equal(normalizeDetectedLanguage('kannada', 'kn-IN'), 'kn-IN');
  assert.equal(normalizeDetectedLanguage('english', 'auto'), 'en-IN');
  assert.equal(normalizeDetectedLanguage('kannada', 'auto'), 'kn-IN');
  assert.equal(normalizeDetectedLanguage('hindi', 'auto'), 'hi-IN');
  assert.equal(normalizeDetectedLanguage('french', 'auto'), 'auto');
  assert.equal(normalizeDetectedLanguage('fr', 'auto'), 'fr');
  assert.equal(normalizeDetectedLanguage(undefined, 'kn-IN'), 'kn-IN');
});
