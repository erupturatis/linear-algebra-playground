import type { Camera } from './shared.tsx'
import { add, scale, unit, transpose, product, type Matrix, type Vec } from './math.ts'
import { homeView } from './projection.ts'
import type { PlaygroundFrame } from './playback.ts'

export function ease(t: number, start: number, end: number) {
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)))
  return u * u * u * (10 + u * (-15 + 6 * u))
}

export function basisInput(t: number) {
  const u = Math.max(0, Math.min(1, (t - 7.15) / 2.75))
  const travel = u < 0.2 ? 3.125 * u * u : u > 0.8 ? 1 - 3.125 * (1 - u) ** 2 : (u - 0.1) / 0.8
  const phase = travel * Math.PI * 2
  return [
    1.28 + 0.37 * Math.cos(phase) - 0.36 * Math.sin(phase),
    -1.01 - 0.34 * Math.cos(phase) - 0.76 * Math.sin(phase),
  ]
}

export const basisDuration = 10
export const lengths = {
  basis: basisDuration,
  'orbit-image': 12,
  shadow: 10,
  circle: 9,
  cancel: 9,
  tilt: 9,
  dots: 9,
  kernel: 9,
  line: 9,
  shear: 9,
}
export type Motion = keyof typeof lengths
export function motionAt(name: Motion, t: number): PlaygroundFrame {
  if (name === 'basis') return basisAt(t)
  if (name === 'orbit-image') {
    const { angle, tilt, theta, matrix } = orbitImage(t)
    return {
      example: 'A plane in 3D',
      a: matrix,
      x: [Math.cos(theta), Math.sin(theta)],
      plot: 'Columns',
      cameras: [{}, { angle, tilt }],
      range: 1.05,
      trace: true,
    }
  }
  const u = t / lengths[name],
    phase = 2 * Math.PI * u,
    wave = (1 - Math.cos(phase)) / 2
  const c = Math.cos(phase),
    s = Math.sin(phase)
  function orbit(example: string, range: number, radius: number, start = 0): PlaygroundFrame {
    const q = start + phase
    return { ...base, example, range, x: [radius * Math.cos(q), radius * Math.sin(q)], trace: true }
  }
  const cam = { angle: -0.77 + 0.5 * wave, tilt: 0.31 + 0.2 * wave, sceneScale: 0.86 }
  const base: Omit<PlaygroundFrame, 'example'> = {
    plot: 'Both',
    controlsOpen: false,
    cameras: [cam, cam],
    range: 2.65,
  }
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

// The blue square is the fixed target plane z=x+y, even at rank one.
// Its orthonormal coordinates coincide with the two sets of grid lines.
const u = unit([1, 0, 1])
const v = unit([-1, 2, 1])
const tau = 2 * Math.PI
export const cycle = lengths['orbit-image']

export function orbitImage(t: number) {
  const phase = (tau * t) / cycle
  const angle = 2.98 + 0.88 * Math.sin(phase)
  const tilt = homeView.tilt + 0.08 * Math.sin(phase * 2)
  const squeeze = ease(t, 3.1, 5.7) - ease(t, 7.7, 10.4)
  const matrix = transpose([u, scale(v, 1 - squeeze)])
  const point = (radians: number) => product(matrix, [Math.cos(radians), Math.sin(radians)])
  return { angle, tilt, matrix, point, theta: 4 * phase + 0.35 }
}

// Rotate the current input, then map each sample through the current matrix.
// The curve must change even while the user is dragging a column.
export function circleTrace(a: Matrix, x: Vec, fraction = 1) {
  const inputs = Array.from({ length: 161 }, (_, i) => {
    const angle = (-tau * i * fraction) / 160
    const c = Math.cos(angle),
      s = Math.sin(angle)
    return [x[0] * c - x[1] * s, x[0] * s + x[1] * c]
  })
  return [inputs, inputs.map((p) => product(a, p))]
}
export const referencePlane = [u, v]

// On z = x + y, c1 and c2 form a basis for the column space.
const sideTilt = (11 * Math.PI) / 180
// [7,13,20] is parallel to Ax × (1,1,-1) for the initial weights.
const sideView = add(
  scale(unit([7, 13, 20]), Math.cos(sideTilt)),
  scale(unit([-1, -1, 1]), Math.sin(sideTilt)),
)
const sideAngle = Math.atan2(sideView[0], sideView[2])
const sideElevation = Math.asin(sideView[1])

export function basisAt(t: number): PlaygroundFrame & { draw: number[]; support: number } {
  // The side view looks along Ax × (1,1,-1), tilted 11° toward the near
  // normal. Ax stays parallel to the screen, so the projected angle is 90°.
  const approach = ease(t, 0, 2.8)
  const reveal = ease(t, 3.9, 5.2) - ease(t, 5.85, 7.15)
  const angle = -0.68 + 0.16 * approach
  const tilt = 0.32 + 0.065 * approach
  const dodge = ease(t, 8.24, 8.67) - ease(t, 9.12, 9.52)
  const camera: Partial<Camera> = {
    angle: angle + (sideAngle - angle) * reveal,
    tilt: tilt + (sideElevation - tilt) * reveal,
    sceneScale: 0.76,
    labelOffsets: { 0: [0.8, -0.72], 1: [0.5, -0.94], [-1]: [0.68 - 1.23 * dodge, 1.05 - 0.3 * dodge] },
    rightAngle: ease(t, 4.86, 5.22) - ease(t, 5.83, 6.19),
  }
  // With the camera parked, vary both coefficients along an offset ellipse.
  // Keep the vector away from the sightline of the normal and the origin.
  const x = basisInput(t)
  return {
    example: 'A plane in 3D',
    controlsOpen: false,
    plot: 'Columns',
    x,
    cameras: [{}, camera],
    range: 2.55,
    // Clear the supporting construction while the normal crosses the second column.
    support: 1 - ease(t, 3.92, 4.4) + ease(t, 6.65, 7.13),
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
