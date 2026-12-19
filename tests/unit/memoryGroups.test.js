import test from 'node:test';
import assert from 'node:assert/strict';
import { groupMemories } from '../../src/utils/memoryGroups.js';
import { buildMemoryContext } from '../../api/_lib/nemotron.js';

const mems = [
  { key: 'User Name', value: 'Clare', category: 'Identity' },
  { key: 'Brother Jack', value: 'Moved out today', category: 'Relationship' },
  { key: 'Spiders', value: 'Terrified of them', category: 'Fear' },
  { key: 'Owner', value: 'system', category: 'Persona' },
  { key: 'Cat Mochi', value: 'Adopted a cat', category: 'Pets' }
];

test('groups in display order, drops Persona and the name, unknown categories go to Other things', () => {
  const g = groupMemories(mems);
  // The only Identity fact is the name, which has its own line, so no "Who you are".
  assert.deepEqual(g.map(x => x.label), ['People in your life', 'Fears', 'Other things']);
  const withAge = groupMemories([...mems, { key: 'Age', value: '24', category: 'Identity' }]);
  assert.deepEqual(withAge[0].items.map(m => m.key), ['Age']);
  assert.equal(g.at(-1).items[0].key, 'Cat Mochi');
});

test('search matches key or value, case-insensitively, and drops empty groups', () => {
  assert.deepEqual(groupMemories(mems, 'JACK').map(x => x.label), ['People in your life']);
  assert.deepEqual(groupMemories(mems, 'terrified').map(x => x.items[0].key), ['Spiders']);
  assert.deepEqual(groupMemories(mems, 'zzz'), []);
  assert.equal(groupMemories(mems, 'system').length, 0, 'Persona row never matches');
});

test('prompt context is capped but always keeps the writer\'s name', () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ key: `Fact ${i}`, value: 'v', category: 'Fact' }));
  many.push({ key: 'User Name', value: 'Clare', category: 'Identity' }); // last: lowest priority
  const lines = buildMemoryContext(many, 40).split('\n');
  assert.equal(lines.length, 40);
  assert.ok(lines.some(l => l.includes('User Name: Clare')));
  assert.equal(buildMemoryContext(many.slice(0, 3), 40).split('\n').length, 3);
});
