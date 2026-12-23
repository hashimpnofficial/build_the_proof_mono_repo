const {test} = require('node:test');
const assert = require('node:assert/strict');
const {load} = require('./load-ts.cjs');
const {submissionLabel, matchesFilter, localDay, localMinute, missingToPublish} = load('lib/challenge-review.ts');
const sent = (over = {}) => ({status: 'SUBMITTED', winnerRank: null, reviewNote: null, ...over});

test('a submission says where it stands, and a place comes before everything else', () => {
  assert.equal(submissionLabel(sent()), 'Not reviewed');
  assert.equal(submissionLabel(sent({reviewNote: 'Good'})), 'Reviewed');
  assert.equal(submissionLabel(sent({status: 'WINNER', winnerRank: 2})), 'Second place');
});

test('filters', () => {
  const all = [sent(), sent({reviewNote: 'x'}), sent({status: 'SHORTLISTED'}), sent({status: 'NOT_SELECTED'})];
  const count = f => all.filter(s => matchesFilter(s, f)).length;
  assert.deepEqual(['ALL', 'UNREVIEWED', 'REVIEWED', 'SHORTLISTED', 'NOT_SELECTED'].map(count), [4, 1, 3, 1, 1]);
});

test('a date saved as local midnight comes back as the same day', () => {
  for (const day of ['2026-12-30', '2027-01-01']) {
    assert.equal(localDay(new Date(day + 'T00:00:00').toISOString()), day);
    assert.equal(localDay(new Date(day + 'T23:59:59').toISOString()), day);
  }
  assert.equal(localDay(null), '');
  assert.equal(localMinute(new Date(2026, 0, 5, 7, 9).toISOString()), '2026-01-05T07:09');
});

test('publishing lists only what is missing', () => {
  const now = new Date(2026, 11, 22), brief = {objective: 'Build a small and clear page.', deliverables: 'A proof', criteria: ['Creativity'], skills: ['React']};
  assert.deepEqual(missingToPublish(brief, '', '2026-12-30', now), []);
  assert.equal(missingToPublish({objective: 'short', deliverables: ' ', criteria: [], skills: []}, '', '', now).length, 5);
  assert.deepEqual(missingToPublish(brief, '2026-12-31', '2026-12-30', now), ['The deadline must be after the start date.']);
  assert.deepEqual(missingToPublish(brief, '', '2026-12-21', now), ['Set a deadline in the future.']);
});
