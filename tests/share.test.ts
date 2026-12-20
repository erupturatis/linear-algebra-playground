import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readShare, shareHash } from '../src/share.ts'
import { examples } from '../src/presets.ts'
import { plotRange } from '../src/math.ts'

const cameras = [
  { angle: -1.32, tilt: 0.62, zoom: 1.4, planeOnly: false },
  { angle: 3.141592653589793, tilt: -0.5, zoom: 0.8, planeOnly: false },
]
test('every preset round-trips with camera angles, plot layout, mode and exact entries', () => {
  for (const example of examples) {
    const { a, x, layer } = example
    const state = {
      example,
      a,
      x,
      multiply: true,
      fixedRange: plotRange(a, x),
      layers: { dots: layer === 'dots', basis: layer === 'basis', projection: layer === 'projection' },
      cams: cameras,
      ratio: 62.349,
      plot: 'Both' as const,
      swapped: true,
    }
    const hash = shareHash(state)
    assert.match(hash, /^#v1=[a-zA-Z0-9_-]+$/)
    assert.deepEqual(readShare(hash), state, example.name)
    const hidden = { ...state, hideNull: true }
    assert.deepEqual(readShare(shareHash(hidden)), hidden)
    const old = JSON.parse(atob(hash.slice(4).replaceAll('-', '+').replaceAll('_', '/')))
    for (const style of [[true], [false], [false, false, false, true]]) {
      const legacy = '#v1=' + btoa(JSON.stringify([...old, ...style]))
      assert.deepEqual(readShare(legacy), state)
    }
  }
})
test('custom matrix and plane-only views round-trip without losing precision', () => {
  const state = {
    a: [
      [1, 1],
      [1, 1 + 1e-12],
      [2, -3],
    ],
    x: [-1, 2],
    example: null,
    multiply: false,
    layers: { dots: true, basis: false, projection: false },
    fixedRange: 3,
    cams: [cameras[0], { ...cameras[1], planeOnly: true }],
    ratio: 40,
    plot: 'Columns' as const,
    swapped: false,
  }
  assert.deepEqual(readShare(shareHash(state)), state)
  for (const invalid of [
    { a: [[1], [1, 2]] },
    { a: [] },
    { x: [null, 0] },
    { fixedRange: 0 },
    { cams: [] },
    { ratio: 125 },
    { plot: 'Unknown' },
  ]) {
    assert.equal(readShare(shareHash({ ...state, ...invalid })), null)
  }
  for (const bad of ['#v1=', '', '#v1=bad!', '#v1=' + '0'.repeat(3000), '#v2=AAAA'])
    assert.equal(readShare(bad), null)
})
