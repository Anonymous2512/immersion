import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchName, parseDob } from '../src/lib/identity.ts'

test('dates of birth: Excel serials, # separators and other common formats', () => {
  assert.equal(parseDob(33852), '1992-09-05')
  assert.equal(parseDob(33852.75), '1992-09-05')
  assert.equal(parseDob('33852'), '1992-09-05')
  assert.equal(parseDob(33852 - 1462, true), '1992-09-05')
  assert.equal(parseDob(new Date('1992-09-05T00:00:00Z')), '1992-09-05')
  for (const value of ['05#09#1992', '5/9/1992', '05-09-1992', '05091992', '1992-09-05', '5 Sep 1992', ' 05.09.1992 ']) assert.equal(parseDob(value), '1992-09-05', value)
  assert.equal(parseDob('28#12#1984'), '1984-12-28')
})

test('dates of birth: rejects what is not a real past date', () => {
  for (const value of ['31#02#1990', '12#28#1984', 'n/a', '', null, undefined, 0, 1e12, '05#09#92', '01/01/2099']) assert.equal(parseDob(value), null, String(value))
})

test('names: forgiving about case, dots, order, initials and missing surnames', () => {
  assert.equal(matchName('ravi  kumar', 'RAVI KUMAR'), 2)
  assert.equal(matchName('Ravikumar S', 'RAVI KUMAR.S'), 2)
  for (const typed of ['Ravi', 'Kumar Ravi', 'Ravi K', 'Ravi Kumar Sharma']) assert.equal(matchName(typed, 'RAVI KUMAR S'), 1, typed)
})

test('names: rejects other people and bare initials', () => {
  for (const typed of ['R', 'R K', 'Ra', 'Anil', 'Ravi Mehta', '', '123']) assert.equal(matchName(typed, 'RAVI KUMAR S'), 0, typed)
})
