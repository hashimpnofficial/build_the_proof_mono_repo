const {test} = require('node:test');
const assert = require('node:assert/strict');
const {load} = require('./load-ts.cjs');
const {stageOf, challengeSteps, timeLeft, placeName, rewardText} = load('lib/challenge.ts');

test('a challenge is in one of six stages', () => {
  assert.deepEqual(['DRAFT', 'UPCOMING', 'LIVE', 'SUBMISSIONS_CLOSED', 'JUDGING', 'RESULTS_ANNOUNCED', 'COMPLETED', 'ARCHIVED'].map(stageOf),
    ['DRAFT', 'UPCOMING', 'LIVE', 'JUDGING', 'JUDGING', 'RESULTS', 'RESULTS', 'ARCHIVED']);
});

test('the bar marks the current step, and builders never see the draft step', () => {
  assert.deepEqual(challengeSteps('LIVE', true).map(s => s.state), ['done', 'done', 'current', 'todo', 'todo']);
  assert.deepEqual(challengeSteps('SUBMISSIONS_CLOSED', false).map(s => s.state), ['done', 'done', 'current', 'todo']);
  assert.equal(challengeSteps('UPCOMING', false)[0].label, 'Opens soon');
  assert.ok(challengeSteps('ARCHIVED', false).every(s => s.state === 'done'));
});

test('time left counts seconds only on the last day, and ends at the deadline', () => {
  const now = Date.UTC(2026, 11, 22, 9), at = ms => new Date(now + ms).toISOString();
  assert.equal(timeLeft(at(3 * 86400000 + 4 * 3600000 + 5 * 60000), now), '3 days 4 h 5 min');
  assert.equal(timeLeft(at(86400000), now), '1 day 0 h 0 min');
  assert.equal(timeLeft(at(3600000 + 61000), now), '1 h 1 min 1 s');
  assert.equal(timeLeft(at(0), now), null);
  assert.equal(timeLeft(null, now), null);
});

test('a prize shows its amount first, or the words when there is no amount', () => {
  assert.deepEqual(rewardText({rank: 1, label: 'First prize', amount: 50000, currency: 'INR'}), {value: '₹50,000', detail: 'First prize'});
  assert.deepEqual(rewardText({rank: 2, label: 'A mentoring call', currency: 'INR'}), {value: 'A mentoring call', detail: ''});
  assert.deepEqual(rewardText({rank: 3, label: ' ', currency: 'INR'}), {value: 'Prize', detail: ''});
  assert.deepEqual([1, 3, 4].map(placeName), ['First place', 'Third place', 'Place 4']);
});
