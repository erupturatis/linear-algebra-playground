import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planTimeline } from '../recording/studio-plan.mjs'
import { msAt } from '../recording/studio-clock.mjs'

const opening = {
  id: 'a',
  start: 0,
  dur: 1.55,
  performance: { span: 1.55, actions: [[0, 'cut', 0, {}]] },
}
const move = { id: 'b', start: 2, dur: 1.5 }
const gestures = { b: { span: 3, actions: [[0.5, 'click', 1, 'Matrix']] } }
const plan = (clip: typeof move) =>
  planTimeline(
    {
      tracks: [
        { id: 'v1', kind: 'video', clips: [clip, opening] },
        { id: 'v2', kind: 'video', clips: [{ id: 'caption', title: 'Catch x', start: 1, dur: 2 }] },
      ],
    },
    gestures,
  )
test('Studio moves and resizes the gesture with its clip, leaving captions independent', () => {
  const take = plan(move)
  assert.deepEqual(take.events[1], { id: 'b', op: 'click', first: 135, last: 165, args: ['Matrix'] })
  const later = plan({ ...move, start: 4, dur: 3 })
  assert.equal(later.events[1].first, 270)
  assert.equal(later.events[1].last, 330)
  assert.deepEqual(take.captions, later.captions)
  assert.throws(() => plan({ ...move, start: 1 }), /Overlapping/)
  assert.throws(() => plan({ ...move, id: 'unmapped' }), /Missing gestures/)
})
test('30 and 60 fps share every timestamp and end on the same boundary', () => {
  const { ticks } = plan({ ...move, dur: 119.9 })
  assert.equal(ticks, 7314)
  assert.equal(msAt(ticks), 121900)
  let elapsed = 0
  for (let i = 1; i <= ticks; i++) {
    elapsed += msAt(i) - msAt(i - 1)
    if (i % 2 === 0) assert.equal(elapsed, Math.round(((i / 2) * 1000) / 30))
  }
})
