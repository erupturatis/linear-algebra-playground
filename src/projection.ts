import { add, cameraAxes, dot, eye, norm, scale, sub, unit, type Matrix, type Vec } from './math.ts'

const degrees = Math.PI / 180
export const homeView = { angle: 189 * degrees, tilt: 40 * degrees, zoom: 1 }
export const degreesPerSecond = 3
export const radiansPerPixel = 0.009
export const orbitSpeed = degreesPerSecond * degrees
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

  // Return the screen-space interval of the shaft behind the visible plane.
  // A translated arrow can cross the plane partway along its length.
  function hiddenInterval(from: Vec, to: Vec, normal: Vec, corners: Matrix) {
    const facing = dot(eyeDirection, normal)
    if (Math.abs(facing) < 1e-9) return null
    const distance = (v: Vec) => dot(v, normal) * Math.sign(facing)
    const a = distance(from)
    const b = distance(to)
    if (Math.min(a, b) >= -1e-9) return null
    let start = 0
    let end = 1
    if (a > 0 || b > 0) {
      // Weight by camera depth before interpolating on the projected line.
      const cut = (a * denominator(to)) / (a * denominator(to) - b * denominator(from))
      if (a > 0) start = cut
      else end = cut
    }
    const p = project(from)
    const q = project(to)
    // Clip to each inward half-plane. The grid contains the origin.
    for (const [i, corner] of corners.entries()) {
      const [dx, dy] = sub(corners[(i + 1) % corners.length], corner)
      const edge = (v: Vec) => dx * (v[1] - corner[1]) - dy * (v[0] - corner[0])
      const sign = Math.sign(edge([0, 0]))
      const x = edge(p) * sign
      const y = edge(q) * sign
      if (x < 0 && y < 0) return null
      if (x < 0) start = Math.max(start, x / (x - y))
      if (y < 0) end = Math.min(end, x / (x - y))
    }
    return end > start ? [start, end] : null
  }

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
    hiddenInterval,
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

// A finite window on an unbounded space. Its size depends only on the
// camera. Changing generators within the same span leaves it in place.
export type SpanBoxGeometry = { axes: Matrix; radii: Vec }
export type SpanShape = { corners: Matrix; line?: Vec; grid?: Matrix[]; box?: SpanBoxGeometry }

const cross3 = (a: Vec, b: Vec) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const cubeScale = 0.68
export const gridHalfCount = 5

function boxShape(axes: Matrix, radii: Vec) {
  const [u, v, w] = axes.map((a, i) => scale(a, radii[i]))
  const corners = [scale(w, -1), w].flatMap((c) => [
    sub(sub(c, u), v),
    sub(add(c, u), v),
    add(add(c, u), v),
    add(sub(c, u), v),
  ])
  return { corners, box: { axes, radii } }
}

// The same cube has 24 equivalent orientations. Choose the one that turns
// least from the square. A different ordering of the rows must not spin it.
export function extrudePlane(plane: Matrix, radius: number, amount: number) {
  const [u, v] = planeAxes(plane)
  const n = cross3(u, v)
  const world = eye(3)
  let score = -Infinity
  let frame: Matrix = []
  let thickness = 0
  for (let k = 0; k < 3; k++) {
    const i = (k + 1) % 3,
      j = (k + 2) % 3
    for (const a of [u, v])
      for (const sign of [-1, 1])
        for (const face of [-1, 1]) {
          const x = scale(a, sign),
            z = scale(n, face),
            y = cross3(z, x)
          // Maximizing the trace minimizes the angle of a proper rotation.
          const candidate = x[i] + y[j] + z[k]
          if (candidate <= score + 1e-10) continue
          score = candidate
          frame[i] = x
          frame[j] = y
          frame[k] = z
          thickness = k
        }
  }
  // Rodrigues rotation keeps all faces rectangular. Grow in the original
  // normal direction first, then settle the box onto the world axes.
  const [a, b, c] = frame
  const axis = unit([b[2] - c[1], c[0] - a[2], a[1] - b[0]])
  const angle = Math.acos(Math.min(1, (score - 1) / 2)) * (1 - amount * amount * (2 - amount))
  const cos = Math.cos(angle),
    sin = Math.sin(angle)
  const axes = world.map((e) =>
    add(add(scale(e, cos), scale(cross3(axis, e), sin)), scale(axis, dot(axis, e) * (1 - cos))),
  )
  const halfSide = radius * (1 - (1 - cubeScale) * amount)
  const radii = [halfSide, halfSide, halfSide]
  radii[thickness] = radius * cubeScale * amount
  return { ...boxShape(axes, radii), thickness, amount }
}

export function fixedSpan(basis: Matrix, radius: number, flatStep?: number): SpanShape | null {
  if (!basis.length) return null
  if (basis.length === 1) {
    const line = scale(unit(basis[0]), radius * 1.14)
    return { line, corners: [line, scale(line, -1)] }
  }
  if (basis.length === 3) {
    return boxShape(eye(3), Array(3).fill(radius * cubeScale))
  }
  const [u, v] = planeAxes(basis)
  const at = (i: number, j: number) => add(scale(u, i), scale(v, j))
  const corners = [at(-radius, -radius), at(radius, -radius), at(radius, radius), at(-radius, radius)]
  const grid: Matrix[] = []
  const step = flatStep ?? radius / gridHalfCount
  const count = flatStep ? Math.floor(radius / step) : gridHalfCount
  for (let i = -count; i <= count; i++) {
    const t = i * step
    grid.push([at(t, -radius), at(t, radius)], [at(-radius, t), at(radius, t)])
  }
  return { corners, grid }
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
