import { dot, norm, project, sub, transpose, type Matrix } from './math.ts'
import { eigenLines } from './eigen.ts'
import type { SceneState } from './share.ts'
import type { Plot } from './playback.ts'

export const subjects = {
  matrix: 'Subspaces',
  transform: 'Transformation',
  dots: 'Dot products',
  basis: 'Linear combination',
  circle: 'Circle transformation',
} as const
export type Subject = keyof typeof subjects

export function defaultPlot(subject: Subject, a: Matrix): Plot {
  return isTransform(subject) && a.length === a[0].length ? 'Joint' : 'Both'
}

export const isTransform = (subject?: Subject) => subject === 'transform' || subject === 'circle'

// The two diagrams tell the same story. In Overlay, the first surface
// is the image in output coordinates and the second is the input kernel.
// Those spaces need not be perpendicular for a general square matrix.
export function diagramSpaces(
  subject: Subject,
  plot: Plot,
  side: number,
  sides: { basis: Matrix; complement: Matrix }[],
  hideNull = false,
) {
  const transform = isTransform(subject)
  const overlay = plot === 'Joint'
  const { complement } = sides[side]
  const { basis } = sides[transform && overlay ? 1 : side]
  const showImage = transform && (overlay || side === 1) && sides[1].complement.length > 0
  const showNull =
    !hideNull && !!complement.length && (subject === 'matrix' || (transform && side === 0))
  const merged = !!(overlay && showImage && showNull && sameSpan(basis, complement))
  return { basis, complement, merged, visible: [subject === 'matrix' || showImage, showNull && !merged] }
}

export function generators(subject?: Subject) {
  return {
    rows: !subject || subject === 'matrix' || subject === 'dots',
    columns: !subject || subject === 'matrix' || subject === 'basis',
  }
}

// Decode older links and recorder frames at the boundary. The editor always
// has one focus, even for an old link with both trace and basis paths enabled.
export function subjectOf({ multiply, trace, layers }: SceneState): Subject {
  if (!multiply) return 'matrix'
  if (trace) return 'circle'
  if (layers.dots) return 'dots'
  if (layers.basis) return 'basis'
  return 'transform'
}

export function sameSpan(a: Matrix, b: Matrix) {
  return a.length === b.length && a.every((v) => norm(sub(v, project(v, b))) < 1e-9)
}

// A symmetric idempotent acts as an orthogonal projector, including after
// a custom edit. Never draw a right-angle marker for an oblique projection.
export function orthogonalProjector(a: Matrix) {
  return (
    a.length === a[0].length &&
    a.every((r, i) =>
      r.every((v, j) => Math.abs(v - a[j][i]) < 1e-10 && Math.abs(dot(r, a[j]) - v) < 1e-10),
    )
  )
}

// The interactive editor and timeline render the same geometry for a focus.
export function sceneView(
  subject: Subject,
  plot: Plot,
  a: Matrix,
  sides: { basis: Matrix; complement: Matrix }[],
  outputPath?: Matrix,
) {
  const [rows, columns] = sides
  const common = plot === 'Joint' && sameSpan(rows.basis, columns.basis)
  const projector = subject === 'transform' && orthogonalProjector(a)
  return {
    subject,
    projection: projector && plot === 'Joint',
    projector,
    dots: subject === 'dots',
    mapping: subject === 'basis',
    multiply: subject !== 'matrix',
    joint:
      plot === 'Joint'
        ? {
            columns: transpose(a),
            eigen: subject === 'transform' ? eigenLines(a) : [],
            columnBasis: common ? null : columns.basis,
            leftNull: common ? null : columns.complement,
            crossed: sameSpan(rows.basis, columns.complement),
            // Orthogonal maps preserve the whole circle, even when x and Ax differ.
            sameCircle:
              subject === 'circle' &&
              a.length === 2 &&
              a.every((r, i) => a.every((q, j) => Math.abs(dot(r, q) - Number(i === j)) < 1e-10)),
            outputPath,
          }
        : undefined,
  }
}
