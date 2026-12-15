import { useLayoutEffect, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ChevronDown, Maximize, Minimize } from 'lucide-react'
import './drawer.css'

type DrawerProps = {
  backHref?: string
  children: ReactNode
  open: boolean
  setOpen: (open: boolean) => void
}

export function PlaygroundDock({ backHref, children, open, setOpen }: DrawerProps) {
  const [fullscreen, setFullscreen] = useState(false)
  // Measure the natural content height independently of the animated clipping box.
  const content = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = content.current!
    const dock = box.firstElementChild!
    const measure = () =>
      box.style.setProperty('--dock-height', dock.getBoundingClientRect().height + 'px')
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(dock)
    return () => observer.disconnect()
  }, [])
  const toggle = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    function syncFullscreen() {
      setFullscreen(!!document.fullscreenElement)
    }
    function shortcut(event: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if (event.key === 'Escape' && fullscreen && !document.fullscreenElement) {
        event.stopPropagation()
        setFullscreen(false)
        return
      }
      if (
        event.key.toLowerCase() !== 'c' ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.target instanceof HTMLInputElement
      )
        return
      setOpen(!open)
      if (open && fullscreen) toggle.current?.blur()
      else toggle.current?.focus({ preventScroll: true })
    }
    document.addEventListener('fullscreenchange', syncFullscreen)
    document.addEventListener('keydown', shortcut)
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen)
      document.removeEventListener('keydown', shortcut)
    }
  }, [fullscreen, open, setOpen])

  async function toggleFullscreen() {
    if (fullscreen) {
      if (document.fullscreenElement) await document.exitFullscreen()
      setFullscreen(false)
    } else {
      setOpen(false)
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
      // Fill the viewport even in embedded browsers that decline native fullscreen.
      setFullscreen(true)
      if (document.fullscreenEnabled) await document.documentElement.requestFullscreen().catch(() => {})
    }
  }

  return (
    <div className="controls-drawer" data-open={open} data-fullscreen={fullscreen}>
      <div className="drawer-bar">
        {open && backHref && (
          <a href={backHref}>
            <ArrowLeft size={15} /> Work <span>Linear algebra</span>
          </a>
        )}
        <div className="drawer-actions">
          <button
            ref={toggle}
            aria-controls="drawer-content"
            aria-expanded={open}
            aria-keyshortcuts="c"
            title="Toggle controls (C)"
            onClick={() => setOpen(!open)}
          >
            {open ? 'Hide' : 'Controls'} <ChevronDown />
          </button>
          <button
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Minimize /> : <Maximize />}
          </button>
        </div>
      </div>
      <div id="drawer-content" ref={content} inert={!open}>
        <div className="dock">{children}</div>
      </div>
    </div>
  )
}
