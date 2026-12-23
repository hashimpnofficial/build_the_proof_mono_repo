const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const { profileFacts, profileTabs } = load('lib/profile-view.ts');

const full = { domain: 'Programming', headline: 'Frontend engineer', location: 'Kochi, India', availability: 'OPEN_TO_WORK', badges: [], challengeHistory: [] };
const empty = { ...full, domain: null, headline: ' ', location: '', availability: null };

test('the four boxes read category, role, location and availability, in that order', () => {
  const facts = [['Category', 'Programming'], ['Role', 'Frontend engineer'], ['Location', 'Kochi, India'], ['Availability', 'Open to work']];
  for (const isOwner of [true, false]) assert.deepEqual(profileFacts(full, isOwner).map(f => [f.label, f.value]), facts);
});

test('visitors never see an empty box; the owner gets a link to the settings that fill it', () => {
  assert.deepEqual(profileFacts(empty, false), []);
  assert.deepEqual(profileFacts(empty, true).map(f => [f.label, f.value, f.addHref]), [
    ['Category', null, '/user/settings?section=preferences'], ['Role', null, '/user/settings?section=profile'],
    ['Location', null, '/user/settings?section=profile'], ['Availability', null, '/user/settings?section=profile'],
  ]);
});

test('an availability this app does not know is left out rather than shown as code', () => {
  assert.deepEqual(profileFacts({ ...full, availability: 'SOMETHING_NEW' }, false).map(f => f.label), ['Category', 'Role', 'Location']);
});

test('Achievements is a tab only when there is one, and Drafts only on your own profile', () => {
  const keys = (profile, isOwner) => profileTabs(profile, isOwner).map(t => t.key);
  assert.deepEqual(keys(full, false), ['work', 'about']);
  assert.deepEqual(keys(full, true), ['work', 'about', 'drafts']);
  assert.deepEqual(keys({ ...full, badges: [{}] }, false), ['work', 'achievements', 'about']);
  assert.deepEqual(keys({ ...full, challengeHistory: [{}] }, false), ['work', 'achievements', 'about']);
});
