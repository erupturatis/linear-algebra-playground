import type { Camera } from './shared.tsx'
import { add, sub, scale, unit, transpose, product, spaces, type Matrix, type Vec } from './math.ts'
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
  'rank-collapse': 24,
  'shear-area': 16,
  shadow: 10,
  'projection-motion': 22,
  'projection-line': 20,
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
  if (name === 'shear-area') {
    const { matrix } = shearArea(t)
    return {
      example: 'Area-preserving shear',
      a: matrix,
      x: [1, 0],
      plot: 'Columns',
      range: 1.92,
    }
  }
  if (name === 'rank-collapse') {
    const { matrix } = rankCollapse(t)
    return {
      example: 'Identity',
      a: matrix,
      x: [1, 0],
      plot: 'Both',
      range: 1.72,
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
    case 'projection-line': {
      // Start partway through the arc so the loop joins in motion.
      const time = (t + 1.1) % lengths[name]
      const turn = (start: number, end: number) =>
        0.5 - 0.5 * Math.cos((Math.PI * (time - start)) / (end - start))
      // Coordinates along the column line and its perpendicular null line.
      let along = 2.12
      let height = 1.34
      if (time < 4) {
        along *= 1 - 2 * turn(0, 4)
        height += 1.04 * Math.sin((Math.PI * time) / 4) ** 2
      } else if (time < 7) {
        along *= -1
        height *= 1 - 2 * turn(4, 7)
      } else if (time < 11) {
        along *= 2 * turn(7, 11) - 1
        height *= -1
      } else if (time < 14) {
        along *= 1 - turn(11, 14)
        height = -height - 1.04 * (1 - (1 - turn(11, 14)) ** 2)
      } else if (time < 17) {
        along = 0
        height = 2.38 * (2 * turn(14, 17) - 1)
      } else {
        along *= 1 - (1 - turn(17, 20)) ** 2
        height += 1.04 * (1 - turn(17, 20))
      }
      return {
        ...base,
        example: 'Project onto a line',
        plot: 'Joint',
        range: 2.58,
        x: add(scale(unit([2, 1]), along), scale(unit([-1, 2]), height)),
      }
    }
    case 'projection-motion': {
      // In the plane x - 2y + z = 0, slide across two orthogonal directions.
      // Only the height above the plane disappears under projection.
      const across = unit([1, 0, -1])
      const along = unit([1, 1, 1])
      const normal = unit([-1, 2, -1])
      let lateral = 1.65
      let depth = -0.5
      let height = 1.7
      if (t < 4) {
        // Start mid-sweep, then ease into the stationary shadow.
        const q = Math.PI * (1 - t / 4) ** 1.4
        lateral *= Math.cos(q)
        depth += 1.95 * Math.sin(q)
      } else if (t < 8) {
        // One deliberate pass through the plane, then back above it.
        height -= 3.25 * Math.sin(((t - 4) * Math.PI) / 4) ** 2
      } else if (t < 12) {
        const q = (t - 8) / 4
        lateral *= Math.cos((Math.PI * q) / 2)
        depth += 1.45 * ease(t, 8, 12) - 0.8 * Math.sin(Math.PI * q) ** 2
        height += (2.56 - height) * ease(t, 8, 12)
      } else {
        // Sweep across the plane, returning to the opening input. Each
        // waypoint gives lateral position, depth and height two seconds apart.
        const path = [
          [0, 0.95, 2.56],
          [-1.6, 1.55, 1.25],
          [-1.35, -1.48, 1.45],
          [1.46, -1.35, 1.96],
          [1.4, 1.55, 0.85],
          [-1.65, -0.5, 1.7],
        ]
        // Cubic Hermite interpolation keeps velocity continuous at each turn.
        const q = (t - 12) / 2
        const i = Math.min(Math.floor(q), path.length - 2)
        const u = q - i
        const tangent = (k: number) => {
          if (k === 0) return [(-1.65 * Math.PI) / 4, 0, 0]
          if (k === path.length - 1) return [0, -1.95 * 0.7 * Math.PI, 0]
          return scale(sub(path[k + 1], path[k - 1]), 0.5)
        }
        const blend = u * u * (3 - 2 * u)
        const position = add(scale(path[i], 1 - blend), scale(path[i + 1], blend))
        const bend = add(scale(tangent(i), u * (1 - u) ** 2), scale(tangent(i + 1), u * u * (u - 1)))
        ;[lateral, depth, height] = add(position, bend)
      }
      return {
        ...base,
        example: 'Project onto a plane',
        plot: 'Joint',
        range: 2,
        x: add(add(scale(across, lateral), scale(along, depth)), scale(normal, height)),
        cameras: [{ angle: 3.19 + t * 0.07, tilt: 0.16 + 0.09 * Math.sin(phase) }, {}],
      }
    }
    case 'shadow': {
      // p=(1.65,.3,-1.05) lies in the plane.
      // During the middle passage only the normal component changes.
      const k = ease(t, 0, 2.1) - ease(t, 7.9, 10)
      const n = 0.82 - 1.6 * ease(t, 2.25, 4.7) + 1.6 * ease(t, 5.25, 7.8)
      const camera = { angle: 0.03 + 0.43 * k, tilt: -0.1 + 0.23 * k, sceneScale: 0.84 }
      return {
        ...base,
        example: 'Project onto a plane',
        plot: 'Joint',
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

// The image lies in z=x+y and loses its second direction at collapse.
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

const rank2Sides2D = spaces([
  [1, 0],
  [0, 1],
]).sides
const rank1Sides2D = spaces([
  [1, 1],
  [0, 0],
]).sides
const sampleCircle = Array.from({ length: 16 }, (_, i) => {
  const q = (tau * i) / 16
  return [Math.cos(q), Math.sin(q)]
})

export function rankCollapse(t: number) {
  const duration = lengths['rank-collapse']
  // Calm 24s (6 x 4s bars of score.wav) so viewers have time to both read and watch:
  // Beat 1 (0–4.5s): identical circles, 1-to-1.
  // Beat 2 (4.5–10.0s): slow stretch to ellipse (4.5–6.8s), hold on ellipse (6.8–8.6s), collapse to 1D (8.6–10.0s).
  // Beat 3 (10.0–18.5s): long 8.5s hold at rank 1 with red null space + extended dotted parallel lines.
  // Beat 4 (18.5–24.0s): brief pause on non-invertible, then calm reopen (19.3–22.4s) & settle.
  const toEllipse = 0.58 * ease(t, 4.5, 6.8)
  const toLine = 0.42 * ease(t, 8.6, 10.0)
  const reopen = ease(t, 19.3, 22.4)
  const squeeze = toEllipse + toLine - reopen
  const alpha = (Math.PI / 2) * squeeze
  // Columns c1 = [1, 0] and c2 = [sin(alpha), cos(alpha)] swing together like scissors.
  const matrix: Matrix = [
    [1, Math.sin(alpha)],
    [0, Math.cos(alpha)],
  ]
  const outputs = sampleCircle.map((p) => product(matrix, p))
  // Slow, meditative 2 revolutions in 24s = 12s per circle = 0.75s per dot.
  const activePos = ((t / duration) * 2 * sampleCircle.length + 1) % sampleCircle.length
  const pairReveal = ease(t, 10.1, 11.0) - ease(t, 18.7, 19.35)
  const rankMotion =
    t >= 10.0 && t < 11.0
      ? [0, 1].map((side) => ({ from: rank2Sides2D[side], progress: ease(t, 10.0, 11.0) }))
      : t >= 19.3 && t < 20.3
        ? [0, 1].map((side) => ({ from: rank1Sides2D[side], progress: ease(t, 19.3, 20.3) }))
        : null
  return {
    matrix,
    squeeze,
    activePos,
    pairReveal,
    rankMotion,
    samples: [sampleCircle, outputs] as [Matrix, Matrix],
  }
}

export function shearArea(t: number) {
  // Starts at k=0 with immediate rightward velocity (no static pause at t=0),
  // sweeps +1.55 -> -1.55 -> +1.25 (during proof), and settles cleanly back at k=0 (original square).
  const u1 = Math.max(0, Math.min(1, t / 3.8))
  const outRight = Math.sin((Math.PI / 2) * u1)
  const k =
    1.55 * outRight - 3.1 * ease(t, 3.8, 7.9) + 2.8 * ease(t, 7.9, 12.6) - 1.25 * ease(t, 12.6, 15.2)
  const proofGlow = ease(t, 8.0, 8.9) - ease(t, 12.6, 13.4)
  const matrix: Matrix = [
    [1, k],
    [0, 1],
  ]
  return { k, proofGlow, matrix }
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
