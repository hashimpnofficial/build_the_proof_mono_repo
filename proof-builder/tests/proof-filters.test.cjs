const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const { NO_FILTERS, filterCount, proofFilterParams, readProofFilters } = load('lib/proof-filters.ts');

const chosen = { category: 'design', skills: ['figma', 'ux-research'], role: ' Product designer ', location: 'Pune', availability: 'OPEN_TO_WORK' };

test('each filter goes to the server under its own name, and several skills travel together', () => {
  assert.equal(proofFilterParams(chosen).toString(), 'skillCategorySlug=design&skillSlug=figma&skillSlug=ux-research&role=Product+designer&location=Pune&availability=OPEN_TO_WORK');
  assert.equal(proofFilterParams(NO_FILTERS).toString(), '');
  assert.equal(proofFilterParams({ ...NO_FILTERS, role: '   ' }).toString(), '');
});

test('the button counts filters in use, and all skills count as one', () => {
  assert.equal(filterCount(NO_FILTERS), 0);
  assert.equal(filterCount(chosen), 5);
  assert.equal(filterCount({ ...NO_FILTERS, role: '  ', skills: ['figma'] }), 1);
});

test('filters come back from an address, so See all keeps them', () => {
  assert.deepEqual(readProofFilters(proofFilterParams(chosen)), { ...chosen, role: 'Product designer' });
  assert.deepEqual(readProofFilters(new URLSearchParams('availability=MAYBE&other=1')), NO_FILTERS);
});
