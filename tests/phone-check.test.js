const assert = require('node:assert/strict'); const test = require('node:test')
const { check } = require('../phone-check.js')
test('Vida: one digit short is refused, full number passes', () => {
  assert.equal(check('61', '488 880 685').ok, true)
  assert.equal(check('61', '0488 880 685').e164, '+61488880685')
  assert.equal(check('61', '48880685').ok, false)
  assert.match(check('61', '48880685').error, /missing or extra digit/)
  assert.equal(check('62', '6148880685').ok, false)
})
test('Indonesia forms', () => {
  assert.equal(check('62', '0857-3988-8885').e164, '+6285739888885')
  assert.equal(check('62', '+62 857 3988 8885').e164, '+6285739888885')
  assert.equal(check('62', '6285739888885').e164, '+6285739888885')
  assert.equal(check('62', '0361 123456').ok, false) // landline
})
test('international typed into the wrong country still works', () => {
  assert.equal(check('62', '+61 412 345 678').e164, '+61412345678')
  assert.equal(check('', '+31 6 1234 5678').e164, '+31612345678')
  assert.equal(check('', '612345678').ok, false)
  assert.equal(check('61', '+61 4888 80685 1').ok, false)
})
test('junk', () => { assert.equal(check('62', '').ok, false); assert.equal(check('62', 'abc').ok, false) })
