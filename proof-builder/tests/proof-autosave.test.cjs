const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const { createSaveQueue } = load('lib/proof-autosave.ts');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
/** A save that stays open until the test settles it. */
function slowSave() {
  const calls = [];
  const save = value => new Promise((resolve, reject) => calls.push({ value, resolve, reject }));
  return { save, calls };
}

test('several quick changes make one save, with the last value', async () => {
  const saved = [];
  const queue = createSaveQueue({ delay: 10, save: async value => { saved.push(value); }, onState() {} });
  queue.change('a'); queue.change('ab'); queue.change('abc');
  await wait(40);
  assert.deepEqual(saved, ['abc']);
});

test('typing during a save is saved next: never two at once, and never lost', async () => {
  const { save, calls } = slowSave(), states = [];
  const queue = createSaveQueue({ delay: 5, save, onState: state => states.push(state) });
  queue.change('first');
  await wait(15);
  queue.change('second'); queue.change('third');
  await wait(15);
  assert.equal(calls.length, 1, 'the second save waits for the first');
  calls[0].resolve();
  await wait(15);
  assert.deepEqual(calls.map(call => call.value), ['first', 'third']);
  assert.notEqual(states.at(-1), 'saved', 'not "saved" while newer text is on its way');
  calls[1].resolve();
  await wait(5);
  assert.equal(states.at(-1), 'saved');
});

test('a failed save says so, keeps the work, and the next change tries again', async () => {
  const states = [], saved = [];
  let fail = true;
  const queue = createSaveQueue({ delay: 5, save: async value => { if (fail) throw new Error('offline'); saved.push(value); }, onState: (state, error) => states.push(error ? `${state}: ${error.message}` : state) });
  queue.change('draft');
  await wait(20);
  assert.equal(states.at(-1), 'failed: offline');
  fail = false;
  queue.change('draft 2');
  await wait(20);
  assert.deepEqual(saved, ['draft 2']);
  assert.equal(states.at(-1), 'saved');
});

test('flush saves now, waits for a save already running, and reports a failure', async () => {
  const { save, calls } = slowSave();
  const queue = createSaveQueue({ delay: 10_000, save, onState() {} });
  queue.change('now');
  let done = false;
  const flushed = queue.flush().then(() => { done = true; });
  await wait(5);
  assert.deepEqual(calls.map(call => call.value), ['now']);
  queue.change('newer');
  calls[0].resolve();
  await wait(5);
  assert.equal(done, false, 'the newer change is part of the same flush');
  calls[1].resolve();
  await flushed;
  queue.change('again');
  const failing = queue.flush();
  await wait(5);
  calls[2].reject(new Error('offline'));
  await assert.rejects(failing, /offline/);
});

test('flush with nothing to save does nothing, and nothing is saved after dispose', async () => {
  const saved = [];
  const queue = createSaveQueue({ delay: 5, save: async value => { saved.push(value); }, onState() {} });
  await queue.flush();
  queue.change('late');
  queue.dispose();
  await wait(20);
  assert.deepEqual(saved, []);
});
