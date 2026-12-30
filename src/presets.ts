import type { Subject } from './views'
import type { Matrix, Vec } from './math'

export type Example = {
  name: string
  hint: string
  stillHint?: string
  subject: Subject
  camera?: { angle: number; tilt: number }
  a: Matrix
  x: Vec
  layer: 'projection' | 'dots' | 'basis'
}

// The editable example and the row-to-column animation start with one matrix.
export const dependentRows = [
  [2, 0, -1],
  [-1, 3, 2],
  [1, 3, 1],
]
export const dependentInput = [2, 1, -1]

export const openingExample: Example = {
  name: 'Three dependent vectors',
  subject: 'matrix',
  camera: { angle: -0.14, tilt: 0.42 },
  hint: 'Drag r₃ off the plane to reveal a third dimension.',
  a: dependentRows,
  x: dependentInput,
  layer: 'basis',
}

// From familiar transformations to orthogonality and loss of rank.
export const examples: Example[] = [
  {
    name: 'Identity',
    subject: 'transform',
    hint: 'Every direction and length is preserved.',
    a: [
      [1, 0],
      [0, 1],
    ],
    x: [2, 1],
    layer: 'basis',
  },
  {
    name: 'Quarter turn',
    subject: 'transform',
    hint: 'Drag x and watch Ax stay a quarter turn ahead.',
    a: [
      [0, -1],
      [1, 0],
    ],
    x: [2, 1],
    layer: 'basis',
  },
  {
    name: 'Mirror across y = x',
    subject: 'transform',
    hint: 'Drag x onto either diagonal.',
    a: [
      [0, 1],
      [1, 0],
    ],
    x: [2, -1],
    layer: 'basis',
  },
  {
    name: 'Area-preserving shear',
    subject: 'circle',
    hint: 'Move x along the circle. Watch the ellipse.',
    a: [
      [1, 1],
      [0, 1],
    ],
    x: [-1, 2],
    layer: 'basis',
  },
  {
    name: 'Stretch and squeeze',
    subject: 'circle',
    hint: 'Compare the horizontal and vertical radii.',
    a: [
      [2, 0],
      [0, 0.5],
    ],
    x: [1, 2],
    layer: 'basis',
  },
  {
    name: 'A plane in 3D',
    subject: 'circle',
    hint: 'Drag x around the circle. Ax stays on the plane.',
    a: [
      [1, 0],
      [0, 1],
      [1, 1],
    ],
    x: [2, -1],
    layer: 'basis',
  },
  openingExample,
  {
    name: 'Collapse to a line',
    subject: 'transform',
    camera: { angle: 2.45, tilt: 0.42 },
    hint: 'Move x in 3D. Ax stays on the line.',
    a: [
      [1, -1, 2],
      [2, -2, 4],
    ],
    x: [1, 2, 2],
    layer: 'dots',
  },
  {
    name: 'First differences',
    subject: 'dots',
    hint: 'Adding the same constant to every entry leaves both differences unchanged.',
    a: [
      [-1, 1, 0],
      [0, -1, 1],
    ],
    x: [1, 3, 2],
    layer: 'dots',
  },
  {
    name: 'Project onto a line',
    subject: 'transform',
    hint: 'Move x perpendicular to the line. Ax stays put.',
    a: [
      [0.8, 0.4],
      [0.4, 0.2],
    ],
    x: [3, -1],
    layer: 'projection',
  },
  {
    name: 'Project onto a plane',
    camera: { angle: Math.PI / 6, tilt: Math.PI / 16 },
    subject: 'transform',
    hint: 'Drag x and watch Ax slide along the plane.',
    // I − nnᵀ/(nᵀn), with n = (1, −2, 1).
    a: [
      [5 / 6, 1 / 3, -1 / 6],
      [1 / 3, 1 / 3, 1 / 3],
      [-1 / 6, 1 / 3, 5 / 6],
    ],
    x: [2.25, -1.5, -0.75],
    layer: 'projection',
  },
  {
    name: 'Orthogonal rows',
    subject: 'dots',
    hint: 'Align x with a row. The other reads zero.',
    a: [
      [1, 2],
      [-2, 1],
    ],
    x: [1, 2],
    layer: 'dots',
  },
  {
    name: 'Identical columns',
    subject: 'basis',
    hint: 'Try More → Replay addition to see the cancellation.',
    stillHint: 'Drag x off the diagonal to break the cancellation.',
    a: [
      [2, 2],
      [1, 1],
    ],
    x: [1, -1],
    layer: 'basis',
  },
  {
    name: 'Repeated rows',
    subject: 'dots',
    hint: 'Two identical measurements force the output onto the diagonal.',
    a: [
      [1, -1],
      [1, -1],
    ],
    x: [2, 1],
    layer: 'dots',
  },
  {
    name: 'Nearly singular',
    subject: 'circle',
    hint: 'In Matrix, change 1.05 to 1. Watch the rank.',
    a: [
      [1, 1],
      [1, 1.05],
    ],
    x: [1, -1],
    layer: 'basis',
  },
  {
    name: 'Zero matrix',
    subject: 'matrix',
    hint: 'Every input maps to the origin.',
    a: [
      [0, 0],
      [0, 0],
    ],
    x: [2, 1],
    layer: 'dots',
  },
  {
    name: '120° about the diagonal',
    camera: { angle: 0.1, tilt: Math.PI / 7 },
    subject: 'transform',
    hint: 'Cycle the coordinates. The line through (1, 1, 1) stays fixed.',
    a: [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0],
    ],
    x: [2, -1, 1],
    layer: 'basis',
  },
]

// Display names and order can change without renaming presets used by
// shared URLs, lessons and the recorder.
const menu = [
  {
    title: 'Transformations',
    entries: [
      ['Rotation', 'Quarter turn'],
      ['Reflection', 'Mirror across y = x'],
      ['Shear', 'Area-preserving shear'],
      ['Stretch and squeeze'],
      ['Project onto a line'],
      ['Project onto a plane'],
    ],
  },
  {
    title: 'Spaces and rank',
    entries: [
      ['A plane in 3D'],
      ['Dependent vectors', 'Three dependent vectors'],
      ['Collapse to a line'],
      ['Nearly singular'],
      ['Orthogonal rows'],
      ['Identical columns'],
    ],
  },
] as const

export const exampleGroups = menu.map(({ title, entries }) => ({
  title,
  entries: entries.map(([label, name = label]) => {
    const item = examples.find((e) => e.name === name)
    if (!item) throw new Error('Unknown example: ' + name)
    return { label, item }
  }),
}))
