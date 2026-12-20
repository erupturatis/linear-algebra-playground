import { test } from 'node:test'
import assert from 'node:assert/strict'
import { durations, lessonAt, lessonHash, readLesson, titles, type Lesson } from '../src/lessons.ts'
import { product, spaces } from '../src/math.ts'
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
})
