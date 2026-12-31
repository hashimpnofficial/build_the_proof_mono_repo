const {test} = require('node:test');
const assert = require('node:assert/strict');
const {load} = require('./load-ts.cjs');
const {payFact, meetingLink, howToJoin, nextInterview, interviewStatus, listItems} = load('lib/role-detail.ts');
const {kindOf, dayLabel, groupByDay} = load('lib/notification-groups.ts');

test('pay shows the range, one number when both ends match, and survives an odd currency', () => {
  assert.deepEqual(payFact({min: 59000, max: 94000, currency: 'INR', period: 'MONTHLY'}), {value: '₹59,000 to ₹94,000', label: 'Pay each month'});
  assert.equal(payFact({min: 1200000, max: 1200000, currency: 'INR', period: 'YEARLY'}).value, '₹12,00,000');
  assert.equal(payFact({min: 5, max: 9, currency: 'not-a-code', period: 'HOURLY'}).value, 'not-a-code 5 to not-a-code 9');
  assert.equal(payFact(null), null);
});

test('only a web address becomes a meeting link', () => {
  assert.equal(meetingLink(' https://meet.example.com/abc '), 'https://meet.example.com/abc');
  for (const place of ['Office, 3rd floor', 'javascript:alert(1)', 'meet.example.com', 'https://', '', null]) assert.equal(meetingLink(place), null, String(place));
});

test('how to join names Google Meet by its link, keeps a real place, and reads links saved in the place field', () => {
  const at = (type, location, meetingUrl) => howToJoin({type, location, meetingUrl});
  assert.deepEqual(at('VIDEO', null, 'https://meet.google.com/abc-defg-hij'), {link: 'https://meet.google.com/abc-defg-hij', mode: 'Google Meet', place: null});
  assert.deepEqual(at('VIDEO', 'https://example.com/room'), {link: 'https://example.com/room', mode: 'Video call', place: null});
  assert.deepEqual(at('IN_PERSON', ' Kochi office '), {link: null, mode: 'In person', place: 'Kochi office'});
  assert.equal(at('VIDEO', null, 'https://meet.google.com.evil.test/a').mode, 'Video call');
});

test('the next interview is the soonest one still planned, including one under way', () => {
  const now = new Date('2026-12-22T10:00:00Z');
  const at = (id, scheduledAt, status = 'SCHEDULED') => ({id, scheduledAt, status, durationMinutes: 45});
  const list = [at('later', '2026-12-29T10:00:00Z'), at('past', '2026-12-20T10:00:00Z'), at('cancelled', '2026-12-23T10:00:00Z', 'CANCELLED'), at('moved', '2026-12-24T10:00:00Z', 'RESCHEDULED')];
  assert.equal(nextInterview(list, now).id, 'moved');
  assert.equal(nextInterview([...list, at('now', '2026-12-22T09:30:00Z')], now).id, 'now');
  assert.equal(nextInterview(undefined, now), null);
  assert.deepEqual(list.map(i => interviewStatus(i, now)), ['Planned', 'Finished', 'Cancelled', 'Moved to this time']);
});

test('typed lists lose their dashes and numbers, not their words', () => {
  assert.deepEqual(listItems('- Build screens\n\n2. Write tests\r\n• 3D models\n5 years of work'), ['Build screens', 'Write tests', '3D models', '5 years of work']);
  assert.deepEqual(listItems(null), []);
});

test('notifications are named by their link and grouped by day', () => {
  assert.deepEqual(['/user/applications/1', '/user/messages?c=1', '/user/challenges/2', '/user/opportunities/a/b', '/user/proofs/1', '/user/builders/a', '/elsewhere'].map(kindOf), ['application', 'message', 'challenge', 'job', 'proof', 'person', 'other']);
  const now = new Date(2026, 11, 22, 0, 30), iso = (...d) => new Date(...d).toISOString();
  assert.equal(dayLabel(iso(2026, 11, 21, 23, 50), now), 'Yesterday');
  assert.deepEqual(groupByDay([{createdAt: iso(2026, 11, 22, 0, 10)}, {createdAt: iso(2026, 11, 22, 0, 5)}, {createdAt: iso(2026, 11, 18)}, {createdAt: iso(2026, 9, 1)}], now).map(g => [g.label, g.items.length]), [['Today', 2], ['Earlier this week', 1], ['Older', 1]]);
});
