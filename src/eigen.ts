import { dot, eye, norm, product, scale, sub, unit, type Matrix, type Vec } from './math.ts'

// Roots of the centered characteristic polynomial for the editor's 2×2 and
// 3×3 matrices. Only real eigenspaces have directions to draw.
function roots(a: Matrix) {
  const n = a.length
  const center = a.reduce((s, r, i) => s + r[i], 0) / n
  const m = a.map((r, i) => r.map((v, j) => (i === j ? v - center : v)))
  const [u, v, w] = m
  if (n === 2) {
    const d = u[0] ** 2 + u[1] * v[0]
    return d < 0 ? [] : [center + Math.sqrt(d), center - Math.sqrt(d)]
  }
  // t³ − 3pt − 2q = 0
  const p = (u[0] ** 2 + v[1] ** 2 + w[2] ** 2 + 2 * (u[1] * v[0] + u[2] * w[0] + v[2] * w[1])) / 6
  const q =
    (u[0] * (v[1] * w[2] - v[2] * w[1]) -
      u[1] * (v[0] * w[2] - v[2] * w[0]) +
      u[2] * (v[0] * w[1] - v[1] * w[0])) /
    2
  const d = q * q - p ** 3
  const tolerance = 64 * Number.EPSILON * (q * q + Math.abs(p ** 3))
  if (d > tolerance) {
    const t = Math.cbrt(q + (q < 0 ? -1 : 1) * Math.sqrt(d))
    return [center + t + p / t]
  }
  if (Math.abs(d) <= tolerance) return [center + 2 * Math.cbrt(q), center - Math.cbrt(q)]
  const theta = Math.acos(Math.max(-1, Math.min(1, q / p ** 1.5))) / 3
  return [0, 1, 2].map((k) => center + 2 * Math.sqrt(p) * Math.cos(theta - (2 * k * Math.PI) / 3))
}

export function eigenLines(a: Matrix) {
  const n = a.length
  if (n < 2 || a[0].length !== n) return []
  const size = Math.max(...a.map(norm))
  if (!size) return []
  const m = a.map((row) => scale(row, 1 / size))
  const lines: Matrix = []
  for (const lambda of roots(m)) {
    const rows = m.map((r, i) => sub(r, scale(eye(n)[i], lambda)))
    // Obtain a perpendicular to the best-conditioned independent rows.
    // A whole plane of eigenvectors has no preferred direction.
    const candidates =
      n === 2
        ? rows.map(([x, y]) => [-y, x])
        : rows.map(([x, y, z], i) => {
            const [u, v, w] = rows[(i + 1) % 3]
            return [y * w - z * v, z * u - x * w, x * v - y * u]
          })
    const best = candidates.reduce((a, b) => (norm(a) > norm(b) ? a : b))
    if (norm(best) < 1e-12) continue
    const direction = unit(best)
    if (norm(sub(product(m, direction), scale(direction, lambda))) > 1e-9) continue
    if (!lines.some((line) => Math.abs(dot(line, direction)) > 1 - 1e-12)) lines.push(direction)
  }
  return lines
}

export function eigenvalue(x: Vec, b: Vec, a: Matrix) {
  if (!norm(x)) return null
  const lambda = dot(x, b) / dot(x, x)
  const tol = 1e-10 * Math.max(...a.map(norm))
  return norm(sub(b, scale(x, lambda))) <= tol * norm(x) ? (Math.abs(lambda) < tol ? 0 : lambda) : null
}

// Snap in screen pixels and recover the real point on the line. In 3D a
// vector can look parallel on screen without actually being parallel.
export function snapEigen(
  v: Vec,
  lines: Matrix,
  delta: (p: Vec) => Vec,
  pixels: number,
  ray?: (u: Vec, t: number) => number,
) {
  const screen = delta(v)
  if (norm(screen) <= pixels) return null
  let nearest = pixels,
    snapped: Vec | null = null
  for (const u of lines) {
    const axis = delta(u)
    if (norm(axis) < 1e-6) continue
    let t = dot(axis, screen) / dot(axis, axis)
    const gap = norm(sub(screen, scale(axis, t)))
    if (gap > nearest) continue
    if (ray) t = ray(u, t)
    if (!Number.isFinite(t) || (ray && Math.abs(t) > 4 * norm(v))) continue
    snapped = scale(u, t)
    nearest = gap
  }
  return snapped
}
