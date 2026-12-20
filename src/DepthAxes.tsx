import { add, norm, unit, type Vec } from './math'
import type { projection3D } from './projection'

type Props = {
  rays: ReturnType<ReturnType<typeof projection3D>['axes']>
  panel?: string
  strokeScale: number
  occlusion: number
  side: number
  width: number
  height: number
  opacity: number
}

export function DepthAxes({ rays, strokeScale, panel, occlusion, side, width, height, opacity }: Props) {
  const origin = [width / 2, height / 2]
  const line = (a: Vec, b: Vec) => 'M' + add(origin, a).join(' ') + 'L' + add(origin, b).join(' ')
  const clip = 'panel-' + side
  const clear = 'uncovered-' + side
  const near = [],
    far = []
  for (const { index, end, ticks, positive, behind } of rays) {
    if (norm(end) < 1) continue
    const [dx, dy] = unit(end)
    const offset = (p: Vec, x: number, y: number) =>
      add(p, [(x * dx - y * dy) * strokeScale, (x * dy + y * dx) * strokeScale])
    const shaft = line([0, 0], end)
    const marks =
      ticks.map((p) => line(offset(p, 0, -3), offset(p, 0, 3))).join('') +
      (positive ? line(offset(end, -8, -3.6), end) + line(end, offset(end, -8, 3.6)) : '')
    const key = index * 2 + Number(positive)
    const solid = (
      <g key={key}>
        <path d={shaft} stroke="#080f21" strokeWidth={3.8 * strokeScale} opacity=".8" />
        <path d={shaft} strokeWidth={1.65 * strokeScale} />
        <path d={marks} strokeWidth={1.2 * strokeScale} />
      </g>
    )
    if (!behind) near.push(solid)
    else
      far.push(
        <g key={key}>
          {occlusion < 1 && <g opacity={1 - occlusion}>{solid}</g>}
          <g opacity={occlusion}>
            <path
              d={shaft}
              strokeWidth={1.2 * strokeScale}
              strokeDasharray={[5 * strokeScale, 7 * strokeScale].join(' ')}
              opacity=".39"
              clipPath={'url(#' + clip + ')'}
            />
            <g mask={'url(#' + clear + ')'} opacity=".86">
              {solid}
            </g>
          </g>
        </g>,
      )
  }
  return (
    <>
      {panel && (
        <defs>
          <clipPath id={clip}>
            <polygon points={panel} />
          </clipPath>
          <mask id={clear} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
            <rect width={width} height={height} fill="white" />
            <polygon points={panel} fill="black" mask={'url(#mask' + side + ')'} />
          </mask>
        </defs>
      )}
      <g
        className="context"
        fill="none"
        stroke="#d3ddf8"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={opacity}
      >
        {far}
        {near}
      </g>
    </>
  )
}
