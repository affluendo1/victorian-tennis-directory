'use strict';
const assert = require('node:assert/strict');
const migrate = require('../web/core/storage-migration');

function storage(values = {}) {
  const entries = new Map(Object.entries(values));
  return {
    get length() { return entries.size; },
    key(i) { return [...entries.keys()][i] ?? null; },
    getItem(key) { return entries.get(key) ?? null; },
    setItem(key, value) { entries.set(key, String(value)); },
    removeItem(key) { entries.delete(key); },
  };
}

const brta = storage({
  'brta-theme': 'dark',
  'brta-default-section': 'UA006',
  'brta-custom-sections-v1': '{"sections":[]}',
  'brta-racquet-club-v1': '{"balls":12}',
});
migrate(brta);
assert.equal(brta.getItem('vtd-theme'), 'dark');
assert.equal(brta.getItem('vtd:brta:default-section'), 'UA006');
assert.equal(brta.getItem('vtd-custom-sections-v1'), '{"sections":[]}');
assert.equal(brta.getItem('vtd-racquet-club-v1'), '{"balls":12}');
assert.equal(brta.getItem('brta-default-section'), null);

const mixed = storage({
  'brta-section': 'UA006',
  'vtd:wdta:brta-section': 'AA003',
  'vtd:wdta:section': 'AA004',
  'vtd:wdta:brta-history-selection': '{"seasonId":"UA2026"}',
  'a91:brta-theme': 'historical',
});
migrate(mixed);
assert.equal(mixed.getItem('vtd:brta:section'), 'UA006');
assert.equal(mixed.getItem('vtd:wdta:section'), 'AA004');
assert.equal(mixed.getItem('vtd:wdta:history-selection'), '{"seasonId":"UA2026"}');
assert.equal(mixed.getItem('a91:brta-theme'), 'historical');
mixed.removeItem('vtd:brta:section');
mixed.setItem('brta-section', 'UA009');
migrate(mixed);
assert.equal(mixed.getItem('vtd:brta:section'), null);

const fresh = storage();
migrate(fresh);
migrate(fresh);
assert.equal(fresh.getItem('vtd:brta:section'), null);
assert.equal(fresh.getItem('vtd:wdta:section'), null);
assert.equal(fresh.length, 1);
console.log('VTD storage migration preserves newer keys, scoped profiles, saved state and deliberate clears.');
