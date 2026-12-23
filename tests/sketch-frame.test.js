const assert = require('node:assert/strict'); const test = require('node:test')
const F = require('../sketch-frame.js')
const box = (x0, y0, z0, x1, y1, z1, a = 0) => {
  const p = []; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) p.push(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z)
  return { p, i: [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3] }
}
const of = (m, k) => m.filter((s) => s.kind === k)
test('a plain 6 m wall: studs at 600 with both ends, tracks and noggins', () => {
  const m = F.frameWall(box(0, 0, 0, 6, 0.1, 2.7), [])
  assert.equal(of(m, 'stud').length, 11)
  assert.ok(of(m, 'noggin').length >= 1); assert.ok(of(m, 'track').length >= 2); assert.equal(of(m, 'jamb').length, 0)
  for (const s of of(m, 'stud')) assert.ok(Math.abs(s.b[2] - 2.7) < 1e-6 && Math.abs(s.a[2]) < 1e-6)
})
test('no member crosses a window or door', () => {
  for (const o of [box(2, -1, 0.9, 3.5, 1, 2.1), box(2, -1, 0, 2.9, 1, 2.1)]) {
    const m = F.frameWall(box(0, 0, 0, 6, 0.1, 2.7), [o]), b = F.planBox(o)
    const [x0, x1, z0, z1] = [Math.min(...o.p.filter((_, i) => i % 3 === 0)), Math.max(...o.p.filter((_, i) => i % 3 === 0)), b.z0, b.z1]
    for (const s of m) for (let t = 0; t <= 1; t += 0.05) {
      const x = s.a[0] + (s.b[0] - s.a[0]) * t, z = s.a[2] + (s.b[2] - s.a[2]) * t
      assert.ok(!(x > x0 + 0.01 && x < x1 - 0.01 && z > z0 + 0.01 && z < z1 - 0.01), s.kind + ' at ' + x + ',' + z)
    }
    assert.equal(of(m, 'jamb').length, 2); assert.equal(of(m, 'lintel').length, 1); assert.equal(of(m, 'sill').length, z0 > 0.1 ? 1 : 0)
  }
})
test('a wall at 30 degrees frames the same as a straight one', () => {
  const a = F.frameWall(box(0, 0, 0, 6, 0.1, 2.7), []), b = F.frameWall(box(0, 0, 0, 6, 0.1, 2.7, Math.PI / 6), [])
  assert.equal(a.length, b.length)
})
test('gable roof: two slopes make trusses that peak at the ridge and share a level bottom chord', () => {
  const slope = (y0, y1, z0, z1) => ({ p: [0, y0, z0, 10, y0, z0, 10, y1, z1, 0, y1, z1], i: [0, 1, 2, 0, 2, 3] })
  const m = F.trusses(F.join([slope(0, 4, 3, 5), slope(8, 4, 3, 5)]), 'roof', 0), zs = m.flatMap((s) => [s.a[2], s.b[2]])
  assert.ok(Math.abs(Math.max(...zs) - 5) < 0.02); assert.ok(Math.min(...zs) > 2.99)
})
test('the ground slab is not framed, an upper floor is, and solids are well formed', () => {
  const walls = [{ mesh: box(0, 0, 0, 6, 0.1, 2.7), openings: [] }]
  const g = F.sketch({ walls, floors: [box(0, 0, -0.1, 6, 5, 0)], roofs: [] }), u = F.sketch({ walls, floors: [box(0, 0, 2.7, 6, 5, 2.85)], roofs: [] })
  assert.equal(g.members.filter((s) => s.kind.startsWith('floor')).length, 0); assert.ok(u.members.filter((s) => s.kind.startsWith('floor')).length > 20)
  const s = F.solids(u.members); assert.equal(s.p.length, u.members.length * 24); assert.ok(s.p.every(Number.isFinite)); assert.ok(Math.max(...s.i) < s.p.length / 3)
})
test('odd input does not throw', () => { assert.deepEqual(F.sketch({ walls: [], floors: [], roofs: [] }).members, []) })
