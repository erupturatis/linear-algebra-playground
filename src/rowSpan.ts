import { dependentRows, dependentInput } from './presets.ts'
import { add, scale, spaces, transpose, product } from './math.ts'

// The first row is horizontal, so the existing plane grid opens along it.
// The normal (4, 9, 6) faces the fixed (1, 1, 1) view, with the top edge farther away.
const r1 = [-3, 0, 2]
const r2 = [0, 2, -3]
export const rows = [r1, r2, add(r1, r2)]
export const duration = 5
export const actionIntroDuration = 9
export const actionRows = dependentRows
export const rowRange = 3.35
const ease = (t: number, a: number, b: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return x * x * x * (10 + x * (6 * x - 15))
}

function frameGeometry(matrix: number[][], lengths: number[]) {
  const vectors = matrix.map((v, i) => scale(v, lengths[i]))
  const { rank, sides } = spaces(vectors)
  return { vectors, rank, ...sides[0], lengths }
}

export function rowSpanAt(t: number) {
  // Overlap the eased tails so each row starts just as the last one settles.
  const lengths = [ease(t, 0, 0.9), ease(t, 0.78, 1.86), ease(t, 1.72, 2.7)]
  return {
    ...frameGeometry(rows, lengths),
    plane: lengths[1],
    line: lengths[0],
    guides: ease(t, 1.8, 2.64),
    guideOpacity: 0.72 * ease(t, 1.8, 2.16) * (1 - ease(t, 2.85, 3.75)),
    camera: { angle: Math.PI / 4, tilt: Math.atan(1 / Math.sqrt(2)), zoom: 1.17 },
  }
}
export type RowSpanFrame = ReturnType<typeof rowSpanAt | typeof collapseAt | typeof volumeAt>

// Keep the first row fixed. The other tips move in parallel, losing
// their shared perpendicular component together and landing on opposite rays.
export const rowsReady = 3.3
const collapseStart = rowsReady + 0.65
const collapseSeconds = 2.4
export const collapseDuration = collapseStart + collapseSeconds + 1.15
export function collapseAt(t: number) {
  const lengths = [ease(t, -0.12, 1.2), ease(t, 1, 2.36), ease(t, 2.14, rowsReady)]
  // Anchor the orbit and collapse to the completed plane so the reveal can be retimed independently.
  const elapsed = t - rowsReady
  // Smoothstep in the remaining distance keeps the tips moving until contact.
  const remaining = Math.max(0, Math.min(1, 1 - (t - collapseStart) / collapseSeconds))
  const height = remaining * remaining * (3 - 2 * remaining)
  const first = [-3, 0, 1.5]
  const lift = scale([-0.5, 3, -1], height)
  const second = add(scale(first, -0.5), lift)
  const frame = frameGeometry([first, second, add(first, second)], lengths)
  return {
    ...frame,
    contact: 1 - ease(height, 0, 0.1),
    line: lengths[0],
    plane: frame.rank === 2 ? height * lengths[1] : 0,
    guides: 0,
    guideOpacity: 0,
    camera: { angle: 0.9035 - 0.091 * elapsed, tilt: 0.6, zoom: 1.14 },
  }
}

// Two X-handle drags. At both ends r₁ + r₂ + r₃ = 0, but the
// second plane keeps the new r₃ and uses r₂ to restore dependence.
const liftEnd = 3.05
const settleStart = liftEnd + 0.7
const settleEnd = settleStart + 2.25
export const volumeDuration = settleEnd + 1
function volumeRows(lift: number, settle: number) {
  return [
    [-0.5, 0.5, 2.5],
    [-2 * settle, 1.5, -2],
    [0.5 + 2 * lift, -2, -0.5],
  ]
}
const openingPlanes = spaces(volumeRows(0, 0)).sides
const closingPlanes = spaces(volumeRows(1, 1)).sides
export function volumeAt(t: number) {
  const lift = ease(t, 0.8, liftEnd)
  const settle = ease(t, settleStart, settleEnd)
  const geometry = frameGeometry(volumeRows(lift, settle), [1, 1, 1])
  const amount = lift - settle
  return {
    ...geometry,
    extrusion:
      geometry.rank === 3 && amount < 1
        ? { planes: settle > 0 ? closingPlanes : openingPlanes, amount }
        : null,
    guides: 0,
    guideOpacity: 0,
    camera: { angle: 1.13 - 0.09 * t, tilt: 0.6, zoom: 1.14 },
  }
}

export function actionIntroAt(t: number) {
  const lengths = [ease(t, 0.18, 1.43), ease(t, 2.67, 3.97), ease(t, 6.11, 7.23)]
  const captions = [
    {
      tex: String.raw`\dim\,\mathrm{span}\{r_1\}=1`,
      opacity: ease(t, 1.08, 1.62) - ease(t, 2.38, 2.68),
    },
    {
      tex: String.raw`\dim\,\mathrm{span}\{r_1,r_2\}=2`,
      opacity: ease(t, 3.34, 3.98) - ease(t, 5.25, 5.64),
    },
    {
      tex: String.raw`r_3 = r_1 + r_2`,
      opacity: ease(t, 5.76, 6.34) - ease(t, 7.46, 7.74),
    },
    {
      tex: String.raw`\dim\,\mathrm{span}\{r_1,r_2,r_3\}=2`,
      opacity: ease(t, 7.75, 8.09),
    },
  ]
  return {
    ...frameGeometry(actionRows, lengths),
    plane: ease(t, 3.0, 4.63),
    guides: ease(t, 5.38, 6.66),
    captions,
    guideOpacity: 1 - 0.7 * ease(t, 7.65, 8.5),
    line: ease(t, 0.84, 2.04),
    camera: {
      angle: 1.31 - 1.2 * ((0.65 * t) / actionIntroDuration + 0.35 * ease(t, 0, actionIntroDuration)),
      tilt: 0.63 - 0.28 * ease(t, 1, 7.9),
      zoom: 1,
    },
  }
}

// Both views come from one matrix. The final gesture moves row 3 along x,
// which is also a change along the third axis of column 1.
export const actionDuration = 32
export const input = dependentInput
export const outputRange = 5.15
const output = product(actionRows, input)
const actionPlanes = spaces(actionRows).sides
export function actionAt(t: number) {
  const opening = actionIntroAt(Math.min(actionIntroDuration, t))
  const fadeDuring = (start: number, end: number, fade = 0.3) =>
    ease(t, start, start + fade) - ease(t, end - fade, end)
  const edit = ease(t, 26.35, 28.3) - ease(t, 29.3, 30.85)
  const vectors = opening.vectors.map((row, i) =>
    i === 2 ? [row[0] - Math.round(200 * edit) / 100, ...row.slice(1)] : row,
  )
  const { rank, sides } = spaces(vectors)
  const columns = transpose(vectors)
  const x = scale(input, ease(t, 11, 12.12))
  const b = product(vectors, x)
  const dotWeights = input.map((_, i) => fadeDuring(12.1 + 1.6 * i, 13.7 + 1.6 * i, 0.27))
  const steps = input.map((_, i) => ease(t, 19.65 + i * 1.35, 20.78 + i * 1.35))
  const split = ease(t, 17.4, 19.3)
  const nullSize = ease(t, 9.12, 10.45)
  const camera = {
    ...opening.camera,
    angle: opening.camera.angle - 0.087 * Math.max(0, t - actionIntroDuration) + 2.56 * ease(t, 13, 32),
    tilt: opening.camera.tilt + 0.17 * ease(t, 9, 16) - 0.15 * ease(t, 19, 30),
  }
  const columnCamera = { angle: 1.75 + 0.56 * ease(t, 17.4, 32), tilt: 0.45, zoom: 1 }
  const vec = (v: number[]) => String.raw`(${v.join(',\\,')})^{\mathsf T}`
  const a31 = vectors[2][0]
  const value = (a31 >= 0 ? String.raw`\phantom{-}` : '') + a31.toFixed(2)
  const captions = [
    ...opening.captions.map((c) => ({ ...c, opacity: c.opacity * (1 - ease(t, 8.95, 9.32)) })),
    {
      tex: String.raw`{\color{#f7959b}\ker A}\,\perp\,{\color{#a8baff}\mathrm{Row}(A)}`,
      opacity: fadeDuring(9.32, 11.02),
    },
    { tex: String.raw`{\color{#ffd18a}\mathbf{x}}=${vec(input)}`, opacity: fadeDuring(11.02, 12.27) },
    ...dotWeights.map((opacity, i) => ({
      tex: String.raw`{\color{#99f5c5}r_${i + 1}}\cdot{\color{#ffd18a}\mathbf{x}}={\color{#99f5c5}(${actionRows[i].join(',')})}\cdot{\color{#ffd18a}(${input.join(',')})}=${output[i]}`,
      opacity,
    })),
    { tex: String.raw`A\mathbf{x}=${vec(output)}`, opacity: fadeDuring(16.9, 19.66) },
    {
      tex: String.raw`A\mathbf{x}=${['2c_1', 'c_2', 'c_3'].map((term, i) => ['', '+', '-'][i] + (steps[i] > 0 ? String.raw`{\color{#ffd18a}${term}}` : term)).join('')}`,
      opacity: fadeDuring(19.66, 23.72),
    },
    { tex: String.raw`2c_1+c_2-c_3=${vec(output)}`, opacity: fadeDuring(23.72, 26.05) },
    {
      tex: String.raw`{\color{#ffd18a}(r_3)_1=(c_1)_3=${value}}\qquad\mathrm{rank}(A)=${rank}`,
      opacity: ease(t, 26.05, 26.35),
    },
  ]
  return {
    ...opening,
    // Use the edit itself as the clock so seeking and recording are deterministic.
    extrusion: rank === 3 && edit < 0.25 ? { planes: actionPlanes, amount: ease(edit, 0, 0.25) } : null,
    rank,
    vectors,
    ...sides[0],
    columns,
    columnSpace: sides[1],
    x,
    b,
    split,
    steps,
    dotWeights,
    nullSize,
    camera,
    columnCamera,
    captions,
    guideOpacity: opening.guideOpacity * (1 - ease(t, 9, 9.6)),
    showInput: ease(t, 11, 12.12),
    showOutput: ease(t, 23.48, 24.8),
    paths: 1 - ease(t, 25, 26),
    highlight: fadeDuring(26, 31.9),
  }
}
export type ActionFrame = ReturnType<typeof actionAt>
