import { test } from 'node:test'
import assert from 'node:assert/strict'
import { examples } from '../src/presets.ts'
import { norm, chain, transpose, spaces, cameraAxes, dot, unit, product } from '../src/math.ts'
import {
  basisDuration,
  basisRecording,
  recording,
  drag,
  duration,
  formats,
  fps,
} from '../recording/timeline.ts'

test('capture dimensions preserve native aspect ratios', () => {
  assert.deepEqual(
    Object.values(formats).map(([w, h, s]) => [w * s, h * s]),
    [
      [1080, 1920],
      [1080, 1080],
      [1920, 1080],
    ],
  )
})

test('drag edits just the specified row or column and leaves the preset intact', () => {
  const a = [
    [1, 2],
    [3, 4],
  ]
  assert.deepEqual(drag(a, 'column', 0, [5, 7], 0.5), [
    [3, 2],
    [5, 4],
  ])
  assert.deepEqual(drag(a, 'row', 1, [5, 7], 1), [
    [1, 2],
    [5, 7],
  ])
  assert.deepEqual(a, [
    [1, 2],
    [3, 4],
  ])
})

test('the 3D take reveals the second panel, moves the divider and returns to its starting state', () => {
  assert.equal(recording(0).panel, 'editor')
  assert.equal(recording(0).plot, 'Columns')
  assert.equal(recording(3).plot, 'Both')
  assert.equal(recording(3).ratio, 50)
  assert.equal(recording(6).ratio, 40)
  assert.deepEqual(recording(6).a, [
    [1, 0],
    [0, 1],
    [1, -0.5],
  ])
  assert.deepEqual(recording(duration), recording(0))
  const preset = examples.find((item) => item.name === recording(0).example)!
  for (let i = 0; i < duration * fps; i++) {
    const frame = recording(i / fps)
    const a = frame.a ?? preset.a
    assert.equal(spaces(a).rank, 2)
    for (const vector of [frame.x!, ...chain(transpose(a), frame.x!)])
      assert.ok(norm(vector) < frame.range!)
  }
})

test('every existing example is addressable by name and restores its exact input', () => {
  for (const preset of examples) {
    assert.deepEqual(recording(0, preset.name).x, preset.x)
    assert.deepEqual(recording(duration, preset.name).x, preset.x)
  }
  assert.throws(() => recording(0, 'missing'), /Unknown example/)
})

test('fullscreen take draws the columns, then adds the terms, then reveals Ax before moving', () => {
  assert.deepEqual(basisRecording(0).draw, [0, 0, 0, 0, 0])
  assert.deepEqual(basisRecording(1.4).draw, [1, 1, 0, 0, 0])
  assert.deepEqual(basisRecording(2.9).draw, [1, 1, 1, 1, 0])
  assert.deepEqual(basisRecording(4).draw, [1, 1, 1, 1, 1])
  assert.deepEqual(basisRecording(0).x, basisRecording(4).x)
  assert.deepEqual(basisRecording(4).x, basisRecording(7).x)
  assert.notDeepEqual(basisRecording(7).x, basisRecording(8).x)
})

test('the 600 fullscreen frames stay in the 3D column plane and inside the plot', () => {
  const preset = examples.find((item) => item.name === basisRecording(0).example)!
  assert.equal(preset.layer, 'basis')
  const columns = transpose(preset.a)
  assert.equal(spaces(preset.a).rank, 2)
  assert.equal(basisDuration * fps, 600)
  for (let i = 0; i < basisDuration * fps; i++) {
    const frame = basisRecording(i / fps)
    assert.equal(frame.plot, 'Columns')
    assert.equal(frame.controlsOpen, false)
    const sceneScale = frame.cameras![1].sceneScale!
    // Each half-edge is 0.51 × 0.88 of the short side before pulling back.
    // Even the longest possible projected diagonal must fit at every angle.
    assert.ok(sceneScale > 0 && Math.SQRT2 * 0.51 * 0.88 * sceneScale < 0.5)
    assert.ok(frame.draw.every((value) => value >= 0 && value <= 1))
    assert.ok(frame.x!.every((component) => component !== 0))
    const path = chain(columns, frame.x!)
    for (const v of path) {
      assert.ok(norm(v) < frame.range!)
      assert.equal(v[2], v[0] + v[1])
    }
  }
})

test('the 3D reveal shows a true right angle and avoids end-on or aligned views', () => {
  const { a } = examples.find((item) => item.name === basisRecording(0).example)!
  const [normal] = spaces(a).sides[1].complement
  let held = 0
  for (let i = 0; i < fps * basisDuration; i++) {
    const frame = basisRecording(i / fps)
    const { angle, tilt, rightAngle } = frame.cameras![1]
    const [right, down, towardEye] = cameraAxes(3, { angle: angle!, tilt: tilt! })
    const ax = product(a, frame.x!)
    const project = (v: number[]) => unit([dot(v, right), dot(v, down)])
    const cosine = Math.abs(dot(project(normal), project(ax)))
    assert.ok(cosine < Math.cos((29 * Math.PI) / 180))
    assert.ok(Math.abs(dot(normal, towardEye)) < 0.6)
    assert.ok(frame.support >= 0 && frame.support <= 1)
    if (rightAngle === 1) {
      held++
      assert.equal(frame.support, 0)
      assert.ok(cosine < 1e-10)
      assert.ok(Math.abs(dot(normal, towardEye)) < 0.2)
    }
  }
  assert.ok(held >= fps * 0.5)
})
