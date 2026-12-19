import {
  add,
  cameraAxes,
  dot,
  eye,
  norm,
  scale,
  span,
  sub,
  unit,
  type Matrix,
  type Vec,
} from './math.ts'

const degrees = Math.PI / 180
export const homeView = { angle: 189 * degrees, tilt: 40 * degrees, zoom: 1 }
export const degreesPerSecond = 16
export const orbitSpeed = degreesPerSecond * degrees
export const pairedOrbitSpeed = 5 * degrees
const framing = 0.695

export const niceStep = (v: number) => {
  const decade = 10 ** Math.floor(Math.log10(v))
  return decade * ([1, 2, 5, 10].find((i) => decade * i >= v) ?? 10)
}

type View = { angle: number; tilt: number; framing?: number; perspective?: number }

// Anchor the grid to the horizontal intersection, regardless of vector order.
function planeAxes([a, b]: Matrix) {
  if (a.length === 2) return eye(2)
  if (Math.hypot(a[1], b[1]) < 1e-8)
    return [
      [1, 0, 0],
      [0, 0, 1],
    ]
  const u = unit(sub(scale(a, b[1]), scale(b, a[1])))
  const v = sub(scale(b, dot(a, u)), scale(a, dot(b, u)))
  return [u, v]
}

// Work in world units until the last step. All screen coordinates here are
// relative to the plot's centre. The camera looks at the origin.
export function projection3D(cam: View, size: number, shortSide: number) {
  const [right, down, eyeDirection] = cameraAxes(3, cam)
  const frame = cam.framing ?? framing
  const pixels = size * frame
  const inverseDistance = ((cam.perspective ?? 0.78) * pixels) / shortSide
  const depth = (v: Vec) => inverseDistance * dot(v, eyeDirection)
  // Limit magnification for edits outside the fitted volume, including tips
  // dragged right up to the camera. Never reverse the image behind the eye.
  const denominator = (v: Vec) => Math.max(0.1, 1 - depth(v))
  const gain = (v: Vec) => pixels / denominator(v)
  const flat = (v: Vec) => [dot(v, right), dot(v, down)]
  const project = (v: Vec) => scale(flat(v), gain(v))

  // A line through a tip need not be parallel to the same axis at the origin.
  function tangent(at: Vec, axis: Vec) {
    const shift = depth(at) < 0.9 ? depth(axis) : 0
    return scale(add(scale(flat(axis), pixels), scale(project(at), shift)), 1 / denominator(at))
  }
  function drag(at: Vec, diff: Vec, axis?: Vec) {
    if (!axis) return scale(add(scale(right, diff[0]), scale(down, diff[1])), 1 / gain(at))
    const dir = tangent(at, axis)
    const length = norm(dir)
    if (length < 1e-8) return [0, 0, 0]
    const t = dot(diff, dir) / (length * Math.max(length, gain(at) * 0.18))
    const k = depth(axis)
    const amount = t / Math.max(0.05, 1 + (t * k) / denominator(at))
    return scale(axis, depth(at) + k * amount < 0.9 && depth(at) < 0.9 ? amount : t)
  }
  // Intersect the pointer ray with the original plane. When the plane
  // is edge-on, keep only the visible component of the displacement.
  function dragInPlane(at: Vec, diff: Vec, normal: Vec) {
    const screen = add(project(at), diff)
    const flatPoint = scale(add(scale(right, screen[0]), scale(down, screen[1])), 1 / pixels)
    const ray = sub(eyeDirection, scale(flatPoint, inverseDistance))
    const divisor = dot(ray, normal)
    const facing = dot(eyeDirection, normal)
    if (Math.abs(divisor) > 0.05 && facing / divisor > 0.1) {
      return sub(sub(flatPoint, scale(ray, dot(flatPoint, normal) / divisor)), at)
    }
    const move = drag(at, diff)
    return sub(move, scale(normal, dot(move, normal)))
  }
  // Invert the projected fraction along a ray when snapping a dragged vector.
  function rayParameter(v: Vec, t: number) {
    const a = t / denominator(v)
    const divisor = 1 + a * depth(v)
    if (divisor <= 0) return NaN
    return (a * depth(v)) / divisor >= 0.9 ? a * 0.1 : a / divisor
  }

  // Keep the 3D grid and ticks in sync across devices and capture sizes.
  const step = niceStep((shortSide * 0.063) / size)
  const halfEdge = (0.51 * 0.88 * shortSide) / size
  function panel(basis: Matrix, opening = 1) {
    const [u, v] = planeAxes(basis)
    const at = (i: number, j: number) => project(add(scale(u, i * halfEdge), scale(v, j * halfEdge)))
    const corners = [at(-1, -opening), at(1, -opening), at(1, opening), at(-1, opening)]
    const grid: Vec[][] = []
    for (let i = -5; i <= 5; i++) {
      // Keep grid spacing fixed as the two edges unfold from the first row.
      if (Math.abs(i / 5) <= opening) grid.push([at(-1, i / 5), at(1, i / 5)])
      grid.push([at(i / 5, -opening), at(i / 5, opening)])
    }
    return { corners, grid, u, v }
  }

  function axes(normal?: Vec) {
    const facing = normal ? dot(normal, eyeDirection) : 0
    const radius = ((frame < 1 ? 0.399 : 0.438) * shortSide) / pixels
    const count = Math.min(60, Math.floor((radius - (0.01 * shortSide) / size) / step))
    return eye(3).flatMap((direction, index) =>
      [-1, 1].map((sign) => {
        const ray = scale(direction, sign)
        const end = project(scale(ray, radius))
        const ticks = Array.from({ length: count }, (_, i) => project(scale(ray, step * (i + 1))))
        const behind = !!normal && sign * normal[index] * facing < -1e-9
        return { index, end, ticks, positive: sign > 0, behind }
      }),
    )
  }

  function floor(width: number, height: number) {
    // Clip in world space before projecting. Extending an infinite screen
    // line would also draw the grid above the horizon at low elevations.
    const lines: Vec[][] = []
    const count = Math.min(90, Math.ceil((2 * Math.hypot(width, height)) / (step * size)))
    const extent = count * step
    function line(a: Vec, b: Vec) {
      const da = depth(a),
        db = depth(b)
      if (da >= 0.9 && db >= 0.9) return
      const cut = () => add(a, scale(sub(b, a), (0.9 - da) / (db - da)))
      const p = project(da >= 0.9 ? cut() : a)
      const q = project(db >= 0.9 ? cut() : b)
      if (
        p.some(
          (x, i) => x * q[i] > 0 && Math.min(Math.abs(x), Math.abs(q[i])) > (i ? height : width) / 2 + 1,
        )
      )
        return
      lines.push([p, q])
    }
    for (let i = -count; i <= count; i++) {
      const d = step * i
      line([-extent, 0, d], [extent, 0, d])
      line([d, 0, -extent], [d, 0, extent])
    }
    return lines
  }
  return {
    step,
    project,
    gain,
    tangent,
    drag,
    dragInPlane,
    rayParameter,
    panel,
    axes,
    floor,
    halfEdge,
    inverseDistance,
    pixels,
    flat,
  }
}

// The plane fixes the grid directions. Every vector can extend either edge
// without rotating the grid when a different vector becomes the longest.
export function spanPatch(vectors: Matrix, rank: number, spacing?: number) {
  if (rank !== 1 && rank !== 2) return null
  const longest = vectors.reduce((a, b) => (norm(a) >= norm(b) ? a : b))
  const radius = norm(longest)
  if (!radius) return null
  if (rank === 1) return { line: longest, corners: [longest, scale(longest, -1)] }

  const basis = span(vectors)
  if (basis.length < 2) return null
  const [u, v] = planeAxes(basis)
  const extent = (axis: Vec) => Math.max(...vectors.map((p) => Math.abs(dot(axis, p))))
  const w = extent(u),
    h = extent(v)
  const at = (i: number, j: number) => add(scale(u, i), scale(v, j))
  const corners = [at(-w, -h), at(w, -h), at(w, h), at(-w, h)]

  // Uncover more of a fixed lattice as the rectangle grows.
  const grid: Matrix[] = []
  const step = Math.max(spacing ?? radius / 6, radius / 48)
  const nx = Math.floor(w / step),
    ny = Math.floor(h / step)
  for (let i = -nx; i <= nx; i++) grid.push([at(i * step, -h), at(i * step, h)])
  for (let j = -ny; j <= ny; j++) grid.push([at(-w, j * step), at(w, j * step)])
  return { line: null, corners, grid }
}

// Clip the rear half of a normal to the projected convex polygon.
export function coveredFraction(end: Vec, corners: Matrix) {
  const cross = (a: Vec, b: Vec) => a[0] * b[1] - a[1] * b[0]
  let fraction = 1
  for (const [i, a] of corners.entries()) {
    const edge = sub(corners[(i + 1) % corners.length], a)
    const denominator = cross(end, edge)
    if (!denominator) continue
    const t = cross(a, edge) / denominator
    if (t >= 0) fraction = Math.min(fraction, t)
  }
  return fraction
}
