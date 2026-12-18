import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dot, norm, spaces, sub, unit } from '../src/math.ts'
import { cycle, orbitFrame, orbitImage } from '../recording/orbit-image.ts'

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

test('camera, point and opacity match across the loop, and the trail meets the pen', () => {
  for (const [width, height] of [
    [720, 695],
    [432, 743],
    [960, 540],
  ]) {
    const start = orbitFrame(0, width, height)
    const end = orbitFrame(cycle, width, height)
    assert.ok(norm(sub(start.ink.tip, end.ink.tip)) < 1e-10)
    assert.equal(start.ink.alpha, 0)
    assert.equal(end.ink.alpha, 0)
    for (const k of ['angle', 'tilt'] as const) {
      assert.ok(Math.abs(orbitImage(0)[k] - orbitImage(cycle)[k]) < 1e-10)
    }
    for (let i = 0; i < cycle * 10; i++) {
      const { ink } = orbitFrame(i / 10, width, height)
      assert.deepEqual(ink.tip, ink.strokes[0].points[0])
      assert.ok(ink.strokes[0].points.every(([x, y]) => x > 0 && x < width && y > 0 && y < height))
    }
  }
})
