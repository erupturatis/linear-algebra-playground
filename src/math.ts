export type Vec = number[]
export type Matrix = Vec[]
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
  if (locked >= 0) {
    const nearest = tick(v[locked])
    if (Math.abs(v[locked] - nearest) > radius) return fallback
    return { value: v.map((t, k) => (k === locked ? nearest : t)), guide: null, label: 'Grid' }
  }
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
): Snap | null {
  const pointer = projectScreen(v)
  if (norm(pointer) <= pixels) return { value: zero(3), label: 'Origin', guide: null }
  let best: Snap | null = null
  let nearest = Infinity
  const screenUnit = Math.max(...eye(3).map((u) => norm(projectScreen(u))))
  for (const [i, vector] of [...others, ...eye(3)].entries()) {
    const isAxis = i >= others.length
    if (isAxis && !inPlane(vector, planeNormal)) continue
    const line = projectScreen(vector)
    const length = norm(line)
    // An almost end-on line gives an unstable depth from a small screen motion.
    if (length < 16 || length < norm(vector) * screenUnit * 0.18) continue
    let t = dot(pointer, line) / dot(line, line)
    const dist = norm(sub(pointer, scale(line, t)))
    if (dist > pixels * (isAxis ? 0.7 : 1)) continue
    if (rayParameter) t = rayParameter(vector, t)
    if (!Number.isFinite(t)) continue
    const point = Math.round(t * (isAxis ? 1 : 2)) / (isAxis ? 1 : 2)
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

// Preview large depth changes. The raw pointer position stays in its original
// plane until release, even if it crosses several lines during a drag.
export function freeDrag3D(
  v: Vec,
  others: Matrix,
  delta: (a: Vec) => Vec,
  scalePx: number,
  sticky: boolean,
  strength = 1,
  rayParameter?: (v: Vec, t: number) => number,
  planeNormal?: Vec,
) {
  const radius = Math.min(10 / scalePx, 0.23) * strength
  const hit =
    screenSnap(v, others, delta, (sticky ? 13 : 8) * strength, rayParameter, planeNormal) ??
    snap(v, others, radius, -1, 1, planeNormal)
  const preview = norm(sub(hit.value, v)) > radius * 1.5
  return { hit, preview }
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
export function plotRange(a: Matrix, x: Vec, multiply = true, paths = true) {
  const columns = transpose(a)
  const points = [...a, ...columns]
  if (multiply) {
    points.push(x, product(a, x))
    if (paths) points.push(...chain(columns, x))
  }
  return Math.max(1, ...points.map(norm)) * 1.05
}

// Interpolate the actual entries so every intermediate output is still A times x.
export function tweenMatrix(from: Matrix, to: Matrix, t: number) {
  return from.map((row, i) => row.map((v, j) => v + (to[i][j] - v) * t))
}

// A small deliberate nudge away from a snapped position should stay possible.
export const snapStrength = (pixels: number) => Math.min(1, Math.max(0, (pixels - 8) / 14))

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
