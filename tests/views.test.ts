import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eigenLines, eigenvalue, snapEigen } from '../src/eigen.ts'
import {
  parseEntry,
  fractionLabel,
  eye,
  norm,
  product,
  scale,
  spaces,
  sub,
  type Matrix,
} from '../src/math.ts'
import { diagramSpaces, generators, defaultPlot, sceneView, subjectOf, subjects } from '../src/views.ts'
import { readShare, shareHash } from '../src/share.ts'
import { frameState } from '../src/lessons.ts'
import { examples } from '../src/presets.ts'
import { projection3D, homeView } from '../src/projection.ts'

test('only real, isolated eigendirections are drawn', () => {
  const values = (a: Matrix) =>
    eigenLines(a)
      .map((v) => {
        const value = eigenvalue(v, product(a, v), a)
        assert.notEqual(value, null)
        return Number(value!.toFixed(7))
      })
      .sort((a, b) => a - b)
  assert.deepEqual(
    values([
      [0, -1],
      [1, 0],
    ]),
    [],
  )
  assert.deepEqual(
    values([
      [0, 1],
      [1, 0],
    ]),
    [-1, 1],
  )
  assert.deepEqual(
    values([
      [1, 2],
      [0, 1],
    ]),
    [1],
  )
  assert.deepEqual(values(eye(2)), [])
  assert.deepEqual(values(eye(3)), [])
  assert.deepEqual(
    values([
      [0, 0],
      [0, 0],
    ]),
    [],
  )
  assert.deepEqual(
    values([
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ]),
    [1],
  )
  assert.deepEqual(
    values([
      [2, 1, 2],
      [0, -3, 1],
      [0, 0, 1],
    ]),
    [-3, 1, 2],
  )
  assert.deepEqual(
    values([
      [2, 0, 0],
      [0, 2, 0],
      [0, 0, 1],
    ]),
    [1],
  )
  assert.deepEqual(
    values([
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 1],
    ]),
    [1],
  )
  assert.deepEqual(
    values([
      [1, 2],
      [3, 4],
      [1, 0],
    ]),
    [],
  )
  assert.equal(eigenvalue([0, 0], [0, 0], eye(2)), null)
  assert.equal(
    eigenvalue(
      [1, 1],
      [0, 0],
      [
        [0, 0],
        [0, 0],
      ],
    ),
    0,
  )
})
test('eigenline snaps use screen distance, preserve direction and respect perspective', () => {
  const lines = eigenLines([
    [0, 1],
    [1, 0],
  ])
  const delta = (v: number[]) => scale(v, 100)
  assert.equal(snapEigen([1, 1.3], lines, delta, 10), null)
  assert.equal(snapEigen([0, 0], lines, delta, 10), null)
  const [x, y] = snapEigen([1, -1.05], lines, delta, 10)!
  assert.ok(Math.abs(x + y) < 1e-12 && x > 1)
  const cam = projection3D(homeView, 75, 720)
  const diagonal = eigenLines([
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
  ])
  const p = [-2, -2, -2]
  assert.ok(norm(sub(snapEigen(p, diagonal, cam.project, 10, cam.rayParameter)!, p)) < 1e-10)
})
test('coincident spaces draw once and only orthogonal projectors get a perpendicular guide', () => {
  const joint = (a: Matrix) => sceneView('transform', 'Joint', a, spaces(a).sides)
  const projection = joint(examples.find((e) => e.name === 'Project onto a plane')!.a)
  assert.equal(projection.joint?.columnBasis, null)
  assert.equal(projection.projection, true)
  assert.equal(projection.joint?.eigen.length, 1)
  const oblique = joint([
    [1, 1],
    [0, 0],
  ])
  assert.equal(oblique.projection, false)
  assert.equal(oblique.joint?.columnBasis?.length, 1)
  assert.equal(oblique.joint?.leftNull?.length, 1)
  assert.equal(oblique.joint?.crossed, false)
  assert.equal(projection.joint?.leftNull, null)
  assert.equal(
    joint([
      [0, 1],
      [0, 0],
    ]).joint?.crossed,
    true,
  )
})
test('only orthogonal maps merge the two circles, even when x happens to equal Ax', () => {
  const coincident = (a: Matrix) => sceneView('circle', 'Joint', a, spaces(a).sides).joint?.sameCircle
  assert.ok(
    coincident([
      [0, -1],
      [1, 0],
    ]),
  )
  assert.ok(
    coincident([
      [0, 1],
      [1, 0],
    ]),
  )
  assert.equal(
    coincident([
      [1, 1],
      [0, 1],
    ]),
    false,
  )
  assert.equal(
    coincident([
      [1, 0],
      [0, 0],
    ]),
    false,
  )
})
test('sharing preserves each focus and forbids mixed dimensions in Joint', () => {
  for (const name of Object.keys(subjects)) {
    const source = frameState({
      example: 'Quarter turn',
      mode: name === 'circle' ? 'transform' : (name as 'dots' | 'basis' | 'matrix' | 'transform'),
      trace: name === 'circle',
      plot: 'Joint',
    })
    const restored = readShare(shareHash(source))!
    assert.equal(subjectOf(restored), name)
    assert.equal(restored.plot, 'Joint')
    assert.deepEqual(restored.x, source.x)
  }
  const rect = frameState({ example: 'A plane in 3D', mode: 'transform', plot: 'Joint' })
  assert.equal(readShare(shareHash(rect)), null)
  assert.equal(defaultPlot('transform', rect.a), 'Both')
  assert.equal(defaultPlot('transform', eye(3)), 'Joint')
})

test('the same constraints follow the matrix in both layouts, even at full rectangular rank', () => {
  const visible = (a: Matrix, side: number, joint = false) =>
    diagramSpaces('transform', joint ? 'Joint' : 'Both', side, spaces(a).sides).visible
  const injective = [
    [1, 0],
    [0, 1],
    [1, 1],
  ]
  const onto = [
    [1, 0, 1],
    [0, 1, 1],
  ]
  assert.deepEqual(visible(injective, 0), [false, false])
  assert.deepEqual(visible(injective, 1), [true, false])
  assert.deepEqual(visible(onto, 0), [false, true])
  assert.deepEqual(visible(onto, 1), [false, false])
  assert.deepEqual(visible(eye(3), 0, true), [false, false])
  const a = [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ]
  const joint = diagramSpaces('transform', 'Joint', 0, spaces(a).sides)
  assert.deepEqual(joint.basis, spaces(a).sides[1].basis)
  assert.deepEqual(joint.complement, spaces(a).sides[0].complement)
  assert.deepEqual(joint.visible, [true, true])
  assert.deepEqual(visible(a, 0), [false, true])
  assert.deepEqual(visible(a, 1), [true, false])
  assert.equal(
    diagramSpaces(
      'transform',
      'Joint',
      0,
      spaces([
        [0, 1],
        [0, 0],
      ]).sides,
    ).merged,
    true,
  )
  for (const name of ['dots', 'basis'] as const)
    assert.deepEqual(diagramSpaces(name, 'Joint', 0, spaces(a).sides).visible, [false, false])
  assert.deepEqual(generators('transform'), { rows: false, columns: false })
  assert.deepEqual(generators('circle'), { rows: false, columns: false })
  assert.deepEqual(generators('dots'), { rows: true, columns: false })
  assert.deepEqual(generators('basis'), { rows: false, columns: true })
})
test('typed fractions reproduce the example while rounded decimals stay distinct', () => {
  for (const raw of ['', '1/0', '3/', '/2', '1/2/3', '1/Infinity', '1e12', '2+2'])
    assert.equal(parseEntry(raw), null)
  assert.equal(parseEntry('−1 / 6'), -1 / 6)
  assert.equal(parseEntry('1,5'), 1.5)
  assert.equal(parseEntry('1e-3'), 0.001)
  const a = examples.find((e) => e.name === 'Project onto a plane')!.a
  const restored = a.map((row) => row.map((v) => parseEntry(fractionLabel(v)!)!))
  assert.deepEqual(restored, a)
  assert.equal(sceneView('transform', 'Joint', restored, spaces(restored).sides).projection, true)
  const rounded = a.map((row) => row.map((v) => Number(v.toPrecision(4))))
  assert.equal(sceneView('transform', 'Joint', rounded, spaces(rounded).sides).projection, false)
  assert.deepEqual(diagramSpaces('transform', 'Joint', 0, spaces(rounded).sides).visible, [true, true])
})
