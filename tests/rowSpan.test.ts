import { test } from 'node:test'
import assert from 'node:assert/strict'
import { add, cameraAxes, chain, transpose, dot, norm, scale, sub, unit } from '../src/math.ts'
import {
  collapseAt,
  collapseDuration,
  rowsReady,
  actionAt,
  actionDuration,
  actionIntroAt,
  actionIntroDuration,
  actionRows,
  duration,
  rows,
  rowSpanAt,
  rowRange,
} from '../src/rowSpan.ts'
import { spanPatch, coveredFraction, projection3D } from '../src/projection.ts'

test('the two tips collapse together onto opposite rays without leaving the plane', () => {
  const ranks: number[] = []
  const {
    vectors: [first],
    complement: [normal],
  } = collapseAt(rowsReady)
  let previousHeight = Infinity
  for (let frame = 0; frame <= collapseDuration * 60; frame++) {
    const t = frame / 60
    const { rank, vectors, lengths, plane } = collapseAt(t)
    if (ranks.at(-1) !== rank) ranks.push(rank)
    for (const v of vectors) assert.ok(Math.abs(dot(v, normal)) < 1e-10)
    if (lengths[2] > 0) assert.equal(lengths[0], 1)
    if (t < rowsReady) continue
    const [a, b, c] = vectors
    assert.deepEqual(a, first)
    assert.deepEqual(c, add(a, b))
    assert.ok(plane <= previousHeight)
    previousHeight = plane
    assert.equal(rank, plane > 0 ? 2 : 1)
    const patch = spanPatch(vectors, rank)!
    const height = norm(sub(patch.corners[0], patch.corners.at(-1)!))
    if (rank === 2) assert.ok(Math.abs(height - 2 * norm(sub(c, scale(a, 0.5)))) < 1e-9)
  }
  assert.deepEqual(ranks, [1, 2, 1])
  const [, second, third] = collapseAt(collapseDuration).vectors
  assert.equal(norm(sub(second, scale(first, -0.5))), 0)
  assert.equal(norm(sub(third, scale(first, 0.5))), 0)
})

test('the third row is the sum of the first two without changing the span', () => {
  assert.deepEqual(rows[2], add(rows[0], rows[1]))
  const ranks = new Set<number>()
  for (let f = 0; f <= duration * 60; f++) {
    const state = rowSpanAt(f / 60)
    ranks.add(state.rank)
    if (state.plane > 0) {
      assert.equal(state.rank, 2)
      const normal = state.complement[0]
      for (const row of rows) assert.ok(Math.abs(dot(normal, row)) < 1e-10)
    }
  }
  assert.deepEqual([...ranks], [0, 1, 2])
  assert.deepEqual(rowSpanAt(duration).vectors, rows)
})

test('the panel unfolds from the first line without stretching grid cells', () => {
  const state = rowSpanAt(duration)
  const camera = projection3D(state.camera, (720 * 0.395) / rowRange, 720)
  const full = camera.panel(state.basis)
  const folded = camera.panel(state.basis, 0)
  const half = camera.panel(state.basis, 0.5)
  assert.ok(Math.abs(dot(unit(rows[0]), full.u)) > 1 - 1e-10)
  assert.equal(half.grid.length, 16)
  assert.deepEqual(folded.corners[0], folded.corners[3])
  assert.deepEqual(folded.corners[1], folded.corners[2])
  assert.ok(norm(sub(folded.corners[0], camera.project(scale(full.u, -camera.halfEdge)))) < 1e-10)
  assert.deepEqual(camera.panel(state.basis, 1), full)
})

test('both plots give the same result throughout the lesson', () => {
  const ranks = []
  for (let frame = 0; frame <= actionDuration * 60; frame++) {
    const t = frame / 60
    const state = actionAt(t)
    assert.deepEqual(state.columns, transpose(state.vectors))
    const rowDots = state.vectors.map((row) => dot(row, state.x))
    assert.deepEqual(state.b, rowDots)
    const sum = chain(state.columns, state.x).at(-1)!
    assert.ok(norm(sub(sum, rowDots)) < 1e-10)
    if (t <= actionIntroDuration) assert.deepEqual(state.vectors, actionIntroAt(t).vectors)
    if (t >= actionIntroDuration) {
      if (ranks.at(-1) !== state.rank) ranks.push(state.rank)
      assert.deepEqual(state.vectors.slice(0, 2), actionRows.slice(0, 2))
      assert.deepEqual(state.vectors[2].slice(1), actionRows[2].slice(1))
      assert.equal(state.rank, state.vectors[2][0] === 1 ? 2 : 3)
      assert.equal(state.basis.length, state.rank)
      assert.equal(state.columnSpace.basis.length, state.rank)
    }
  }
  assert.deepEqual(ranks, [2, 3, 2])
  assert.deepEqual(actionAt(17).b, [5, -1, 4])
  assert.deepEqual(actionAt(24).steps, [1, 1, 1])
  assert.deepEqual(actionAt(28.5).b, [5, -1, 0])
  assert.deepEqual(actionAt(actionDuration).vectors, actionRows)
  assert.deepEqual(actionAt(actionDuration).b, [5, -1, 4])
})

test('the rows ease in with the camera fixed at (1,1,1) and the upper edge receding', () => {
  assert.deepEqual(rowSpanAt(0.4).lengths.map(Boolean), [true, false, false])
  assert.deepEqual(rowSpanAt(1.3).lengths.map(Boolean), [true, true, false])
  assert.deepEqual(rowSpanAt(1.7).lengths.map(Boolean), [true, true, false])
  assert.deepEqual(rowSpanAt(2.7).vectors, rows)
  const { corners } = spanPatch(rows, 2)!
  for (let frame = 0; frame <= 60 * duration; frame++) {
    const { camera } = rowSpanAt(frame / 60)
    assert.deepEqual(camera, rowSpanAt(0).camera)
    const [, down, eye] = cameraAxes(3, camera)
    assert.ok(norm(sub(eye, unit([1, 1, 1]))) < 1e-12)
    for (const p of corners) {
      // Above the origin in the image means farther from the eye.
      assert.ok(dot(p, down) * dot(p, eye) > 0)
    }
  }
})

test('the line follows its tip and the rectangle tracks the outermost tips throughout the shot', () => {
  const cornerCounts = new Set<number>()
  for (let f = 0; f <= duration * 60; f++) {
    const { vectors, rank, camera } = rowSpanAt(f / 60)
    const patch = spanPatch(vectors, rank, rowRange / (camera.zoom * 9))
    if (rank === 0) {
      assert.equal(patch, null)
      continue
    }
    assert.ok(patch)
    const view = projection3D(camera, (720 * 0.395 * camera.zoom) / rowRange, 720)
    const corners = patch.corners
    cornerCounts.add(corners.length)
    for (const p of corners) {
      assert.ok(view.project(scale(p, 1.05)).every((x) => Math.abs(x) < 0.46 * 720))
    }
    if (!patch.grid) {
      assert.deepEqual(corners, [vectors[0], scale(vectors[0], -1)])
      continue
    }
    assert.equal(corners.length, 4)
    const [a, b, c, d] = corners
    assert.ok(norm(add(a, c)) < 1e-10 && norm(add(b, d)) < 1e-10)
    const u = sub(b, a),
      v = sub(d, a)
    assert.ok(Math.abs(dot(u, v)) < 1e-10)
    for (const edge of [u, v]) {
      const bound = Math.max(...vectors.map((p) => Math.abs(dot(p, unit(edge)))))
      assert.ok(Math.abs(norm(edge) / 2 - bound) < 1e-10)
    }
    for (const segment of patch.grid) {
      for (const p of segment) {
        assert.ok(
          corners.some((a, i) => {
            const b = corners[(i + 1) % corners.length]
            return Math.abs(norm(sub(a, p)) + norm(sub(b, p)) - norm(sub(a, b))) < 1e-8
          }),
        )
      }
    }
  }
  assert.deepEqual([...cornerCounts], [2, 4])
})

test('only new extremes extend the rectangle, independently of vector order', () => {
  const u = [2, 0, 0],
    v = [1, 3, 0]
  const dimensions = (vs: number[][]) => {
    const { corners } = spanPatch(vs, 2)!
    assert.equal(corners.length, 4)
    return [0, 1]
      .map((i) => Math.max(...corners.map((p) => Math.abs(p[i]))))
      .map((x) => Number(x.toFixed(10)))
  }
  for (const w of [[0, 0, 0], u, scale(v, -1), scale(add(u, v), 0.5), scale(u, 0.3)]) {
    assert.deepEqual(dimensions([u, w, v]), [2, 3])
  }
  const w = add(u, v)
  assert.deepEqual(dimensions([u, v, w]), [3, 3])
  assert.deepEqual(dimensions([v, w, u]), dimensions([u, v, w]))
  assert.deepEqual(dimensions([u, scale(u, -2), v]), [4, 3])
  const before = spanPatch(rows.slice(0, 2), 2, 0.5)!.corners
  for (const p of spanPatch(rows, 2, 0.5)!.corners) {
    assert.ok(before.some((q) => norm(sub(p, q)) < 1e-10))
  }
  assert.equal(norm(spanPatch([u, scale(u, -2)], 1)!.line!), 4)
  assert.equal(spanPatch([u, v, [0, 0, 1]], 3), null)
  const projected = spanPatch(
    [
      [2, 0],
      [1, 3],
    ],
    2,
  )!.corners
  assert.ok(Math.abs(coveredFraction([6, 6], projected) - 2 / 6) < 1e-10)
  assert.equal(coveredFraction([0.1, 0.1], projected), 1)
})
test('constrained tip follows the pointer in perspective and stays planar even edge-on', () => {
  const frame = rowSpanAt(duration)
  const normal = frame.complement[0]
  const view = projection3D(frame.camera, 105, 720)
  for (const tip of rows) {
    const diff = [25, 30]
    const dest = add(tip, view.dragInPlane(tip, diff, normal))
    assert.ok(Math.abs(dot(normal, dest)) < 1e-10)
    assert.ok(norm(sub(sub(view.project(dest), view.project(tip)), diff)) < 1e-9)
  }
  const edge = projection3D({ angle: 0, tilt: 0 }, 105, 720)
  assert.deepEqual(edge.dragInPlane([1, 0, 0], [30, 40], [0, 1, 0]), edge.drag([1, 0, 0], [30, 0]))
})
