export type Vec = number[]
export type Matrix = Vec[]
// Every value the editor accepts must survive a share-link round trip.
export const isEntry = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9
// Accept decimal or scientific notation and a single fraction. Never
// approximate an entered decimal by a fraction: that can change the rank.
export function parseEntry(raw: string) {
  const parts = raw
    .replace(/−/g, '-')
    .replaceAll(',', '.')
    .split('/')
    .map((s) => s.trim())
  if (
    parts.length > 2 ||
    parts.some(
      (s) => !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(s) || !Number.isFinite(Number(s)),
    )
  )
    return null
  const value = Number(parts[0]) / Number(parts[1] ?? 1)
  return isEntry(value) && (value === 0 || Math.abs(value) >= 1e-12) ? value : null
}

// Keep short fractions legible when rounding would hide precision.
export function fractionLabel(value: number) {
  if (Number(value.toPrecision(4)) === value) return
  for (let d = 2; d <= 24; d++) {
    const n = Math.round(value * d)
    if (n / d === value && Math.abs(n) < 1000) return n + '/' + d
  }
}
export const range = (n: number) => Array.from({ length: n }, (_, i) => i)
export const axis = (n: number, k: number) => range(n).map((i) => Number(i === k))
export const zero = (n: number) => axis(n, -1)
export const eye = (n: number) => range(n).map((i) => axis(n, i))
export const transpose = (a: Matrix) => a[0].map((_, i) => a.map((row) => row[i]))
export const add = (a: Vec, b: Vec) => a.map((v, i) => v + b[i])
export const sub = (a: Vec, b: Vec) => a.map((v, i) => v - b[i])
export const scale = (a: Vec, t: number) => a.map((v) => v * t)
export const dot = (a: Vec, b: Vec) => a.reduce((s, v, i) => s + v * b[i], 0)
export const norm = (a: Vec) => Math.hypot(...a)
export const unit = (a: Vec) => (norm(a) ? scale(a, 1 / norm(a)) : zero(a.length))
export const product = (a: Matrix, x: Vec) => a.map((r) => dot(r, x))
export const round = (x: number, digits = 12) => Number(x.toPrecision(digits))
export const project = (v: Vec, basis: Matrix) =>
  basis.reduce((p, u) => add(p, scale(u, dot(v, u))), zero(v.length))
export const foot = (v: Vec, r: Vec) => project(v, [unit(r)])
export function chain(vectors: Matrix, x: Vec) {
  const sums = [zero(vectors[0].length)]
  vectors.forEach((v, i) => sums.push(add(sums[i], scale(v, x[i]))))
  return sums
}
function reject(v: Vec, basis: Matrix) {
  // A second pass keeps the small residual orthogonal near a rank change.
  for (let pass = 0; pass < 2; pass++) for (const u of basis) v = sub(v, scale(u, dot(v, u)))
  return v
}
function extend(vectors: Matrix, initial: Matrix, count: number, tol: number) {
  const basis = [...initial]
  while (basis.length < count) {
    const choices = vectors.map((v) => reject(v, basis))
    const best = choices.reduce((a, b) => (norm(a) >= norm(b) ? a : b))
    if (norm(best) <= tol) break
    basis.push(unit(best))
  }
  return basis
}
export function span(vectors: Matrix) {
  if (!vectors.length) return []
  const tol = Math.max(...vectors.map(norm)) * Number.EPSILON * 32
  return extend(vectors, [], Math.min(vectors.length, vectors[0].length), tol)
}
export function spaces(a: Matrix) {
  const bases = [span(a), span(transpose(a))]
  const rank = Math.min(...bases.map((b) => b.length))
  const sides = bases.map((b, i) => {
    const d = i === 0 ? a[0].length : a.length
    const basis = b.slice(0, rank)
    return { basis, complement: extend(eye(d), basis, d, 0).slice(rank) }
  })
  return { rank, sides }
}
export function replaceVector(a: Matrix, side: number, i: number, v: Vec) {
  return side === 0
    ? a.map((row, j) => (j === i ? v : row))
    : a.map((row, j) => row.map((t, k) => (k === i ? v[j] : t)))
}
export type Snap = { value: Vec; guide: Vec | null; label: string }
// A constrained drag can only snap to points in the original plane.
const inPlane = (p: Vec, normal?: Vec) =>
  !normal || Math.abs(dot(p, normal)) <= 16 * Number.EPSILON * norm(p)

// A handle intersects the target direction at one point. Projecting
// orthogonally instead would also move the coordinate that must stay fixed.
function snap2D(v: Vec, others: Matrix, radius: number, locked: number, grid: Vec): Snap {
  if (norm(v) <= radius && (locked < 0 || !v[1 - locked]))
    return { value: [0, 0], guide: null, label: 'Origin' }
  let best: Snap = { value: v, guide: null, label: '' }
  let distance = radius
  function offer(value: Vec, guide: Vec | null, label: string) {
    const delta = norm(sub(value, v))
    if (delta <= distance) {
      best = { value, guide, label }
      distance = delta
    }
  }
  if (locked >= 0) grid[1 - locked] = v[1 - locked]
  offer(grid, null, 'Grid')
  function align(direction: Vec, label: string) {
    if (locked >= 0) {
      const fixed = 1 - locked
      if (!direction[fixed]) return
      const value = v.slice()
      value[locked] = v[fixed] * (direction[locked] / direction[fixed])
      offer(value, direction, label)
    } else {
      // Preserve exact grid intersections that also lie on the target.
      const [x, y] = direction
      const onGridLine = grid[0] * y === grid[1] * x && norm(sub(grid, v)) <= radius
      offer(onGridLine ? grid : foot(v, direction), direction, label)
    }
  }
  if (locked < 0) {
    align([1, 0], 'Axis')
    align([0, 1], 'Axis')
  }
  for (const [x, y] of others) {
    if (!x && !y) continue
    align([-y, x], 'Perpendicular')
    align([x, y], 'Parallel')
  }
  return best
}

// Intersect the one movable coordinate with each reachable target.
// A projection onto a plane would move the other two coordinates too.
function snapHandle3D(v: Vec, others: Matrix, k: number, tick: number, radius: number): Snap {
  let hit: Snap = { value: v, guide: null, label: '' }
  let nearest = radius
  function offer(coordinate: number, label: string, guide: Vec | null = null) {
    const distance = Math.abs(v[k] - coordinate)
    if (!(distance <= nearest)) return
    const value = v.slice()
    value[k] = coordinate || 0
    hit = { value, label, guide }
    nearest = distance
  }
  offer(tick, 'Grid')
  const rows = others.filter((r) => norm(r) > 0)
  for (const r of rows) {
    if (r[k]) offer(v[k] - dot(v, r) / r[k], 'Perpendicular')
  }
  const basis = span(rows)
  if (basis.length === 2) {
    const [a, b] = basis
    const normal = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    if (Math.abs(normal[k]) > 1e-10) offer(v[k] - dot(v, normal) / normal[k], 'In plane')
  }
  for (const r of rows) {
    const i = (k + 1) % 3,
      j = (k + 2) % 3
    const pivot = Math.abs(r[i]) > Math.abs(r[j]) ? i : j
    if (!r[pivot]) continue
    const aligned = scale(r, v[pivot] / r[pivot])
    if (Math.abs(aligned[i] - v[i]) + Math.abs(aligned[j] - v[j]) <= 16 * Number.EPSILON * norm(v))
      offer(aligned[k], 'Parallel', r)
  }
  if (v.every((t, i) => i === k || t === 0)) offer(0, 'Origin')
  return hit
}

export function snap(
  v: Vec,
  others: Matrix,
  radius: number,
  locked = -1,
  step = 1,
  planeNormal?: Vec,
): Snap {
  const fallback = { value: v, guide: null, label: '' }
  if (!radius) return fallback
  const tick = (value: number) => round(Math.round(value / step) * step)
  if (v.length === 2) return snap2D(v, others, radius, locked, v.map(tick))
  if (v.length === 3 && locked >= 0) return snapHandle3D(v, others, locked, tick(v[locked]), radius)
  const acceptable = (w: Vec) => norm(sub(v, w)) <= radius && inPlane(w, planeNormal)
  const origin = zero(v.length)
  if (acceptable(origin)) return { value: origin, guide: null, label: 'Origin' }
  const candidates: Snap[] = []
  const offer = (value: Vec, guide: Vec, label: string) => {
    if (acceptable(value)) candidates.push({ value, guide, label })
  }
  const whole = v.map(tick)
  const base = acceptable(whole) ? whole : v
  if (v.length > 1) {
    const all = span(others)
    for (const r of others.filter((r) => norm(r) > 0)) {
      const u = unit(r)
      const t = round(dot(base, u) / norm(r))
      offer(scale(r, t), r, 'Parallel')
    }
    if (!planeNormal && all.length === 2 && v.length === 3) {
      const w = project(base, all)
      offer(w, w, 'In plane')
    }
    for (const r of others.filter((r) => norm(r) > 0)) {
      const w = sub(base, foot(base, r))
      offer(w, w, 'Perpendicular')
    }
  }
  if (acceptable(whole)) offer(whole, whole, 'Grid')
  candidates.sort((a, b) => norm(sub(a.value, v)) - norm(sub(b.value, v)))
  const best = candidates[0]
  if (best) return best
  for (const u of eye(v.length)) {
    const w = foot(v, u)
    if (acceptable(w)) return { value: w, guide: u, label: 'Axis' }
  }
  return fallback
}

// A free 3D drag preserves depth. Near a visible line, solve for a point
// on the actual 3D line so apparent alignment can become exact alignment.
export function screenSnap(
  v: Vec,
  others: Matrix,
  projectScreen: (a: Vec) => Vec,
  pixels: number,
  rayParameter?: (v: Vec, t: number) => number,
  planeNormal?: Vec,
  held?: Vec,
  axisStep = 1,
): Snap | null {
  const pointer = projectScreen(v)
  if (norm(pointer) <= pixels) return { value: zero(3), label: 'Origin', guide: null }
  let best: Snap | null = null
  let nearest = Infinity
  const screenUnit = Math.max(...eye(3).map((u) => norm(projectScreen(u))))
  for (const [i, vector] of [...others, ...eye(3)].entries()) {
    const isAxis = i >= others.length
    if (!inPlane(vector, planeNormal)) continue
    const line = projectScreen(vector)
    const length = norm(line)
    // An almost end-on line gives an unstable depth from a small screen motion.
    if (length < 16 || length < norm(vector) * screenUnit * 0.18) continue
    let t = dot(pointer, line) / dot(line, line)
    const dist = norm(sub(pointer, scale(line, t)))
    // Widen the exit band only for the line already caught.
    const holding = held && held.every((x, j) => x === vector[j])
    const tolerance = pixels * (isAxis ? 0.75 : 1) + (holding ? 4 : 0)
    if (dist > tolerance) continue
    if (rayParameter) t = rayParameter(vector, t)
    if (!Number.isFinite(t)) continue
    const interval = isAxis ? axisStep : 0.5
    const point = Math.round(t / interval) * interval
    if (norm(sub(projectScreen(scale(vector, t)), projectScreen(scale(vector, point)))) < pixels)
      t = point
    const value = scale(vector, round(t))
    // Break visually close ties by depth, then prefer another vector over an axis.
    const score = dist + Math.min(norm(sub(v, value)), 1) * 2 + (isAxis ? 1 : 0)
    if (score >= nearest) continue
    nearest = score
    best = { value, guide: vector, label: isAxis ? 'Axis' : 'Parallel' }
  }
  return best
}

export const freeSnapRadius = (scalePx: number, pixels = 10) => Math.min(pixels / scalePx, 0.23)

// A screen-space hit also determines depth. Apply that exact point live,
// always computing the next raw position from the original drag anchor.
export function freeDrag3D(
  v: Vec,
  others: Matrix,
  delta: (v: Vec) => Vec,
  scalePx: number,
  pixels = 10,
  rayParameter?: (v: Vec, t: number) => number,
  planeNormal?: Vec,
  held?: Vec,
  step = 1,
) {
  return (
    screenSnap(v, others, delta, pixels, rayParameter, planeNormal, held, step) ??
    snap(v, others, freeSnapRadius(scalePx, pixels), -1, step, planeNormal)
  )
}

// Each coordinate of a row belongs to one column, and conversely.
export function changedCoordinates(start: Vec, current: Vec) {
  return current.flatMap((value, i) => (value === start[i] ? [] : [i]))
}

// Remember trimmed cells so a size step can be reversed without losing edits.
export function resizeEntries(
  a: Matrix,
  x: Vec,
  rows: number,
  columns: number,
  previous?: { a: Matrix; x: Vec },
) {
  const stored = {
    a: range(3).map((i) => range(3).map((j) => a[i]?.[j] ?? previous?.a[i]?.[j] ?? Number(i === j))),
    x: range(3).map((j) => x[j] ?? previous?.x[j] ?? 1),
  }
  return {
    a: stored.a.slice(0, rows).map((row) => row.slice(0, columns)),
    x: stored.x.slice(0, columns),
    stored,
  }
}

// A single world radius for both plots, including intermediate column sums.
// Sample only on load or explicit fit, never while editing or orbiting.
export function plotRange(a: Matrix, x: Vec, multiply = true, paths = true, trace = false) {
  const columns = transpose(a)
  const points = [...a, ...columns]
  let traceRadius = 0
  if (multiply) {
    points.push(x, product(a, x))
    if (paths) points.push(...chain(columns, x))
    if (trace && columns.length === 2) {
      // The longest radius of the image of the circle is |x| times the
      // largest singular value of A. AᵀA is just 2×2, even for 3D output.
      const [u, v] = columns
      const p = dot(u, u),
        q = dot(v, v)
      traceRadius = norm(x) * Math.sqrt((p + q + Math.hypot(p - q, 2 * dot(u, v))) / 2)
    }
  }
  return Math.max(1, traceRadius, ...points.map(norm)) * 1.05
}

// Interpolate the actual entries so every intermediate output is still A times x.
export function tweenMatrix(from: Matrix, to: Matrix, t: number) {
  return from.map((row, i) => row.map((v, j) => v + (to[i][j] - v) * t))
}

// Shared conversion for entry scrubbing and the pointer path used to reproduce it.
export const cellStepPixels = 5
export const cellStep = (fine: boolean) => (fine ? 0.01 : 0.1)

// Separate tap slop from snapping. Once a drag starts, use the whole target.
export const snapPixels = (touch: boolean) => (touch ? 14 : 10)

// Compare actual coordinates, never the projected positions on the screen.
export function equalVectorIndices(vectors: Matrix, index: number) {
  return vectors.flatMap((v, i) => (v.every((value, k) => value === vectors[index][k]) ? [i] : []))
}

// Screen right, screen down, and (in 3D) the direction toward the viewer.
export function cameraAxes(d: number, { angle: a, tilt: t }: { angle: number; tilt: number }) {
  if (d < 3) return [axis(d, 0), scale(axis(d, 1), -1)]
  return [
    [Math.cos(a), 0, -Math.sin(a)],
    [Math.sin(a) * Math.sin(t), -Math.cos(t), Math.cos(a) * Math.sin(t)],
    [Math.sin(a) * Math.cos(t), Math.sin(t), Math.cos(a) * Math.cos(t)],
  ]
}
