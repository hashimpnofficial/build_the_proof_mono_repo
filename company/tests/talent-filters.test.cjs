const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const { NO_FILTERS, readTalentSearch, talentParams, proofFromTalent, proofFromSaved, backToTalent } = load('lib/talent-filters.ts');

test('an address is read into filters, and unknown keys and values are ignored', () => {
  assert.deepEqual(readTalentSearch(new URLSearchParams('q=logo&category=design&availability=OPEN_TO_WORK&sort=views&years=5')), { ...NO_FILTERS, q: 'logo', category: 'design', availability: 'OPEN_TO_WORK', sort: 'views' });
  assert.deepEqual(readTalentSearch(new URLSearchParams('availability=MAYBE&sort=salary')), NO_FILTERS);
});
test('only filters that are set go in the address', () => {
  assert.equal(talentParams(NO_FILTERS), '');
  assert.equal(talentParams({ ...NO_FILTERS, role: 'UI & UX', location: 'Pune' }), 'role=UI+%26+UX&location=Pune');
});
test('Back from a proof returns to Find Talent with the same filters', () => {
  const filters = { ...NO_FILTERS, role: 'UI & UX', sort: 'views' };
  const link = new URL(proofFromTalent('b1', 'p1', filters), 'http://x');
  assert.equal(link.pathname, '/company/builders/b1/proofs/p1');
  const back = new URL(backToTalent(link.searchParams).href, 'http://x');
  assert.equal(back.pathname, '/company/talent');
  assert.deepEqual(readTalentSearch(back.searchParams), filters);
});
test('a proof opened from anywhere else has no way back to Find Talent', () => {
  assert.equal(backToTalent(new URLSearchParams('applicationId=1')), null);
  assert.equal(backToTalent(new URLSearchParams('from=https://evil.test')), null);
});
test('a proof opened from Saved Talent goes back there', () => {
  assert.deepEqual(backToTalent(new URL(proofFromSaved('b1', 'p1'), 'http://x').searchParams), { href: '/company/saved-talent', label: 'Back to Saved Talent' });
});
