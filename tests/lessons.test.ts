import { test } from 'node:test'
import assert from 'node:assert/strict'
import { durations, lessonAt, lessonHash, readLesson, titles, type Lesson } from '../src/lessons.ts'
import { dot, norm, product, spaces, sub, unit } from '../src/math.ts'
import { actionAt, rowRange, rowSpanAt } from '../src/rowSpan.ts'
import { readShare, shareHash } from '../src/share.ts'

test('all lessons resume at the same moment and export editable values at full precision', () => {
  for (const id of Object.keys(titles) as Lesson[]) {
    assert.deepEqual(readLesson('#' + id), { id })
    for (const time of [0, 0.7, durations[id] / 2, durations[id]]) {
      assert.deepEqual(readLesson(lessonHash(id, time)), { id, time })
      const { state } = lessonAt(id, time)
      const restored = readShare(shareHash(state))!
      // JSON represents both signed zeros as 0.
      assert.deepEqual(
        restored.a,
        state.a.map((row) => row.map((v) => v + 0)),
      )
      assert.deepEqual(
        restored.x,
        state.x.map((v) => v + 0),
      )
      assert.equal(restored.plot, state.plot)
      assert.equal(!!restored.hideNull, !!state.hideNull)
      assert.equal(!!restored.trace, !!state.trace)
      state.cams.forEach((cam, i) => {
        const other = restored.cams[i]
        assert.equal(other.angle, cam.angle)
        assert.equal(other.tilt, cam.tilt)
        assert.equal(other.zoom, cam.zoom)
        assert.equal(other.sceneScale ?? 1, cam.sceneScale ?? 1)
      })
    }
  }
  assert.equal(readLesson('#constructor'), null)
  assert.equal(readLesson('#row-span?t=NaN')?.time, 0)
  assert.equal(readLesson('#row-span?t=-1')?.time, 0)
  assert.equal(readLesson('#row-span?t=99')?.time, 5)
})
test('2D projection keeps parallel motion, drops perpendicular motion and loops', () => {
  const at = (t: number) => lessonAt('projection-line', t).state
  const { a, x } = at(0)
  const image = (t: number) => product(a, at(t).x)
  const fixed = image(3)
  const offset = sub(at(6).x, image(6))
  assert.ok(norm(sub(at(3).x, at(5.8).x)) > 2)
  assert.ok(norm(sub(image(6), image(9.8))) > 4)
  assert.ok(norm(sub(at(13).x, at(15.8).x)) > 4)
  let previous = x
  for (let i = 1; i <= 60 * durations['projection-line']; i++) {
    const t = i / 60
    const frame = at(t)
    const p = product(a, frame.x)
    assert.equal(frame.plot, 'Joint')
    assert.ok(norm(sub(frame.x, previous)) < 0.05)
    assert.ok(Math.abs(dot(p, [-1, 2])) < 1e-10)
    assert.ok(Math.abs(dot(sub(frame.x, p), [2, 1])) < 1e-10)
    if (t >= 3 && t <= 5.8) assert.ok(norm(sub(p, fixed)) < 1e-10)
    if (t >= 6 && t <= 9.8) assert.ok(norm(sub(sub(frame.x, p), offset)) < 1e-10)
    if (t >= 13 && t <= 15.8) assert.equal(norm(p), 0)
    previous = frame.x
  }
  assert.ok(norm(sub(previous, x)) < 1e-10)
})

test('projection crosses the column plane once in each direction, then sweeps all four quadrants', () => {
  const at = (t: number) => lessonAt('projection-motion', t).state
  const { a, x } = at(0)
  const shadow = product(a, at(4).x)
  const offset = sub(x, product(a, x))
  const normal = unit([-1, 2, -1])
  const across = unit([1, 0, -1])
  const along = unit([1, 1, 1])
  const quadrants = new Set<number>()
  assert.ok(dot(at(6).x, normal) < 0)
  assert.ok(norm(sub(shadow, product(a, x))) > 3)
  let prev = at(0)
  for (let i = 1; i <= 60 * durations['projection-motion']; i++) {
    const t = i / 60
    const frame = at(t)
    const p = product(a, frame.x)
    assert.equal(frame.plot, 'Joint')
    assert.ok(frame.cams[0].angle > prev.cams[0].angle)
    assert.ok(norm(sub(frame.x, prev.x)) < 0.06)
    assert.ok(Math.abs(dot(p, normal)) < 1e-10)
    if (t <= 4) assert.ok(norm(sub(sub(frame.x, p), offset)) < 1e-10)
    if (t >= 4 && t <= 8) assert.ok(norm(sub(p, shadow)) < 1e-10)
    else assert.ok(dot(frame.x, normal) >= -1e-10)
    if (t >= 12) {
      assert.ok(dot(frame.x, normal) > 0)
      const u = dot(p, across)
      const v = dot(p, along)
      if (Math.abs(u) > 1 && Math.abs(v) > 1) quadrants.add(2 * Math.sign(u) + Math.sign(v))
    }
    prev = frame
  }
  assert.equal(quadrants.size, 4)
  assert.ok(norm(sub(prev.x, x)) < 1e-10)
})

test('Explore keeps the basis camera without freezing the lesson annotations', () => {
  const { state, construction } = lessonAt('basis', 5.5)
  const camera = construction!.cameras![1]
  assert.equal(camera.rightAngle, 1)
  assert.equal(state.cams[1].angle, camera.angle)
  assert.equal(state.cams[1].rightAngle, undefined)
  assert.equal(state.cams[1].labelOffsets, undefined)
})
test('Explore preserves partial input and row growth, both cameras and rank changes', () => {
  const early = lessonAt('row-span', 0.7).state
  assert.deepEqual(early.a, rowSpanAt(0.7).vectors)
  assert.equal(spaces(early.a).rank, 1)
  for (const time of [0.7, 11.5, 18, 19.3, 28.5]) {
    const f = actionAt(time)
    const { state } = lessonAt('matrix-action', time)
    assert.deepEqual(state.a, f.vectors)
    assert.deepEqual(state.x, f.x)
    assert.deepEqual(product(state.a, state.x), f.b)
    assert.equal(state.plot, time < 19.3 ? 'Rows' : 'Both')
    assert.ok(Math.abs(state.cams[0].zoom / state.fixedRange - f.camera.zoom / rowRange) < 1e-12)
    assert.equal(state.cams[1].angle, f.columnCamera.angle)
    assert.equal(state.cams[0].sceneScale, 1 + 0.08 * f.split)
  }
  assert.equal(spaces(lessonAt('orbit-image', 6).state.a).rank, 1)
  assert.equal(spaces(lessonAt('matrix-action', 28.5).state.a).rank, 3)
  assert.equal(lessonAt('matrix-action', 28.5).state.multiply, false)
})
