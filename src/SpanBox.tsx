import { add, sub, dot, scale, type Matrix, type Vec } from './math'
import { gridHalfCount, type SpanBoxGeometry } from './projection'

// Two opposite faces for each local axis, indexed into the two rectangles
// returned by fixedSpan. Each edge belongs to exactly two faces.
const faces = [
  [
    [0, 3, 7, 4],
    [1, 2, 6, 5],
  ],
  [
    [0, 1, 5, 4],
    [3, 2, 6, 7],
  ],
  [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
  ],
]

export const faceShade = [0.06, 0.13, 0.18]

export function SpanBox({
  box,
  corners,
  eye,
  inverseDistance,
  point,
  color,
  transition,
}: {
  box: SpanBoxGeometry
  corners: Matrix
  eye: Vec
  inverseDistance: number
  point: (v: Vec) => Vec
  color: string
  transition?: { amount: number; thickness: number; paint: string }
}) {
  const { axes, radii } = box
  const projected = corners.map((p) => point(p).join(','))
  const edges = new Map<number, { visibility: number; strength: number }>()
  const surfaces = []
  const amount = transition?.amount ?? 1
  const cap = transition?.thickness
  const sides = Math.min(1, amount * 3)
  for (const [i, pair] of faces.entries()) {
    for (const [index, face] of pair.entries()) {
      const sign = index ? 1 : -1
      const direction = dot(eye, axes[i])
      const facing = sign * direction - inverseDistance * radii[i]
      const nearCap = cap === i && direction >= 0 === sign > 0
      const plane = nearCap ? 1 - amount : 0
      // Ease edge visibility through grazing angles. The two rims coincide
      // at zero thickness, so bring in the far rim with the side walls.
      const visibility = plane + (1 - plane) * Math.max(0, Math.min(1, 0.5 + facing * 9))
      const strength = nearCap ? 1 : sides
      for (const [j, a] of face.entries()) {
        const b = face[(j + 1) % 4]
        const edge = Math.min(a, b) * 8 + Math.max(a, b)
        const old = edges.get(edge)
        edges.set(edge, {
          visibility: Math.max(old?.visibility ?? 0, visibility),
          strength: Math.max(old?.strength ?? 0, strength),
        })
      }
      if (facing <= 0) continue
      const center = scale(axes[i], sign * radii[i])
      let grid = ''
      for (const j of [(i + 1) % 3, (i + 2) % 3]) {
        const k = 3 - i - j
        const reach = scale(axes[k], radii[k])
        for (let m = 1 - gridHalfCount; m < gridHalfCount; m++) {
          const mid = add(center, scale(axes[j], (m * radii[j]) / gridHalfCount))
          grid += 'M' + point(sub(mid, reach)).join(',') + 'L' + point(add(mid, reach)).join(',')
        }
      }

      surfaces.push(
        <g key={2 * i + index} opacity={strength * Math.min(1, facing * 18)}>
          <polygon
            points={face.map((id) => projected[id]).join(' ')}
            fill={nearCap && transition ? 'url(#' + transition.paint + ')' : color}
            fillOpacity={nearCap ? 1 : faceShade[i]}
          />
          <path
            d={grid}
            stroke={color}
            strokeOpacity={(0.17 + 0.14 * facing) * (1 - plane) + 0.38 * plane}
            strokeWidth=".85"
          />
        </g>,
      )
    }
  }
  return (
    <g className="vector-span-box" fill="none" strokeLinejoin="round">
      {surfaces}
      {Array.from(edges, ([key, { visibility, strength }]) => {
        const edge = 'M' + projected[Math.floor(key / 8)] + 'L' + projected[key % 8]
        return (
          <g key={key} opacity={strength}>
            {visibility < 1 && (
              <path
                d={edge}
                stroke={color}
                strokeDasharray="4 5"
                strokeOpacity={0.34 * (1 - visibility)}
                strokeWidth="1.1"
              />
            )}
            {visibility > 0 && (
              <path
                d={edge}
                stroke={color}
                strokeOpacity={(0.78 - 0.06 * amount) * visibility}
                strokeWidth={1.3 - 0.15 * (1 - amount)}
              />
            )}
          </g>
        )
      })}
    </g>
  )
}
