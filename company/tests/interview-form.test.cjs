const {test} = require('node:test');
const assert = require('node:assert/strict');
const {load} = require('./load-ts.cjs');
const {interviewData, interviewForm, lengthOptions, EMPTY_INTERVIEW} = load('lib/interview-form.ts');

const now = new Date(2026, 11, 29, 9);
const meet = {...EMPTY_INTERVIEW, date: '2027-01-05', time: '10:00', link: 'https://meet.google.com/abc-defg-hij'};

test('a new interview sends its time, link and instructions, and leaves empty boxes out', () => {
  const {data} = interviewData(meet, ' Bring two projects. ', now);
  assert.equal(data.scheduledAt, new Date(2027, 0, 5, 10).toISOString());
  assert.deepEqual([data.durationMinutes, data.type, data.meetingUrl, data.instructions, data.location], [30, 'VIDEO', meet.link, 'Bring two projects.', undefined]);
});

test('it says what is missing before anything is sent', () => {
  const error = change => interviewData({...meet, ...change}, '', now).error;
  assert.match(error({date: ''}), /date and a time/);
  assert.match(error({date: '2026-12-28'}), /in the future/);
  assert.match(error({link: ''}), /https:/);
  assert.match(error({mode: 'VIDEO', link: 'http://example.com/a'}), /https:/);
  assert.match(error({link: 'https://zoom.us/j/1'}), /Other video call/);
  assert.match(error({mode: 'IN_PERSON'}), /where/);
  assert.equal(error({mode: 'VIDEO', link: 'https://zoom.us/j/1'}), undefined);
  assert.equal(error({mode: 'PHONE', link: ''}), undefined);
});

test('a planned interview comes back as it was, and changing it clears what no longer applies', () => {
  const saved = {scheduledAt: new Date(2027, 0, 5, 10).toISOString(), durationMinutes: 40, type: 'TECHNICAL', location: 'https://meet.google.com/abc-defg-hij', meetingUrl: null};
  const before = interviewForm(saved);
  assert.deepEqual(before, {date: '2027-01-05', time: '10:00', mode: 'MEET', link: saved.location, place: '', minutes: '40'});
  assert.equal(interviewData(before, '', now, before).data.type, undefined);
  const moved = interviewData({...before, mode: 'IN_PERSON', place: 'Kochi office'}, '', now, before).data;
  assert.deepEqual([moved.type, moved.location, moved.meetingUrl, moved.instructions], ['IN_PERSON', 'Kochi office', null, null]);
  assert.deepEqual(lengthOptions('40').at(-1), ['40', '40 minutes']);
});
