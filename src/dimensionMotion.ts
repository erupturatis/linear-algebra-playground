import { product, transpose, type Matrix, type Vec } from './math.ts'
import type { Camera } from './shared.tsx'
import { circleTrace } from './motions.ts'

type Diagram = { a: Matrix; x: Vec; range: number; cams: Camera[]; trace: boolean }
export const smooth = (p: number) => {
  const t = Math.min(1, Math.max(0, p))
  return t * t * (3 - 2 * t)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

// The entry editor and history hold the final matrix throughout. Draw the
// changed coordinate in a common 3D frame until its depth reaches zero.
export function dimensionFrame(before: Diagram, after: Diagram, progress: number) {
  const columns = before.x.length !== after.x.length
  const side = columns ? 0 : 1
  const expanding = (columns ? after.x.length : after.a.length) === 3
  const flat = expanding ? before : after
  const spatial = expanding ? after : before
  const u = smooth(progress)
  const depth = expanding ? u : 1 - u
  const camera = spatial.cams[side]
  const angle = Math.atan2(Math.sin(camera.angle), Math.cos(camera.angle))
  const tilt = Math.atan2(Math.sin(camera.tilt), Math.cos(camera.tilt))
  const cams = after.cams.slice()
  cams[side] = {
    angle: angle * depth,
    tilt: tilt * depth,
    zoom: lerp(flat.cams[side].zoom / 0.695, camera.zoom, depth),
    perspective: (camera.perspective ?? 0.78) * depth,
  }
  const a = spatial.a.map((row, i) => row.map((v, j) => ((columns ? j : i) === 2 ? depth * v : v)))
  const x = spatial.x.map((v, i) => (columns && i === 2 ? depth * v : v))
  const range = 1 / lerp(1 / before.range, 1 / after.range, u)
  const path =
    before.trace && columns && expanding && progress < 0.38
      ? circleTrace(before.a, before.x).map((curve, i) => ({
          points: i === 0 ? curve.map((p) => [...p, 0]) : curve,
          opacity: 1 - smooth(progress / 0.38),
        }))
      : undefined
  return { a, x, range, cams, path, b: product(a, x), cols: transpose(a) }
}
