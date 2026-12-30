import { Axis3D, Check, Columns2, Layers, MoveUpRight, Orbit, Sigma } from 'lucide-react'
import type { Plot } from './playback'
import { exampleGroups, type Example } from './presets'
import { coord } from './shared'
import { subjects, isTransform, type Subject } from './views'

const perspectives = {
  matrix: [Axis3D, 'See what the rows and columns span'],
  transform: [MoveUpRight, 'Map x to Ax'],
  dots: [Orbit, 'Measure x with each row'],
  basis: [Sigma, 'Build Ax from weighted columns'],
} as const

export function ViewMenu({
  subject,
  lastTransform,
  plot,
  inputs,
  outputs,
  chooseView,
  choosePlot,
}: {
  subject: Subject
  lastTransform: 'transform' | 'circle'
  plot: Plot
  inputs: number
  outputs: number
  chooseView: (next: Subject) => void
  choosePlot: (next: Plot) => void
}) {
  const variant = inputs === 2 ? lastTransform : 'transform'
  const circleHint = inputs === 2 ? 'Trace the image of a circle' : 'Circle needs two input coordinates'
  const square = inputs === outputs
  const overlay = plot === 'Joint'
  const solo = plot === 'Rows' || plot === 'Columns'
  const help = !square
    ? inputs + 'D → ' + outputs + 'D. Overlay needs a square matrix.'
    : subject === 'matrix'
      ? overlay
        ? 'Row and column spaces share the same axes.'
        : 'Row and column spaces have separate axes.'
      : overlay
        ? 'x and Ax share the same axes.'
        : 'x and Ax appear in separate diagrams.'
  return (
    <div className="popup views" role="group" aria-label="View options">
      <div className="menu-label">Perspective</div>
      <div className="focus-list" role="group" aria-label="Perspective">
        {(Object.keys(perspectives) as (keyof typeof perspectives)[]).map((name) => {
          const [Icon, description] = perspectives[name]
          const hint = name === 'transform' && inputs !== 2 ? 'Circle needs 2D input' : description
          const active = name === 'transform' ? isTransform(subject) : subject === name
          return (
            <div key={name} className={name === 'transform' ? 'transform-row' : undefined}>
              <button
                className="perspective"
                aria-current={active || undefined}
                aria-label={subjects[name]}
                aria-description={hint}
                onClick={() => chooseView(name === 'transform' ? variant : name)}
              >
                <Icon aria-hidden="true" />
                <span>
                  {subjects[name]}
                  <small>{hint}</small>
                </span>
                {active && name !== 'transform' && <Check aria-hidden="true" />}
              </button>
              {name === 'transform' && (
                <div className="probe-switch" role="group" aria-label="Transformation input">
                  <button
                    title="Follow a single input vector"
                    aria-pressed={variant === 'transform'}
                    onClick={() => chooseView('transform')}
                  >
                    Vector
                  </button>
                  <button
                    title={circleHint}
                    aria-description={circleHint}
                    aria-pressed={variant === 'circle'}
                    onClick={() => chooseView('circle')}
                    disabled={inputs !== 2}
                  >
                    Circle
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="menu-label">Diagram</div>
      <div className="plot-switch" role="group" aria-label="Diagram">
        <button aria-current={(!overlay && !solo) || undefined} onClick={() => choosePlot('Both')}>
          <Columns2 aria-hidden="true" />
          Separate
        </button>
        <button
          disabled={!square}
          aria-current={overlay || undefined}
          aria-description={square ? 'Show both spaces on the same axes' : help}
          onClick={() => choosePlot('Joint')}
        >
          <Layers aria-hidden="true" />
          Overlay
        </button>
      </div>
      <div className="layout-help">
        {solo ? plot + ' expanded. Choose Separate to see both.' : help}
        {solo && !square && ' Overlay needs a square matrix.'}
      </div>
    </div>
  )
}

export function ExamplesMenu({
  current,
  load,
}: {
  current: Example | null
  load: (item: Example) => void
}) {
  return (
    <div className="popup examples" role="group" aria-label="Example matrices">
      {exampleGroups.map(({ title, entries }) => (
        <section key={title} aria-label={title}>
          <div className="menu-label">{title}</div>
          {entries.map(({ label, item }) => (
            <button
              key={item.name}
              title={item.hint}
              aria-description={item.hint}
              aria-current={current === item || undefined}
              onClick={() => load(item)}
            >
              <span>{label}</span>
              <span className="example-spaces">
                {coord(item.a[0].length)} → {coord(item.a.length)}
              </span>
            </button>
          ))}
        </section>
      ))}
    </div>
  )
}
