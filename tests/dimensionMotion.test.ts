import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dimensionFrame } from '../src/dimensionMotion.ts'
import { product } from '../src/math.ts'
import { projection3D } from '../src/projection.ts'

const flatCam = { angle: 0, tilt: 0, zoom: 1.12 }
const orbit = { angle: 0.48, tilt: 0.34, zoom: 1.15 }
const flat = {
  a: [
    [1, -0.6],
    [0, 1.2],
  ],
  x: [2, 0.6],
  range: 3.5,
  cams: [flatCam, flatCam],
  trace: true,
}
const plane = { ...flat, a: [...flat.a, [-0.8, 0]], range: 4, cams: [flatCam, orbit] }
const solid = {
  a: [
    [1, -0.6, 0],
    [0, 1.2, 0],
    [-0.8, 0, 1],
  ],
  x: [...flat.x, 1],
  range: 3,
  cams: [orbit, orbit],
  trace: false,
}

for (const [label, before, after, side] of [
  ['row', flat, plane, 1],
  ['column', plane, solid, 0],
] as const) {
  test('adding and removing a ' + label + ' follow the same projected path in reverse', () => {
    for (let i = 0; i <= 32; i++) {
      const t = i / 32
      const up = dimensionFrame(before, after, t)
      const down = dimensionFrame(after, before, 1 - t)
      assert.deepEqual(up.a, down.a)
      assert.deepEqual(up.x, down.x)
      assert.deepEqual(up.b, product(up.a, up.x))
      assert.deepEqual(up.cams, down.cams)
      assert.ok(Math.abs(up.range - down.range) < 1e-10)
    }
    const start = dimensionFrame(before, after, 0)
    const cam = start.cams[side]
    const projected = projection3D(cam, cam.zoom * 100, 720).project([1, 1, 0])
    assert.ok(Math.abs(projected[0] - 100 * flatCam.zoom) < 1e-7)
    assert.ok(Math.abs(projected[1] + 100 * flatCam.zoom) < 1e-7)
    assert.deepEqual(dimensionFrame(before, after, 1).a, after.a)
  })
}
test('adding a third input retires both curves together', () => {
  const initial = dimensionFrame(plane, solid, 0)
  assert.equal(initial.path?.[0].opacity, 1)
  assert.equal(initial.path?.[1].opacity, 1)
  assert.deepEqual(initial.path?.[0].points[0], [...plane.x, 0])
  assert.deepEqual(initial.path?.[1].points[0], product(plane.a, plane.x))
  const mid = dimensionFrame(plane, solid, 0.19)
  assert.equal(mid.path?.[0].opacity, 0.5)
  assert.equal(mid.path?.[1].opacity, 0.5)
  assert.equal(dimensionFrame(plane, solid, 0.5).path, undefined)
})
