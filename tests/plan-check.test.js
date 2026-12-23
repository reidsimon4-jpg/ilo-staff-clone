const assert = require('node:assert/strict'); const test = require('node:test')
const { sniff, judge, stepKind, FORMATS } = require('../plan-check.js')
const bytes = (s) => new Uint8Array(Buffer.from(s, 'latin1'))
const ifc = (schema, body) => `ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('${schema}'));\nENDSEC;\nDATA;\n${body}\nENDSEC;`
test('an IFC with walls is accepted, with or without a byte-order mark', () => {
  assert.equal(sniff(bytes('ISO-10303-21;\nHEADER;')), 'step')
  assert.equal(sniff(bytes('\u00ef\u00bb\u00bfISO-10303-21;')), 'step')
  assert.equal(stepKind(ifc('IFC4', "#1=IFCWALL('a');")), 'ifc')
  assert.equal(stepKind(ifc('IFC2X3', "#1= IFCWALLSTANDARDCASE('a');")), 'ifc')
  assert.equal(judge('ifc', 50000).ok, true)
})
test('a STEP part, or an IFC with no walls, says what to send instead', () => {
  assert.equal(stepKind(ifc('AUTOMOTIVE_DESIGN', "#1=IFCWALL('a');")), 'step')
  assert.equal(stepKind(ifc('IFC4', "#1=IFCWALLTYPE('a');")), 'nowalls')
  assert.match(judge('step', 5000).help, /IFC/); assert.match(judge('nowalls', 5000).title, /no walls/)
})
test('size limits still apply and the old formats are unchanged', () => {
  assert.equal(judge('ifc', 9 * 1024 * 1024).ok, false); assert.equal(judge('ifc', 10).ok, false)
  assert.equal(judge('pdf', 5000).ok, true); assert.equal(judge('dwg', 5000).ok, false)
  assert.equal(judge('png', 5000, 1200, 700).ok, true); assert.equal(judge('png', 5000, 300, 200).ok, false)
  assert.match(FORMATS, /IFC/)
})
