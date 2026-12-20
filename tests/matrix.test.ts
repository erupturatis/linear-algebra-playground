import { examples } from '../src/presets.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  add,
  axis,
  chain,
  changedCoordinates,
  resizeEntries,
  dot,
  foot,
  freeDrag3D,
  norm,
  product,
  project,
  range,
  replaceVector,
  scale,
  screenSnap,
  snap,
  spaces,
  sub,
  transpose,
  unit,
  zero,
  type Matrix,
  type Vec,
} from '../src/math.ts'

const close = (v: Vec, w: Vec) => assert.ok(norm(sub(v, w)) < 1e-10, v + ' vs ' + w)
const a = [
  [1, 1, 0],
  [0, 1, 1],
]
const x = [2, 1, -1]
function check(matrix: Matrix, rank: number) {
  const result = spaces(matrix)
  assert.equal(result.rank, rank)
  for (const [j, side] of result.sides.entries()) {
    const data = j ? transpose(matrix) : matrix
    const basis = side.basis.concat(side.complement)
    assert.equal(basis.length, data[0].length)
    for (const v of data) close(project(v, side.basis), v)
    for (const [i, v] of basis.entries()) {
      close(product(basis, v), axis(v.length, i))
    }
    const input = range(data[0].length).map((k) => 1 - 2 * k)
    for (const v of side.complement) close(product(data, add(v, input)), product(data, input))
    close(chain(transpose(data), input).at(-1)!, product(data, input))
  }
}

for (const m of [1, 2, 3])
  for (const n of [1, 2, 3])
    test(m + ' by ' + n + ' at every possible rank', () => {
      for (let rank = 0; rank <= Math.min(m, n); rank++) {
        // The top-left Vandermonde block gives rank independent directions.
        const rows = range(m).map((i) => range(n).map((j) => (j < rank ? (i + 1) ** j : 0)))
        check(rows, rank)
        check(
          rows.map((r) => r.map((v, k) => v + 2 * r[(k + 1) % n])),
          rank,
        )
      }
    })
test('dragging a column changes exactly the corresponding entries in each row', () => {
  const edited = replaceVector(a, 1, 1, [3, 4])
  assert.deepEqual(edited, [
    [1, 3, 0],
    [0, 4, 1],
  ])
  assert.deepEqual(a, [
    [1, 1, 0],
    [0, 1, 1],
  ])
})
test('rank falls only at the end of the drag', () => {
  for (const t of [0, 0.5, 0.99999999999, 1]) {
    const matrix = replaceVector(a, 0, 1, [t, 1, 1 - t])
    close(product(matrix, x), [3, 3 * t])
    check(matrix, t === 1 ? 1 : 2)
  }
})
test('on-screen alignment snaps to an exact line even when depth differs', () => {
  const hit = screenSnap([1.98, 2.01, 1], [a[0]], (v) => [v[0] * 100, v[1] * 100], 10)
  assert.deepEqual(hit?.value, [2, 2, 0])
  const collapsed = replaceVector(a, 0, 1, hit!.value)
  check(collapsed, 1)
  close(product(collapsed, x), [3, 6])
  close(foot(x, collapsed[0]), foot(x, collapsed[1]))
  close(product(collapsed, [2, 1, 9]), [3, 6])
})
test('signed projection gives each dot product, including negative values and zero', () => {
  for (const row of [
    [-2, -2, 0],
    [1, 1, 0],
    [0, 0, 0],
    [0, 1, 1],
  ]) {
    const p = foot(x, row)
    close([dot(p, unit(row)) * norm(row)], [dot(x, row)])
    close([dot(sub(x, p), row)], [0])
  }
  close(foot(x, zero(3)), zero(3))
})
test('snapping respects axis locks, the bypass and noninteger alignment', () => {
  assert.equal(snap([0.86, 1.71], [[1, 2]], 0.04).label, 'Parallel')
  assert.equal(snap([0.86, 1.71], [[1, 2]], 0).label, '')
  assert.equal(snap([0.86, 1.71], [[1, 2]], 0.04, 1).value[0], 0.86)
  assert.equal(snap([0.005, 0], [], 0.04).label, 'Origin')
  const rows = [
    [1, 2, 0],
    [1, 0, 2],
  ]
  const hit = snap([0.9, 0.61, 1.2], rows, 0.04)
  assert.equal(hit.label, 'In plane')
  check([...rows, hit.value], 2)
})
test('rank is relative to scale', () => {
  for (const k of [1e-9, 1, 1e9]) {
    assert.equal(spaces(a.map((v) => scale(v, k))).rank, 2)
    assert.equal(spaces([scale(a[0], k), scale(a[0], -2 * k)]).rank, 1)
  }
})

test('axis handles snap to visible ticks without changing fractional coordinates', () => {
  close(snap([0.31, 1.495, -0.12], [], 0.06, 1, 0.5).value, [0.31, 1.5, -0.12])
  close(snap([0.31, 1.495, -0.12], [], 0, 1, 0.5).value, [0.31, 1.495, -0.12])
  close(snap([0.506, 1.5012], [], 0.06, -1, 0.5).value, [0.5, 1.5])
})
const screen = (v: Vec) => [100 * v[0], 100 * v[1]]
test('3D alignment applies equally at near and far depths', () => {
  for (const z of [1, 0.01]) {
    const hit = freeDrag3D([1.98, 2.01, z], [a[0]], screen, 100)
    assert.equal(hit.label, 'Parallel')
    close(hit.value, [2, 2, 0])
  }
})
test('3D handles reach between ticks and only change one coordinate', () => {
  const rows = [
    [1, 0, 1],
    [0, 1, 1],
  ]
  const hit = snap([0.24, 0.52, 0.79], rows, 0.05, 2)
  assert.equal(hit.label, 'In plane')
  close(hit.value, [0.24, 0.52, 0.76])
  check([...rows, hit.value], 2)
  const parallel = snap([0.24, 0.48, 0.74], [[1, 2, 3]], 0.05, 2)
  assert.equal(parallel.label, 'Parallel')
  close(parallel.value, [0.24, 0.48, 0.72])
  const perp = snap([0.24, 0.48, -0.75], [[1, 1, 1]], 0.05, 2)
  assert.equal(perp.label, 'Perpendicular')
  close(perp.value, [0.24, 0.48, -0.72])
})
test('only the held screen line gets extra release tolerance', () => {
  const row = [1, 1, 0]
  const pointer = [1, 1.17, 0]
  assert.equal(screenSnap(pointer, [row], screen, 10), null)
  assert.equal(screenSnap(pointer, [row], screen, 10, undefined, undefined, row)?.label, 'Parallel')
  assert.equal(screenSnap(pointer, [row], screen, 10, undefined, undefined, [0, 1, 0]), null)
})
test('overlapping screen lines favor closer depth and ignore nearly end-on vectors', () => {
  const r = [1, 1, 1]
  close(screenSnap([-1, -1, -1], [a[0], r], screen, 8)!.value, [-1, -1, -1])
  assert.equal(screenSnap([1, 1, 0], [[1, 1, 100]], screen, 8), null)
  assert.equal(screenSnap([0.02, 1.1, 2], [], screen, 8)?.label, 'Axis')
})

test('the opposite plot highlights exactly the vectors changed by each drag', () => {
  for (const [side, index, value] of [
    [0, 0, [1, 1.5, 0]],
    [0, 1, [3, 0, 2]],
    [1, 1, [0, 1]],
    [1, 2, [0, 1]],
  ] as const) {
    const from = side ? transpose(a) : a
    const to = replaceVector(a, side, index, [...value])
    const before = side ? a : transpose(a)
    const after = side ? to : transpose(to)
    const changed = before.flatMap((v, i) => (norm(sub(v, after[i])) ? [i] : []))
    assert.deepEqual(changedCoordinates(from[index], [...value]), changed)
  }
})
test('row and column steppers preserve hidden entries while keeping visible edits', () => {
  const small = resizeEntries(a, x, 1, 1)
  const resized = resizeEntries([[5]], [9], 2, 3, small.stored)
  assert.deepEqual(resized.a, [
    [5, 1, 0],
    [0, 1, 1],
  ])
  assert.deepEqual(resized.x, [9, 1, -1])
})
test('projection examples drop x perpendicularly onto a line and a plane', () => {
  const projections = examples.filter((item) => item.layer === 'projection')
  assert.deepEqual(
    projections.map((item) => item.a.length),
    [2, 3],
  )
  for (const { a, x } of projections) {
    check(a, x.length - 1)
    const { basis, complement } = spaces(a).sides[0]
    for (const v of [...basis, ...complement, x]) {
      const y = product(a, v)
      close(y, project(v, basis))
      close(product(a, y), y)
      close(product(a, add(v, complement[0])), y)
    }
    assert.ok(norm(sub(x, product(a, x))) > 0.1)
  }
})
test('example transforms agree with their geometric descriptions', () => {
  const [p, planeProjection, r, line, plane] = [
    'Project onto a line',
    'Project onto a plane',
    'Quarter turn',
    'Collapse to a line',
    'A plane in 3D',
  ].map((name) => examples.find((item) => item.name === name)!)
  for (const { a, x } of examples) assert.equal(a[0].length, x.length)
  close(product(p.a, p.x), [2, 1])
  close(product(planeProjection.a, planeProjection.x), [1.5, 0, -1.5])
  close(product(r.a, r.x), [-1, 2])
  check(line.a, 1)
  close(product(line.a, line.x), [3, 6])
  check(plane.a, 2)
  close(product(plane.a, plane.x), [2, -1, 1])
})

test('planar drags allow precise alignment without snapping to a different plane', () => {
  const others = [
    [1, 0, 1],
    [0, 1, 1],
  ]
  const normal = unit([1, 1, -1])
  const drag = (v: number[]) => freeDrag3D(v, others, screen, 100, 10, undefined, normal)
  const aligned = drag([1.51, 0.03, 1.54])
  assert.equal(aligned.label, 'Parallel')
  close(aligned.value, [1.5, 0, 1.5])
  const perpendicular = drag([1, -1.98, -0.98])
  assert.equal(perpendicular.label, 'Perpendicular')
  assert.ok(Math.abs(dot(perpendicular.value, others[0])) < 1e-10)
  const offAxis = freeDrag3D(
    [0.02, 1.2, 1.22],
    [
      [1, 1, 2],
      [-1, 1, 0],
    ],
    screen,
    100,
    10,
    undefined,
    normal,
  )
  assert.notEqual(offAxis.label, 'Axis')
  assert.ok(Math.abs(dot(offAxis.value, normal)) < 1e-10)
})

test('2D handles can hit exact lines between ticks while preserving the other coordinate', () => {
  const x = snap([0.85, 1.71], [[1, 2]], 0.04, 0)
  assert.equal(x.label, 'Parallel')
  assert.equal(x.value[1], 1.71)
  check([[1, 2], x.value], 1)
  const y = snap([1.37, -0.69], [[1, 2]], 0.04, 1)
  assert.equal(y.label, 'Perpendicular')
  assert.equal(y.value[0], 1.37)
  assert.equal(dot(y.value, [1, 2]), 0)
  assert.deepEqual(snap([0.85, 1.71], [[1, 2]], 0, 0).value, [0.85, 1.71])
  assert.deepEqual(snap([0.85, 1.71], [[0, 0]], 0.04, 0).value, [0.85, 1.71])
})

test('in 2D the closest line can beat a nearby grid point without breaking exact grid hits', () => {
  const hit = snap([1.02, 0.986], [[1.02, 0.985]], 0.08)
  assert.equal(hit.label, 'Parallel')
  check([[1.02, 0.985], hit.value], 1)
  assert.deepEqual(snap([0.98, 1.99], [[1, 2]], 0.08).value, [1, 2])
  assert.deepEqual(snap([0.51, 1.49], [], 0.06, 0, 0.5).value, [0.5, 1.49])
})
