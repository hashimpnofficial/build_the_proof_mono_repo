const {test} = require('node:test');
const assert = require('node:assert/strict');
const {load} = require('./load-ts.cjs');
const {statusChoices, stageCount, totalCount, pageNumbers, nextStages, isMoveBack, reviewSteps, deadlineFact, placeFact} = load('lib/review.ts');

test('an application moves forward or one step back, is hired only from interview, and never leaves a final stage', () => {
  assert.deepEqual(nextStages('APPLIED'), ['UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW']);
  assert.deepEqual(nextStages('SHORTLISTED'), ['UNDER_REVIEW', 'INTERVIEW']);
  assert.deepEqual(nextStages('INTERVIEW'), ['SHORTLISTED', 'HIRED']);
  assert.deepEqual([...nextStages('HIRED'), ...nextStages('REJECTED')], []);
  assert.equal(isMoveBack('INTERVIEW', 'SHORTLISTED'), true);
  assert.equal(isMoveBack('APPLIED', 'INTERVIEW'), false);
});

test('the popup offers what the rules allow and says why the rest is closed', () => {
  const blocked = stage => Object.fromEntries(statusChoices(stage).map(c => [c.stage, c.blocked]));
  assert.deepEqual(blocked('APPLIED'), {UNDER_REVIEW: null, SHORTLISTED: null, INTERVIEW: null, HIRED: 'Interview first', REJECTED: null});
  assert.deepEqual(blocked('SHORTLISTED'), {UNDER_REVIEW: null, SHORTLISTED: 'Current status', INTERVIEW: null, HIRED: 'Interview first', REJECTED: null});
  assert.deepEqual(blocked('INTERVIEW'), {UNDER_REVIEW: 'Only one step back at a time', SHORTLISTED: null, INTERVIEW: null, HIRED: null, REJECTED: null});
  assert.ok(statusChoices('HIRED').every(c => c.blocked));
});

test('hired and rejected count as the result, and missing counts are zero', () => {
  const counts = {APPLIED: 3, HIRED: 1, REJECTED: 2};
  assert.deepEqual([stageCount(counts, 'RESULT'), stageCount(counts, 'APPLIED'), stageCount(counts, 'INTERVIEW'), totalCount(counts), totalCount(null)], [3, 3, 0, 6, 0]);
});

test('long lists of pages show the ends and the neighbours', () => {
  assert.deepEqual(pageNumbers(1, 3), [1, 2, 3]);
  assert.deepEqual(pageNumbers(5, 10), [1, 0, 4, 5, 6, 0, 10]);
  assert.deepEqual(pageNumbers(1, 1), [1]);
});

test('progress shows the current step, and a rejected application only what it reached', () => {
  const states = (stage, ...events) => reviewSteps({stage, stageEvents: events.map(toStage => ({toStage}))}).map(s => s.state);
  assert.deepEqual(states('SHORTLISTED'), ['done', 'done', 'current', 'todo', 'todo']);
  assert.deepEqual(states('HIRED'), ['done', 'done', 'done', 'done', 'done']);
  assert.deepEqual(states('REJECTED', 'REJECTED', 'UNDER_REVIEW', 'APPLIED'), ['done', 'done', 'todo', 'todo', 'rejected']);
  assert.deepEqual(states('REJECTED'), ['done', 'todo', 'todo', 'todo', 'rejected']);
});

test('the deadline says how long is left', () => {
  const now = new Date(2026, 11, 22, 9), at = (...d) => new Date(...d).toISOString();
  assert.equal(deadlineFact(at(2026, 11, 22, 23), now).label, 'Last day today');
  assert.equal(deadlineFact(at(2026, 11, 23, 1), now).label, '1 day left');
  assert.equal(deadlineFact(at(2027, 0, 10, 12), now).label, '19 days left');
  assert.equal(deadlineFact(at(2026, 11, 20), now).label, 'Deadline has passed');
  assert.equal(deadlineFact(null, now).value, 'No deadline');
});

test('the place is the city for office jobs and "Remote" for remote ones', () => {
  assert.deepEqual(placeFact({workMode: 'HYBRID', office: {city: 'Kochi'}, locationText: null}), {value: 'Kochi', label: 'Hybrid'});
  assert.deepEqual(placeFact({workMode: 'REMOTE', office: null, locationText: 'India only'}), {value: 'Remote', label: 'India only'});
  assert.deepEqual(placeFact({workMode: 'REMOTE', office: null, locationText: null}), {value: 'Remote', label: 'Where'});
});
