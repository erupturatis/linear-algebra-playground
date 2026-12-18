import { add, scale, unit, transpose, product, plotRange } from '../src/math.ts'
import { examples } from '../src/presets.ts'
import { homeView, projection3D } from '../src/projection.ts'
import { planeFrame } from './plane.ts'
import { ease } from './timeline.ts'

// The blue square is the fixed target plane z=x+y, even at rank one.
// Its orthonormal coordinates coincide with the two sets of grid lines.
const u = unit([1, 0, 1])
const v = unit([-1, 2, 1])
const plane = examples.find((e) => e.name === 'A plane in 3D')!
const range = plotRange(plane.a, plane.x)
const tau = 2 * Math.PI
export const cycle = 12

export function orbitImage(t: number) {
  const phase = (tau * t) / cycle
  const angle = 2.98 + 0.88 * Math.sin(phase)
  const tilt = homeView.tilt + 0.08 * Math.sin(phase * 2)
  const squeeze = ease(t, 3.1, 5.7) - ease(t, 7.7, 10.4)
  const matrix = transpose([u, scale(v, 1 - squeeze)])
  const point = (radians: number) => product(matrix, [Math.cos(radians), Math.sin(radians)])
  return { angle, tilt, matrix, point, theta: 4 * phase + 0.35 }
}

// Draw the changing image of a unit circle with the playground's own
// perspective projection. Only the pen and trail are recording annotations.
export function orbitFrame(t: number, width: number, height: number) {
  const { angle, tilt, theta, point } = orbitImage(t)
  const frame = planeFrame('plane-full', t)
  const short = Math.min(width, height)
  const cam = projection3D({ angle, tilt }, (0.395 * short) / range, short)
  const radius = 0.84 * cam.halfEdge
  const at = (a: number) => add([width / 2, height / 2], cam.project(scale(point(a), radius)))
  const center = [width / 2, height / 2]
  const tip = at(theta)
  const amount = Math.min(1, t / 3, (cycle - t) / 1.6)
  const arc = (start: number, end: number, count: number) =>
    Array.from({ length: count + 1 }, (_, i) => at(theta - tau * (start + ((end - start) * i) / count)))
  const strokes = [
    { points: arc(0, amount, 200), width: 2.4, opacity: 0.95 },
    ...Array.from({ length: 20 }, (_, i) => ({
      points: arc((amount * i) / 80, (amount * (i + 1)) / 80, 4),
      width: 4.2 - i * 0.08,
      opacity: 0.7 * (1 - i / 20),
    })),
  ]
  return {
    ...frame,
    range,
    cameras: [{}, { angle, tilt, planeOnly: true }],
    ink: { center, tip, strokes, weight: short / 720, alpha: ease(t, 0, 0.42) - ease(t, 11.58, cycle) },
  }
}
