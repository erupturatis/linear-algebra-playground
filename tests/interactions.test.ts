import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EditHistory } from '../src/editHistory.ts'
import { examples } from '../src/presets.ts'
import { circleTrace } from '../src/motions.ts'
import {
  chain,
  product,
  dot,
  equalVectorIndices,
  spaces,
  snapPixels,
  norm,
  transpose,
  plotRange,
  tweenMatrix,
  add,
} from '../src/math.ts'
function example(name: string) {
  const item = examples.find((item) => item.name === name)
  assert.ok(item)
  return item
}
test('the initial common plot scale contains every example over a full camera turn', () => {
  for (const { a, x, name } of examples) {
    const cols = transpose(a)
    const radius = plotRange(a, x)
    assert.equal(cols.length, x.length)
    for (const vector of [...a, ...cols, x, product(a, x), ...chain(cols, x)]) {
      assert.ok(norm(vector) < radius, name)
    }
  }
})
test('trace framing contains every image point, including when Ax starts at zero', () => {
  for (const { a, x, name } of examples) {
    if (x.length !== 2) continue
    const radius = plotRange(a, x, true, false, true)
    for (const point of circleTrace(a, x).flat()) assert.ok(norm(point) < radius, name)
  }
})
test('examples expose orthogonality, cancellation and rank loss', () => {
  const { a, x } = example('Orthogonal rows')
  assert.equal(dot(a[0], a[1]), 0)
  assert.deepEqual(product(a, x), [5, 0])
  const same = example('Identical columns')
  assert.deepEqual(equalVectorIndices(transpose(same.a), 0), [0, 1])
  assert.deepEqual(product(same.a, same.x), [0, 0])
  const near = example('Nearly singular')
  assert.equal(spaces(near.a).rank, 2)
  assert.deepEqual(equalVectorIndices(near.a, 0), [0])
  assert.equal(spaces([near.a[0], [1, 1]]).rank, 1)
  assert.deepEqual(equalVectorIndices(example('Repeated rows').a, 1), [0, 1])
  assert.equal(spaces(example('Zero matrix').a).rank, 0)
})
test('example transforms agree with their geometric descriptions', () => {
  const turn = example('120° about the diagonal')
  assert.deepEqual(product(turn.a, [1, 1, 1]), [1, 1, 1])
  assert.deepEqual(product(turn.a, turn.x), [turn.x[2], turn.x[0], turn.x[1]])
  const mirror = example('Mirror across y = x')
  assert.deepEqual(product(mirror.a, mirror.x), [mirror.x[1], mirror.x[0]])
  const shear = example('Area-preserving shear').a
  assert.equal(shear[0][0] * shear[1][1] - shear[0][1] * shear[1][0], 1)
  const diff = example('First differences')
  assert.deepEqual(product(diff.a, add(diff.x, [4, 4, 4])), product(diff.a, diff.x))
})

test('matrix-only framing ignores hidden inputs and basis paths', () => {
  const a = [
    [1, 1, 0],
    [0, 1, 1],
  ]
  const x = [2, 1, -2]
  assert.equal(plotRange(a, x, false), 1.05 * Math.SQRT2)
  assert.ok(plotRange(a, x) > 2 * plotRange(a, x, false))
})
test('stretch and squeeze preserves area', () => {
  const stretch = example('Stretch and squeeze')
  assert.deepEqual(product(stretch.a, stretch.x), [2, 1])
  assert.equal(stretch.a[0][0] * stretch.a[1][1], 1)
})
test('intermediate geometry uses the interpolated matrix', () => {
  const a = example('Identity').a,
    b = example('Quarter turn').a
  assert.deepEqual(tweenMatrix(a, b, 0), a)
  assert.deepEqual(tweenMatrix(a, b, 1), b)
  assert.deepEqual(product(tweenMatrix(a, b, 0.5), [2, 0]), [1, 1])
})

test('a gesture records only one undo and a new gesture branches history', () => {
  const h = new EditHistory<number>()
  h.record(1, true)
  h.record(2, true)
  h.record(3, true)
  h.begin()
  h.record(4, true)
  h.record(5, true)
  assert.equal(h.step(6, false), 4)
  assert.equal(h.step(4, false), 1)
  assert.equal(h.step(1, true), 4)
  h.record(4)
  assert.equal(h.step(7, true), undefined)
  assert.equal(h.step(7, false), 4)
})
test('snap acquisition uses a full pixel band from the first drag event', () => {
  assert.equal(snapPixels(false), 10)
  assert.equal(snapPixels(true), 14)
})
