import { useLayoutEffect, useRef, type RefObject } from 'react'

// Preserve the last painted frame during a change of layout or preset.
// Only the live panels participate in input, accessibility and scene queries.
export function useDiagramFade(root: RefObject<HTMLDivElement | null>, enabled: boolean) {
  const pending = useRef<HTMLElement | null>(null)
  const cancel = useRef<() => void>(() => {})
  useLayoutEffect(() => () => cancel.current(), [])
  useLayoutEffect(() => {
    const host = root.current
    const old = pending.current
    if (!host || !old) return
    pending.current = null
    const live = Array.from(host.querySelectorAll<HTMLElement>('.pane'))
    host.append(old)
    const start = performance.now()
    let raf = 0
    const clear = () => {
      cancelAnimationFrame(raf)
      old.remove()
      for (const pane of live) pane.style.removeProperty('opacity')
      cancel.current = () => {}
    }
    cancel.current = clear
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / 420))
      const u = t * t * (3 - 2 * t)
      old.style.opacity = String(1 - u)
      for (const pane of live) pane.style.opacity = String(u)
      if (t < 1) raf = requestAnimationFrame(step)
      else clear()
    }
    step(start)
  })
  return () => {
    const host = root.current
    if (!enabled || !host) return
    cancel.current()
    const old = document.createElement('div')
    old.inert = true
    old.setAttribute('aria-hidden', 'true')
    old.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden'
    const bounds = host.getBoundingClientRect()
    for (const plot of host.querySelectorAll<SVGSVGElement>('svg.plot')) {
      const svg = plot.cloneNode(true) as SVGSVGElement
      const box = plot.getBoundingClientRect()
      svg.classList.replace('plot', 'retiring-plot')
      svg.style.cssText += `;position:absolute;left:${box.left - bounds.left}px;top:${box.top - bounds.top}px;width:${box.width}px;height:${box.height}px;overflow:hidden`
      // Scope paint servers to this layer. The replacement plots can have
      // different dimensions and therefore different masks and gradients.
      for (const node of [svg, ...svg.querySelectorAll('*')]) {
        for (const attr of node.getAttributeNames()) {
          if (attr.startsWith('data-') || attr.startsWith('aria-') || attr === 'role')
            node.removeAttribute(attr)
          else if (attr === 'id') node.id = 'old-' + node.id
          else if (['mask', 'fill', 'stroke', 'clip-path'].includes(attr)) {
            const value = node.getAttribute(attr)!
            if (value.includes('url(#')) node.setAttribute(attr, value.replaceAll('url(#', 'url(#old-'))
          }
        }
        node.classList.remove('circle-trace', 'grab-tip', 'handle', 'vector-span-box')
      }
      old.append(svg)
    }
    pending.current = old
  }
}
