// The safety net that stops one fact being saved under two keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalizeMemoryKey } from '../../api/_lib/nemotron.js';

const existing = ['User Name', 'Brother Jack', "Mother's Job"];

test('reuses an existing key regardless of case, spacing and punctuation', () => {
  assert.equal(canonicalizeMemoryKey('brother jack', existing), 'Brother Jack');
  assert.equal(canonicalizeMemoryKey('  Brother-Jack ', existing), 'Brother Jack');
  assert.equal(canonicalizeMemoryKey('Mothers job', existing), "Mother's Job");
});

test('every common name label becomes User Name', () => {
  for (const k of ['Name', 'name', "User's Name", 'Writer Name', 'First name', 'Real Name']) {
    assert.equal(canonicalizeMemoryKey(k, []), 'User Name', k);
  }
});

test('a genuinely new key is kept, trimmed', () => {
  assert.equal(canonicalizeMemoryKey('  Fear of the dark ', existing), 'Fear of the dark');
  assert.equal(canonicalizeMemoryKey('Nickname', existing), 'Nickname');
});
