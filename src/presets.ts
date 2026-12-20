import type { Matrix, Vec } from './math'

export const exampleGroups = [
  ['Transformations', 'Projections'],
  ['Spaces and rank', 'Rows and columns'],
] as const

export type Example = {
  group: (typeof exampleGroups)[number][number]
  name: string
  hint: string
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

// From familiar transformations to orthogonality and loss of rank.
export const examples: Example[] = [
  {
    group: 'Transformations',
    name: 'Identity',
    hint: 'Every direction and length is preserved.',
    a: [
      [1, 0],
      [0, 1],
    ],
    x: [2, 1],
    layer: 'basis',
  },
  {
    group: 'Transformations',
    name: 'Quarter turn',
    hint: 'Follow the basis vectors through a 90° turn. The length of x stays the same.',
    a: [
      [0, -1],
      [1, 0],
    ],
    x: [2, 1],
    layer: 'basis',
  },
  {
    group: 'Transformations',
    name: 'Mirror across y = x',
    hint: 'Exchange the two coordinates. A second reflection recovers x.',
    a: [
      [0, 1],
      [1, 0],
    ],
    x: [2, -1],
    layer: 'basis',
  },
  {
    group: 'Transformations',
    name: 'Area-preserving shear',
    hint: 'The columns tilt the unit square into a parallelogram of equal area.',
    a: [
      [1, 1],
      [0, 1],
    ],
    x: [-1, 2],
    layer: 'basis',
  },
  {
    group: 'Transformations',
    name: 'Stretch and squeeze',
    hint: 'Double one coordinate and halve the other. The area stays constant.',
    a: [
      [2, 0],
      [0, 0.5],
    ],
    x: [1, 2],
    layer: 'basis',
  },
  {
    group: 'Spaces and rank',
    name: 'A plane in 3D',
    hint: 'Add two weighted columns to reach any point on the plane z = x + y.',
    a: [
      [1, 0],
      [0, 1],
      [1, 1],
    ],
    x: [2, -1],
    layer: 'basis',
  },
  {
    group: 'Spaces and rank',
    name: 'Three dependent vectors',
    hint: 'The third row is the sum of the first two. Drag its X handle to leave their plane.',
    a: dependentRows,
    x: dependentInput,
    layer: 'basis',
  },
  {
    group: 'Spaces and rank',
    name: 'Collapse to a line',
    hint: 'The second row doubles the first. Every output lies on the line y = 2x.',
    a: [
      [1, -1, 2],
      [2, -2, 4],
    ],
    x: [1, 2, 2],
    layer: 'dots',
  },
  {
    group: 'Rows and columns',
    name: 'First differences',
    hint: 'Adding the same constant to every entry leaves both differences unchanged.',
    a: [
      [-1, 1, 0],
      [0, -1, 1],
    ],
    x: [1, 3, 2],
    layer: 'dots',
  },
  {
    group: 'Projections',
    name: 'Project onto a line',
    hint: 'Drop x onto the blue line. Moving x parallel to the red line leaves Ax fixed.',
    a: [
      [0.8, 0.4],
      [0.4, 0.2],
    ],
    x: [3, -1],
    layer: 'projection',
  },
  {
    group: 'Projections',
    name: 'Project onto a plane',
    hint: 'Project x onto a tilted plane. The dotted segment is parallel to the red normal.',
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
    group: 'Rows and columns',
    name: 'Orthogonal rows',
    hint: 'Move x parallel to one row. The other row measures zero.',
    a: [
      [1, 2],
      [-2, 1],
    ],
    x: [1, 2],
    layer: 'dots',
  },
  {
    group: 'Rows and columns',
    name: 'Identical columns',
    hint: 'Equal and opposite weights cancel because both columns are the same.',
    a: [
      [2, 2],
      [1, 1],
    ],
    x: [1, -1],
    layer: 'basis',
  },
  {
    group: 'Rows and columns',
    name: 'Repeated rows',
    hint: 'Two identical measurements force the output onto the diagonal.',
    a: [
      [1, -1],
      [1, -1],
    ],
    x: [2, 1],
    layer: 'dots',
  },
  {
    group: 'Spaces and rank',
    name: 'Nearly singular',
    hint: 'Change 1.05 to 1. The last independent direction disappears.',
    a: [
      [1, 1],
      [1, 1.05],
    ],
    x: [1, -1],
    layer: 'basis',
  },
  {
    group: 'Spaces and rank',
    name: 'Zero matrix',
    hint: 'Every input maps to the origin.',
    a: [
      [0, 0],
      [0, 0],
    ],
    x: [2, 1],
    layer: 'dots',
  },
  {
    group: 'Transformations',
    name: '120° about the diagonal',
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
