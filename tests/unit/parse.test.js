// Unit tests for the server-side parse of the model's marker contract.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModelOutput, REPLY_MARKER, MEMORIES_MARKER } from '../../api/_lib/nemotron.js';

const mem = '[{"category":"Fear","key":"Darkness","value":"Fears the dark","importance":4}]';

test('parses a reply wrapped in both markers', () => {
  const r = parseModelOutput(`${REPLY_MARKER}\nHello, Clara.\n${MEMORIES_MARKER}\n${mem}`);
  assert.equal(r.response_text, 'Hello, Clara.');
  assert.equal(r.extracted_memories.length, 1);
});

test('missing opening marker: reply is the text before ---MEMORIES---', () => {
  const r = parseModelOutput(`I am Tom, merely ink.\n\n${MEMORIES_MARKER}\n${mem}`);
  assert.equal(r.response_text, 'I am Tom, merely ink.');
  assert.equal(r.extracted_memories[0].key, 'Darkness');
});
