import { depthGeometry } from '../recording/depth.ts'
import { add, dot, eye, span, norm, scale, screenSnap, sub, unit } from '../src/math.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { orbits, planeDuration, planeFrame } from '../recording/plane.ts'
import {
  extrudePlane,
  fixedSpan,
  homeView,
  orbitSpeed,
  degreesPerSecond,
  projection3D,
} from '../src/projection.ts'
import { fps } from '../recording/timeline.ts'

test('only the part behind the visible plane is dashed, from either side', () => {
  const normal = [0, 0, 1]
  const origin = [0, 0, 0]
  for (const sign of [1, -1]) {
    const camera = projection3D({ angle: sign === 1 ? 0 : Math.PI, tilt: 0 }, 100, 640)
    const corners = camera.panel(eye(3).slice(0, 2)).corners
    const front = [-1, 0, sign]
    const rear = [1, 0, -sign]
    assert.equal(camera.hiddenInterval(origin, front, normal, corners), null)
    assert.equal(camera.hiddenInterval(origin, [1, 0, 0], normal, corners), null)
    assert.deepEqual(camera.hiddenInterval(origin, rear, normal, corners), [0, 1])
    const [start, end] = camera.hiddenInterval(origin, [10, 0, -sign], normal, corners)!
    assert.equal(start, 0)
    assert.ok(end > 0 && end < 1)
    const [cut, finish] = camera.hiddenInterval(front, rear, normal, corners)!
    const a = norm(camera.project(front))
    const b = norm(camera.project(rear))
    assert.ok(Math.abs(cut - a / (a + b)) < 1e-10)
    assert.equal(finish, 1)
    assert.deepEqual(camera.hiddenInterval(front, rear, scale(normal, -1), corners), [cut, finish])
  }
})

test('plane studies share the native camera scale and change azimuth uniformly', () => {
  const opening = planeFrame('plane-a', 0).cameras![1]
  for (const id of [
    'plane-a',
    'plane-b',
    'plane-c',
    'plane-d',
    'plane-depth',
    'plane-contrast',
    'plane-perspective',
  ] as const) {
    assert.equal(planeFrame(id, 0).cameras![1].angle, opening.angle)
    for (let i = 0; i < planeDuration * fps; i++) {
      const cam = planeFrame(id, i / fps).cameras![1]
      assert.equal(cam.planeOnly, true)
      const angle = (cam.angle! * 180) / Math.PI
      assert.ok(Math.abs(angle - (-17 + (orbits[id] * i) / fps)) < 1e-10)
      if (id !== 'plane-d') assert.equal(cam.tilt, opening.tilt)
      else assert.ok(Math.abs((cam.tilt! * 180) / Math.PI - 22) <= 8 + 1e-10)
    }
  }
})

test('full plane matches the live camera without any projection overrides', () => {
  for (const t of [0, 3.5, 6, 11.9]) {
    const frame = planeFrame('plane-full', t)
    assert.deepEqual(frame.cameras![1], {
      angle: homeView.angle + orbitSpeed * t,
      tilt: homeView.tilt,
      planeOnly: true,
    })
    assert.equal(frame.plot, 'Columns')
  }
})

test('dragging a vector or an axis handle in perspective follows the pointer', () => {
  for (const tilt of [-1.4, -0.5, 0, 0.6, 1.4]) {
    const camera = projection3D({ ...homeView, tilt }, 85, 640)
    const v = [0.7, -0.5, 1.3]
    const diff = [28, -39]
    const moved = add(v, camera.drag(v, diff))
    assert.ok(norm(sub(sub(camera.project(moved), camera.project(v)), diff)) < 1e-8)
    for (const a of eye(3)) {
      if (norm(camera.tangent(v, a)) < camera.gain(v) * 0.18) continue
      const end = add(v, scale(a, 0.75))
      const offset = sub(camera.project(end), camera.project(v))
      assert.ok(norm(sub(camera.drag(v, offset, a), scale(a, 0.75))) < 1e-8)
    }
  }
})

test('perspective snapping recovers the actual coordinate on the chosen ray', () => {
  const view = projection3D(homeView, 100, 640)
  const v = [1, 1, 1]
  for (const t of [-1.5, 0.5, 1.7, 2.5]) {
    const p = scale(v, t)
    const hit = screenSnap(p, [v], view.project, 3, view.rayParameter)
    assert.ok(hit && norm(sub(hit.value, p)) < 1e-8)
  }
})

test('a different matrix and an edge-on view use the actual plane normal', () => {
  const camera = projection3D({ ...homeView, angle: 0, tilt: 0 }, 100, 640)
  assert.equal(camera.axes().filter((a) => a.behind).length, 0)
  assert.equal(camera.axes([0, 1, 0]).filter((a) => a.behind).length, 0)
  for (const normal of [[0, 0, 1], unit([1, 2, -1])]) {
    const rays = camera.axes(normal)
    assert.deepEqual(rays, camera.axes(scale(normal, -1)))
    assert.equal(rays[4].behind, true)
    assert.equal(rays[5].behind, false)
  }
  for (const tilt of [-1.56, -0.01, 0, 0.01, 1.56]) {
    const cam = projection3D({ ...homeView, tilt }, 100, 640)
    assert.ok(cam.floor(1280, 640).flat(2).every(Number.isFinite))
  }
})

test('the perspective grid stays attached to the axes and switches sides as it turns', () => {
  for (const take of ['plane-contrast', 'plane-perspective', 'plane-high'] as const) {
    const crossings: number[] = []
    let last = depthGeometry(take, 0).axes[0].behind
    // Exercise both changes of side even at the slower ambient orbit speed.
    const seconds = take === 'plane-high' ? 360 / degreesPerSecond : planeDuration
    for (let i = 0; i < planeDuration * fps; i++) {
      const t = (i * seconds) / (planeDuration * fps)
      if (take !== 'plane-high')
        assert.equal(planeFrame(take, t).cameras![1].angle, planeFrame('plane-b', t).cameras![1].angle)
      const { axes, grid, corners, floor } = depthGeometry(take, t)
      assert.ok([...grid, ...floor].flat(2).every(Number.isFinite))
      assert.equal(axes.filter((a) => a.behind).length, 3)
      if (axes[0].behind !== last) crossings.push(i)
      last = axes[0].behind
      // Center grid lines still intersect at the origin under perspective.
      for (const [a, b] of grid.slice(10, 12)) {
        assert.ok(Math.abs(a[0] * b[1] - a[1] * b[0]) < 1e-10)
        assert.ok(dot(a, b) < 0)
      }
      assert.deepEqual(corners, [grid[0][0], grid[0][1], grid[20][1], grid[20][0]])
      for (const { ticks, end } of axes) {
        assert.ok(end.every((x) => Math.abs(x) < 0.5))
        assert.ok(ticks.every((tick) => dot(tick, end) > 0 && norm(tick) < norm(end)))
      }
    }
    assert.equal(crossings.length, take === 'plane-high' ? 2 : 1)
  }
})

test('the full shot retains the high camera path and clears all four screen edges for the entire take', () => {
  let tightestMargin = 0.5
  for (let frame = 0; frame < planeDuration * fps; frame++) {
    const t = frame / fps
    for (const id of ['plane-room', 'plane-full'] as const) {
      assert.equal(planeFrame(id, t).cameras![1].angle, planeFrame('plane-high', t).cameras![1].angle)
      const { corners, axes, floor } = depthGeometry(id, t)
      assert.ok(floor.flat(2).every(Number.isFinite))
      if (id === 'plane-full') {
        const extent = Math.max(...[...corners, ...axes.map((a) => a.end)].flat().map(Math.abs))
        tightestMargin = Math.min(tightestMargin, 0.5 - extent)
      }
    }
  }
  assert.ok(tightestMargin >= 0.03 && tightestMargin < 0.05)
})

test('fixed spaces depend on the subspace, even if the generating vectors change', () => {
  const shape = (rows: number[][]) => fixedSpan(span(rows), 3)
  assert.equal(shape([[0, 0, 0]]), null)
  for (const [a, b] of [
    [[[1, 0, 1]], [[-5, 0, -5]]],
    [
      [
        [1, 0, 1],
        [0, 1, 1],
      ],
      [
        [2, 3, 5],
        [-3, 1, -2],
      ],
    ],
    [
      eye(3),
      [
        [2, 3, 5],
        [-3, 1, -2],
        [0, 0, 1],
      ],
    ],
  ]) {
    const corners = shape(a)!.corners
    const other = shape(b)!.corners
    assert.equal(corners.length, other.length)
    for (const p of corners) assert.ok(other.some((q) => norm(sub(p, q)) < 1e-8))
  }
})

test('plane and cube share corners and move continuously through rectangular solids', () => {
  const cube = fixedSpan(eye(3), 3)!
  for (const plane of [
    span([
      [2, 1, -1],
      [-1, 3, 2],
    ]),
    span([
      [1, 0, 0],
      [0, 1, 0],
    ]),
    span([
      [1, 0, 0],
      [0, 0, 1],
    ]),
    span([
      [1, -1, 0],
      [0, 1, -1],
    ]),
  ]) {
    const square = fixedSpan(plane, 3)!
    let previous = extrudePlane(plane, 3, 0)
    for (const corner of square.corners) {
      assert.equal(previous.corners.filter((v) => norm(sub(v, corner)) < 1e-8).length, 2)
    }
    for (let i = 1; i <= 100; i++) {
      const frame = extrudePlane(plane, 3, i / 100)
      const { axes, radii } = frame.box
      assert.ok(radii[frame.thickness] > previous.box.radii[frame.thickness])
      for (let j = 0; j < 3; j++) {
        assert.ok(Math.abs(norm(axes[j]) - 1) < 1e-8)
        assert.ok(Math.abs(dot(axes[j], axes[(j + 1) % 3])) < 1e-8)
      }
      frame.corners.forEach((v, j) => assert.ok(norm(sub(v, previous.corners[j])) < 0.18))
      previous = frame
    }
    previous.corners.forEach((v, j) => assert.ok(norm(sub(v, cube.corners[j])) < 1e-8))
  }
})
