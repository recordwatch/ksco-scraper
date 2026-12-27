import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillBlankBookingDates } from '../bookingDates.js';

const mk = (n, extra = {}) => ({ bookingNumber: n, status: 'in_custody', bookingDate: '', ...extra });
const run = (rosterRows, logRows, list) => {
  const roster = Object.fromEntries(rosterRows.map(r => [r.bookingNumber, r]));
  const log = logRows;
  return { n: fillBlankBookingDates(roster, log, list), roster, log };
};

test('a blank date is filled from the list, in roster and log, exactly as published', () => {
  const { n, roster, log } = run([mk('1')], [mk('1')], [{ bookingNumber: '1', bookingDate: '05/15/2026' }]);
  assert.equal(n, 1);
  assert.equal(roster['1'].bookingDate, '05/15/2026');
  assert.equal(log[0].bookingDate, '05/15/2026');
});

test('a date we already hold is never changed, even if the list now says something else', () => {
  const { n, roster, log } = run([mk('2', { bookingDate: '05/01/2026' })], [mk('2', { bookingDate: '05/01/2026' })], [{ bookingNumber: '2', bookingDate: '05/09/2026' }]);
  assert.equal(n, 0);
  assert.equal(roster['2'].bookingDate, '05/01/2026');
  assert.equal(log[0].bookingDate, '05/01/2026');
});

test('still blank on the list (empty, spaces, missing): stays blank', () => {
  const { n, roster } = run([mk('3'), mk('4'), mk('5')], [], [
    { bookingNumber: '3', bookingDate: '' }, { bookingNumber: '4', bookingDate: '   ' }, { bookingNumber: '5' }]);
  assert.equal(n, 0);
  assert.deepEqual(['3', '4', '5'].map(k => roster[k].bookingDate), ['', '', '']);
});

test('a released person is not touched, and an unknown booking number is ignored', () => {
  const { n, roster } = run([mk('6', { status: 'released' })], [], [
    { bookingNumber: '6', bookingDate: '06/01/2026' }, { bookingNumber: '999', bookingDate: '06/02/2026' }]);
  assert.equal(n, 0);
  assert.equal(roster['6'].bookingDate, '');
});

test('only the in-custody log entry is filled when the person has an older released booking', () => {
  const old = mk('7', { status: 'released', bookingDate: '' });
  const cur = mk('7');
  const { log } = run([cur], [cur, old], [{ bookingNumber: '7', bookingDate: '07/04/2026' }]);
  assert.equal(log[0].bookingDate, '07/04/2026');
  assert.equal(log[1].bookingDate, '');
});

test('empty population: nothing to do, nothing thrown', () => {
  assert.equal(fillBlankBookingDates({}, [], []), 0);
});

test('a blank log entry gets the date the roster already holds; a dated one is left alone', () => {
  const roster = { 8: mk('8', { bookingDate: '04/23/2026' }), 9: mk('9', { bookingDate: '04/24/2026' }) };
  const log = [mk('8'), mk('9', { bookingDate: '04/20/2026' })];
  assert.equal(fillBlankBookingDates(roster, log, []), 1);
  assert.equal(log[0].bookingDate, '04/23/2026');
  assert.equal(log[1].bookingDate, '04/20/2026');
});
