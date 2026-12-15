const test = require('node:test');
const assert = require('node:assert/strict');
const { highestOrderNumberSequence } = require('../src/utils/orderNumberSequence');

test('finds the highest numeric sequence among imported and existing order numbers', () => {
  assert.equal(highestOrderNumberSequence(['0012', 'legacy-99', '15', null]), 15);
});

test('ignores values that cannot safely be used as a counter sequence', () => {
  assert.equal(highestOrderNumberSequence(['', '-1', '1.5', '9007199254740992']), 0);
});

test('keeps an existing counter ahead of lower imported numbers', () => {
  assert.equal(highestOrderNumberSequence([250, '00042', 18]), 250);
});
