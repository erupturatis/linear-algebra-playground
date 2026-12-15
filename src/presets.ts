import type { Matrix, Vec } from './math'

export type Example = {
  name: string
  hint: string
  a: Matrix
  x: Vec
  layer: 'projection' | 'dots' | 'basis'
}

// From familiar transformations to orthogonality and loss of rank.
export const examples: Example[] = [
  {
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
