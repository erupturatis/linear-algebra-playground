// Each take is a closed motion in the actual playground. One time unit per second.
import { examples } from '../src/presets.ts'
import { product } from '../src/math.ts'
import { ease, basisRecording, recording } from './timeline.ts'
export const lengths = {
  basis: 10,
  demo: 12,
  shadow: 10,
  circle: 9,
  cancel: 9,
  tilt: 9,
  dots: 9,
  kernel: 9,
  line: 9,
  shear: 9,
}
export function shot(name, t) {
  if (name === 'basis') return basisRecording(t)
  if (name === 'demo') return recording(t)
  const u = t / lengths[name],
    phase = 2 * Math.PI * u,
    wave = (1 - Math.cos(phase)) / 2
  const c = Math.cos(phase),
    s = Math.sin(phase)
  // A trace belongs to the film only. Use the same matrix product as the app.
  function orbit(example, range, radius, start = 0) {
    const { a } = examples.find((e) => e.name === example)
    const trace = [[], []]
    for (let i = 0; i <= 150; i++) {
      const q = start + phase - (2 * Math.PI * i) / 150
      const x = [radius * Math.cos(q), radius * Math.sin(q)]
      trace[0].push(x)
      trace[1].push(product(a, x))
    }
    return { ...base, example, range, x: trace[0][0], trace }
  }
  const cam = { angle: -0.77 + 0.5 * wave, tilt: 0.31 + 0.2 * wave, sceneScale: 0.86 }
  const base = { plot: 'Both', controlsOpen: false, cameras: [cam, cam], range: 2.65 }
  switch (name) {
    case 'shadow': {
      // p=(1.65,.3,-1.05) lies in the plane.
      // During the middle passage only the normal component changes.
      const k = ease(t, 0, 2.1) - ease(t, 7.9, 10)
      const n = 0.82 - 1.6 * ease(t, 2.25, 4.7) + 1.6 * ease(t, 5.25, 7.8)
      const camera = { angle: 0.03 + 0.43 * k, tilt: -0.1 + 0.23 * k, sceneScale: 0.84 }
      return {
        ...base,
        example: 'Project onto a plane',
        plot: 'Rows',
        range: 2.64,
        x: [1.65 + n, 0.3 - 2 * n, -1.05 + n],
        cameras: [camera, {}],
      }
    }
    case 'circle':
      return orbit('Stretch and squeeze', 4.05, 1.86)
    case 'cancel':
      return {
        ...base,
        example: 'Identical columns',
        x: [1.15 + 0.68 * s, -1.15 - 0.68 * s + 1.17 * (ease(t, 3, 4.4) - ease(t, 5.25, 6.65))],
        range: 4.2,
      }
    case 'tilt':
      return {
        ...base,
        example: 'A plane in 3D',
        plot: 'Columns',
        a: [
          [1, 0],
          [0, 1],
          [1 - 1.45 * wave, 0.9 + 0.5 * s],
        ],
        x: [1.3 + 0.5 * c, -0.85 + 0.65 * s],
        range: 2.9,
      }
    case 'dots':
      return orbit('Orthogonal rows', 3.85, 1.5, 0.55)
    case 'kernel':
      return {
        ...base,
        example: 'First differences',
        cameras: [{ angle: -0.25, tilt: 0.25, sceneScale: 0.76 }, {}],
        x: [-1 + 1.12 * c, 0.78 + 1.12 * c, 0.14 + 1.12 * c],
        range: 2.7,
      }
    case 'line':
      return {
        ...base,
        example: 'Project onto a line',
        plot: 'Rows',
        x: [1.45 - 1.1 * s, 0.725 + 2.2 * s],
        range: 3.5,
      }
    case 'shear':
      return orbit('Area-preserving shear', 3.25, 1.86)
    default:
      throw Error('Unknown take ' + name)
  }
}
