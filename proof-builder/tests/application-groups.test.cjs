const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const load = name => {
  const source = fs.readFileSync(path.join(__dirname, '../lib/' + name), 'utf8');
  const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  const mod = {exports: {}};
  new Function('exports', 'module', code)(mod.exports, mod);
  return mod.exports;
};
const {groupOf, groupCounts, trackSteps, timeline} = load('application-groups.ts');
const {postedAgo, deadlineInfo, span} = load('dates.ts');
const app = (stage, events = [], extra = {}) => ({stage, withdrawnAt: null, createdAt: '2026-09-12T10:00:00Z', stageEvents: events.map(([toStage, createdAt]) => ({toStage, createdAt})), ...extra});
const states = a => trackSteps(a).map(s => s.state);

test('every stage lands in exactly one group, and withdrawing wins over the stage', () => {
  const stages = {APPLIED: 'progress', UNDER_REVIEW: 'progress', SHORTLISTED: 'shortlisted', INTERVIEW: 'shortlisted', HIRED: 'hired', REJECTED: 'rejected'};
  for (const [stage, group] of Object.entries(stages)) assert.equal(groupOf(app(stage)), group, stage);
  assert.equal(groupOf(app('INTERVIEW', [], {withdrawnAt: '2026-09-20T00:00:00Z'})), 'withdrawn');
});
test('group counts always add up to the total', () => {
  const list = ['APPLIED', 'UNDER_REVIEW', 'INTERVIEW', 'HIRED', 'REJECTED'].map(s => app(s));
  const c = groupCounts(list);
  assert.deepEqual(c, {progress: 2, shortlisted: 1, hired: 1, rejected: 1, withdrawn: 0});
  assert.equal(Object.values(c).reduce((a, b) => a + b, 0), list.length);
});
test('the track dates each reached step from its stage event', () => {
  const steps = trackSteps(app('SHORTLISTED', [['SHORTLISTED', '2026-09-18T00:00:00Z'], ['UNDER_REVIEW', '2026-09-14T00:00:00Z']]));
  assert.deepEqual(steps.map(s => s.state), ['done', 'done', 'current', 'todo', 'todo']);
  assert.deepEqual(steps.map(s => s.date), ['2026-09-12T10:00:00Z', '2026-09-14T00:00:00Z', '2026-09-18T00:00:00Z', null, null]);
});
test('a rejection does not claim stages that were never reached', () => {
  const steps = trackSteps(app('REJECTED', [['REJECTED', '2026-09-20T00:00:00Z'], ['UNDER_REVIEW', '2026-09-14T00:00:00Z']]));
  assert.deepEqual(steps.map(s => s.state), ['done', 'done', 'todo', 'todo', 'rejected']);
  assert.equal(steps[4].label, 'Not selected');
});
test('hired completes the track; withdrawn stops where it was', () => {
  assert.deepEqual(states(app('HIRED', [['HIRED', '2026-09-30T00:00:00Z']])), ['done', 'done', 'done', 'done', 'done']);
  assert.equal(trackSteps(app('HIRED'))[4].label, 'Hired');
  assert.deepEqual(states(app('UNDER_REVIEW', [], {withdrawnAt: '2026-09-20T00:00:00Z'})), ['done', 'done', 'todo', 'todo', 'todo']);
});
test('posted and closing labels', () => {
  const now = new Date('2026-12-12T12:00:00Z');
  assert.equal(postedAgo('2026-12-12T09:00:00Z', now), 'Today');
  assert.equal(postedAgo('2026-12-11T09:00:00Z', now), '1 day ago');
  assert.equal(postedAgo('2026-12-07T09:00:00Z', now), '5 days ago');
  assert.equal(postedAgo('2026-11-28T09:00:00Z', now), '2 weeks ago');
  assert.equal(postedAgo('2026-09-12T09:00:00Z', now), '3 months ago');
  assert.equal(deadlineInfo(null, now), null);
  assert.equal(deadlineInfo('2026-12-01T00:00:00Z', now), null);
  assert.deepEqual(deadlineInfo('2026-12-15T12:00:00Z', now), {urgent: true, text: 'Closes in 3 days'});
  assert.equal(deadlineInfo('2027-01-30T00:00:00Z', now).urgent, false);
});
test('challenge length reads in days or weeks, and is unknown without both dates', () => {
  assert.equal(span('2026-09-01T00:00:00Z', '2026-09-03T00:00:00Z'), '2 days');
  assert.equal(span('2026-09-01T00:00:00Z', '2026-09-29T00:00:00Z'), '4 weeks');
  assert.equal(span(null, '2026-09-29T00:00:00Z'), null);
});

test('the timeline tells the reached steps with their dates and messages, then what is still open', () => {
  const a = app('SHORTLISTED', [['SHORTLISTED', '2026-09-18T00:00:00Z'], ['UNDER_REVIEW', '2026-09-14T00:00:00Z']]);
  a.stageEvents[0].message = 'We liked your work.';
  const steps = timeline(a, 2);
  assert.deepEqual(steps.map(s => [s.title, s.state]), [['Application submitted', 'done'], ['Under review', 'done'], ['Shortlisted', 'current'], ['Interview', 'todo'], ['Final result', 'todo']]);
  assert.equal(steps[0].text, 'Your application and 2 proofs were sent.');
  assert.equal(steps[2].message, 'We liked your work.');
  assert.equal(steps[3].text, null);
  assert.equal(timeline(a, 1)[0].text, 'Your application and proof were sent.');
  assert.equal(timeline(a, 0)[0].text, 'Your application was sent.');
});
test('an application that ended shows only what happened, and how it ended', () => {
  const rejected = app('REJECTED', [['REJECTED', '2026-09-20T00:00:00Z']]);
  rejected.stageEvents[0].message = 'Thank you for applying.';
  assert.deepEqual(timeline(rejected, 0).map(s => s.title), ['Application submitted', 'Not selected']);
  assert.equal(timeline(rejected, 0)[1].message, 'Thank you for applying.');
  const withdrawn = timeline(app('UNDER_REVIEW', [], {withdrawnAt: '2026-09-20T00:00:00Z'}), 0);
  assert.deepEqual(withdrawn.map(s => s.title), ['Application submitted', 'Under review', 'Withdrawn']);
  assert.equal(withdrawn[2].at, '2026-09-20T00:00:00Z');
  assert.deepEqual(timeline(app('HIRED'), 0).map(s => s.state), ['done', 'done', 'done', 'done', 'done']);
});
