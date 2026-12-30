import { examples, type Example } from './presets.ts'
import type { Camera } from './shared'
import type { Plot } from './playback'
import { isEntry, type Matrix, type Vec } from './math.ts'

export type SceneState = {
  trace?: boolean
  hideNull?: boolean
  a: Matrix
  x: Vec
  example: Example | null
  multiply: boolean
  layers: { dots: boolean; basis: boolean; projection: boolean }
  fixedRange: number
  plot: Plot
  swapped: boolean
  ratio: number
  cams: Camera[]
}

// Versioned, ASCII-only payload. Keep full precision for the matrix, especially
// near rank changes. Only the URL fragment carries a visitor's numbers.
const prefix = '#v1='
export function shareHash(state: SceneState) {
  const { a, x, example, multiply, layers, fixedRange, plot, swapped, ratio, cams } = state
  const mode = !multiply
    ? 'matrix'
    : layers.projection
      ? 'projection'
      : layers.basis
        ? 'basis'
        : layers.dots
          ? 'dots'
          : 'transform'
  const cameras = cams.map(({ angle, tilt, zoom, planeOnly, sceneScale }) => [
    angle,
    tilt,
    zoom,
    !!planeOnly,
    ...(sceneScale && sceneScale !== 1 ? [sceneScale] : []),
  ])
  const data = [a, x, mode, fixedRange, plot, swapped, ratio, cameras, example?.name ?? null]
  // Retain the reserved style slot in v1 so older links still load.
  if (state.hideNull) data.push(false, !!state.trace, true)
  else if (state.trace) data.push(false, true)
  return prefix + btoa(JSON.stringify(data)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

const within = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max
const vector = (v: unknown): v is Vec =>
  Array.isArray(v) && v.length >= 1 && v.length <= 3 && v.every(isEntry)

function validCamera(c: unknown) {
  return (
    Array.isArray(c) &&
    (c.length === 4 || (c.length === 5 && within(c[4], 0.1, 3))) &&
    within(c[0], -1e9, 1e9) &&
    within(c[1], -1.56, 1.56) &&
    within(c[2], 0.02, 50) &&
    typeof c[3] === 'boolean'
  )
}

export function readShare(hash: string): SceneState | null {
  if (!hash.startsWith(prefix) || hash.length > 2048) return null
  try {
    const data = JSON.parse(atob(hash.slice(prefix.length).replaceAll('-', '+').replaceAll('_', '/')))
    if (
      !Array.isArray(data) ||
      !(
        data.length === 9 ||
        (data.length === 10 && typeof data[9] === 'boolean') ||
        (data.length === 11 && typeof data[9] === 'boolean' && data[10] === true) ||
        (data.length === 12 &&
          typeof data[9] === 'boolean' &&
          typeof data[10] === 'boolean' &&
          data[11] === true) ||
        (data.length === 13 &&
          data[9] === false &&
          typeof data[10] === 'boolean' &&
          typeof data[11] === 'boolean' &&
          data[12] === true)
      )
    )
      return null
    const [a, x, mode, fixedRange, plot, swapped, ratio, cameras, name] = data
    if (
      !vector(x) ||
      (data[10] && x.length !== 2) ||
      !Array.isArray(a) ||
      a.length < 1 ||
      a.length > 3 ||
      !a.every((row) => vector(row) && row.length === x.length) ||
      !['matrix', 'basis', 'dots', 'projection', 'transform'].includes(mode) ||
      !within(fixedRange, 1, 1e20) ||
      !['Both', 'Joint', 'Rows', 'Columns'].includes(plot) ||
      (plot === 'Joint' && a.length !== x.length) ||
      typeof swapped !== 'boolean' ||
      !within(ratio, 0, 100) ||
      !Array.isArray(cameras) ||
      cameras.length !== 2 ||
      !cameras.every(validCamera)
    )
      return null
    const example =
      examples.find((e) => e.name === name && JSON.stringify(e.a) === JSON.stringify(a)) ?? null
    if (mode === 'projection' && example?.layer !== 'projection') return null
    return {
      ...(data[10] ? { trace: true } : {}),
      ...(data[11] ? { hideNull: true } : {}),
      a,
      x,
      example,
      multiply: mode !== 'matrix',
      layers: {
        dots: mode === 'dots' || mode === 'matrix',
        basis: mode === 'basis',
        projection: mode === 'projection',
      },
      fixedRange,
      plot,
      swapped,
      ratio,
      cams: cameras.map(([angle, tilt, zoom, planeOnly, sceneScale]) => ({
        angle,
        tilt,
        zoom,
        planeOnly,
        ...(sceneScale ? { sceneScale } : {}),
      })),
    }
  } catch {
    return null
  }
}
