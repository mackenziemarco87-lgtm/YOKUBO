import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBusinessKnowledge } from './knowledge.js';

test('formats organized sections without losing existing details', () => {
  const sections = { existing: 'Previously saved facts', services: 'Safari tours', prices: '', hours: '9–5 EAT', policies: '' };
  assert.equal(formatBusinessKnowledge('YOKUBO_KNOWLEDGE_V1\n' + JSON.stringify(sections)), 'Existing information:\nPreviously saved facts\n\nServices and products:\nSafari tours\n\nOpening hours:\n9–5 EAT');
});
test('preserves older and unrecognized information', () => {
  assert.equal(formatBusinessKnowledge('Original business details'), 'Original business details');
  assert.equal(formatBusinessKnowledge('YOKUBO_KNOWLEDGE_V1\nnot-json'), 'YOKUBO_KNOWLEDGE_V1\nnot-json');
  assert.equal(formatBusinessKnowledge(''), 'No business facts provided.');
});

