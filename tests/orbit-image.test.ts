import { examples } from '../src/presets.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { product, dot, norm, spaces, sub, unit } from '../src/math.ts'
import { cycle, circleTrace, orbitImage, motionAt } from '../src/motions.ts'

test('the drawn circle loses one dimension inside a fixed plane and reopens', () => {
  const normal = unit([1, 1, -1])
  for (let frame = 0; frame <= cycle * 60; frame++) {
    const t = frame / 60
    const { matrix, point, theta } = orbitImage(t)
    const p = point(theta)
    assert.ok(Math.abs(dot(normal, p)) < 1e-12)
    assert.ok(norm(p) <= 1 + 1e-12)
    if (t >= 5.7 && t <= 7.7) {
      assert.equal(spaces(matrix).rank, 1)
      assert.ok(Math.abs(p[1]) < 1e-12)
    } else if (t <= 3.1 || t >= 10.4) {
      assert.equal(spaces(matrix).rank, 2)
      assert.ok(Math.abs(norm(p) - 1) < 1e-12)
    }
  }
})

test('the trace starts at the input, follows Ax and closes across the loop', () => {
  for (const k of ['angle', 'tilt'] as const) {
    assert.ok(Math.abs(orbitImage(0)[k] - orbitImage(cycle)[k]) < 1e-10)
  }
  for (const name of ['orbit-image', 'circle', 'dots', 'shear'] as const) {
    for (let i = 0; i < 90; i++) {
      const frame = motionAt(name, i / 10)
      const a = frame.a ?? examples.find((e) => e.name === frame.example)!.a
      const [xs, ys] = circleTrace(a, frame.x!)
      assert.deepEqual(xs[0], frame.x)
      assert.ok(norm(sub(ys[0], ys.at(-1)!)) < 1e-10)
      xs.forEach((v, j) => assert.deepEqual(ys[j], product(a, v)))
    }
  }
})
