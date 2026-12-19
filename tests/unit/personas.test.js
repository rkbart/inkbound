// Persona lookup is a trust boundary: the id comes straight from the request.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getPersona, PERSONAS, PERSONA_OPTIONS, DEFAULT_PERSONA } from '../../shared/personas.js';
import { personalize } from '../../api/_lib/picker.js';

test('returns the requested persona', () => {
  assert.equal(getPersona('bex').name, 'Bex');
  assert.equal(getPersona('bex').id, 'bex');
});

test('unknown, missing or prototype ids fall back to the default', () => {
  for (const id of [undefined, null, '', 'nobody', 'constructor', '__proto__', 'toString', 42, {}]) {
    assert.equal(getPersona(id).id, DEFAULT_PERSONA, `id ${String(id)}`);
  }
});

test('every persona has a name, blurb and voice; the dropdown matches', () => {
  for (const [id, p] of Object.entries(PERSONAS)) {
    assert.ok(p.name && p.blurb && p.voice, id);
  }
  assert.deepEqual(PERSONA_OPTIONS.map(o => o.id), Object.keys(PERSONAS));
  assert.ok(PERSONA_OPTIONS.every(o => !('voice' in o)), 'prompts stay out of the options');
});

test('fallback lines personalize with no placeholders left', () => {
  const memories = [{ key: 'User Name', value: 'Clara' }];
  for (const [id, p] of Object.entries(PERSONAS)) {
    for (const line of p.fallback ?? []) {
      const text = personalize(line, memories, p.name);
      assert.ok(!/[{}]/.test(text), `${id}: ${text}`);
    }
  }
});

test('every persona prompt keeps the shared contract and boundaries', async () => {
  const { buildSystemPrompt, REPLY_MARKER, MEMORIES_MARKER } = await import('../../api/_lib/nemotron.js');
  for (const id of Object.keys(PERSONAS)) {
    const prompt = buildSystemPrompt(getPersona(id));
    assert.ok(prompt.includes(PERSONAS[id].name), id);
    assert.ok(prompt.includes(REPLY_MARKER) && prompt.includes(MEMORIES_MARKER), `${id}: markers`);
    assert.ok(prompt.includes('self-harm'), `${id}: boundaries`);
  }
});
