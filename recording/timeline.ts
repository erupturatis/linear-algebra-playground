import { examples } from '../src/presets.ts'
import { replaceVector, transpose, type Matrix, type Vec } from '../src/math.ts'
import type { PlaygroundFrame } from '../src/playback.ts'

export const fps = 60
export const duration = 12
// CSS viewport and capture scale. The playground chooses its own layout.
export const formats = {
  phone: [432, 768, 2.5],
  square: [720, 720, 1.5],
  desktop: [960, 540, 2],
} as const

export function ease(t: number, start: number, end: number) {
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)))
  return u * u * u * (10 + u * (-15 + 6 * u))
}

export function move(from: Vec, to: Vec, amount: number) {
  return from.map((v, i) => v + (to[i] - v) * amount)
}

export function drag(a: Matrix, side: 'row' | 'column', index: number, to: Vec, amount: number) {
  const columns = side === 'column'
  const from = (columns ? transpose(a) : a)[index]
  return replaceVector(a, Number(columns), index, move(from, to, amount))
}

type RecordingFrame = PlaygroundFrame & {
  editorProgress?: number
  firstPaneProgress?: number
}

export function recording(t: number, name = 'A plane in 3D'): RecordingFrame {
  const preset = examples.find((item) => item.name === name)
  if (!preset) throw Error('Unknown example: ' + name)
  const orbit = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / duration)
  const camera = { angle: 1.32 + 1.43 * orbit, tilt: 0.44 + 0.16 * orbit }
  const swing = ease(t, 3.1, 5.2) - ease(t, 6, 8.3)
  const editorProgress = 1 - ease(t, 1.05, 1.65) + ease(t, 10.15, 10.75)
  const frame: RecordingFrame = {
    example: name,
    cameras: [camera, camera],
    ratio: 50 - 10 * swing,
    panel: editorProgress > 0 ? 'editor' : null,
    editorProgress,
  }
  if (name !== 'A plane in 3D') {
    const travel = ease(t, 1, 5.8) - ease(t, 6.2, 11)
    frame.x = move(
      preset.x,
      preset.x.map((v) => -v),
      travel,
    )
    return frame
  }
  frame.firstPaneProgress = ease(t, 1.95, 2.95) - ease(t, 9, 10)
  frame.plot = frame.firstPaneProgress === 0 ? 'Columns' : 'Both'
  const outward = ease(t, 1.65, 3.95)
  const inward = ease(t, 8.05, 10.15)
  frame.x = move(preset.x, [-0.5, 2], outward - inward)
  const arc = 4 * (0.62 * outward * (1 - outward) - 1.52 * inward * (1 - inward))
  frame.x[0] += 1.05 * arc
  frame.x[1] += 0.65 * arc
  const bend = ease(t, 4, 5.8) - ease(t, 6.4, 8.1)
  if (bend > 0) frame.a = drag(preset.a, 'column', 1, [0, 1, -0.5], bend)
  frame.range = 2.95
  return frame
}

// On z = x + y, c1 and c2 form a basis for the column space.
export const basisDuration = 10
export function basisRecording(t: number): PlaygroundFrame & { draw: number[] } {
  const turn = ease(t, 0, basisDuration)
  // Accelerate for the first fifth, then follow the ellipse at a steady rate.
  const u = Math.max(0, Math.min(1, (t - 4.1) / 5.55))
  const travel = u < 0.2 ? 3.125 * u * u : u > 0.8 ? 1 - 3.125 * (1 - u) ** 2 : (u - 0.1) / 0.8
  const phase = travel * Math.PI * 2
  // Follow an ellipse in coefficient space. Both the path and Ax are computed
  // by the playground, including the sign change in each weighted column.
  const x = [
    1.65 * Math.cos(phase) + 0.62 * Math.sin(phase),
    -1.35 * Math.cos(phase) + 1.08 * Math.sin(phase),
  ]
  return {
    example: 'A plane in 3D',
    controlsOpen: false,
    plot: 'Columns',
    x,
    cameras: [{}, { angle: -0.15 - 1.03 * turn, tilt: -0.42 + 0.24 * turn, sceneScale: 0.76 }],
    range: 2.55,
    // The two columns, two head-to-tail additions, then their resultant.
    draw: [
      ease(t, 0, 0.68),
      ease(t, 0.58, 1.26),
      ease(t, 1.5, 2.15),
      ease(t, 2.13, 2.78),
      ease(t, 3.02, 3.87),
    ],
  }
}
