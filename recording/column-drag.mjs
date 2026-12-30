import { examples } from '../src/presets.ts'
import { shareHash } from '../src/share.ts'
import { plotRange } from '../src/math.ts'
import { degreesPerSecond } from '../src/projection.ts'

const preset = examples.find(({ name }) => name === 'Collapse to a line')
const range = plotRange(preset.a, preset.x, false)
const zoom = 1.12
export const startHash = shareHash({
  a: preset.a,
  x: preset.x,
  example: preset,
  multiply: false,
  layers: {},
  fixedRange: range,
  plot: 'Both',
  swapped: false,
  ratio: 56,
  cams: [
    { angle: 4.12, tilt: 0.73, zoom: 1.05 },
    { angle: 0, tilt: 0, zoom },
  ],
})

// Fit exactly one revolution of the app's Auto rotate into the clip.
export const dragDuration = 12
const orbitRate = 360 / (degreesPerSecond * dragDuration)

// The only edit is a drag of c3 in the 2D plot. Shift bypasses intermediate
// grid snaps. Both plots, coordinates and rank notices come from the live UI.
export async function columnDrag(page) {
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.waitForFunction(() => document.querySelector('.rank')?.innerText === 'Rank 1')
  await button('More controls').click()
  const origin = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: origin })
  await page.clock.pauseAt(new Date(+origin + 1000))
  await page.evaluate((orbitRate) => {
    window.playgroundRecorder = { orbitRate }
  }, orbitRate)
  await button('Auto rotate').dispatchEvent('click')
  await page.keyboard.press('Escape')
  await button('Enter fullscreen').dispatchEvent('click')
  await page.mouse.move(1, 1)
  await page.clock.runFor(800)
  const plot = page.locator('svg.plot').last()
  const tip = plot.locator('.grab-tip').nth(2)
  const box = await tip.boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  const area = await plot.boundingBox()
  const s = (area.y + area.height / 2 - y) / 4
  const rank = () => page.locator('.rank').textContent()
  // Pick up the same handle twice so that the normal undimmed plotting
  // style is visible between edits. Both arcs stay on one side of the line.
  const path = (p) => {
    const k = Math.PI * p
    const u = (1 - Math.cos(k)) / 2
    const v = Math.sin(k) ** 2
    return [x + s * (2.5 * u + 1.85 * v), y + s * (6 * u - 0.65 * v)]
  }
  let elapsed = 0,
    held = false,
    stroke = 0
  const strokes = [
    [1.8, 4.25],
    [7.25, 9.6],
  ]
  return async (time) => {
    const tick = Math.round(time * 1000)
    if (tick < elapsed) throw Error('Capture column-drag in chronological order')
    while (stroke < strokes.length && time > strokes[stroke][0]) {
      const [from, to] = strokes[stroke]
      const p = Math.min(1, (time - from) / (to - from))
      if (!held) {
        await page.mouse.move(...path(stroke))
        await page.keyboard.down('Shift')
        await page.mouse.down()
        held = true
      }
      if (p === 1 && stroke === 1) await page.keyboard.up('Shift')
      await page.mouse.move(...path(stroke ? 1 - p : p))
      if (p < 1) break
      await page.mouse.up()
      if (stroke === 0) await page.keyboard.up('Shift')
      await page.mouse.move(1, 1)
      held = false
      stroke++
    }
    // Give React one camera update per tick. The app caps the interval
    // at 50ms, so advance in steps even when rendering sparse stills.
    while (elapsed < tick) {
      const dt = Math.min(40, tick - elapsed)
      await page.clock.fastForward(dt)
      elapsed += dt
    }
    const expected =
      time <= strokes[0][0] || time >= strokes[1][1]
        ? 'Rank 1'
        : time > 2.2 && time < 9.2
          ? 'Rank 2'
          : null
    if (expected && (await rank()) !== expected) throw Error('Expected ' + expected + ' at ' + time)
  }
}
