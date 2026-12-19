import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  House,
  Check,
  Github,
  Share,
  Youtube,
  ChevronDown,
  Maximize,
  Minimize,
} from 'lucide-react'
import './drawer.css'

export type Credit = {
  name: string
  shortName?: string
  avatar?: string
  home: string
  links: readonly { platform: 'X' | 'YouTube' | 'GitHub'; label: string; href: string }[]
}

function Byline({ credit }: { credit: Credit }) {
  return (
    <nav className="lab-credit" aria-label={'More from ' + credit.name}>
      <a
        href={credit.home}
        className="credit-home"
        title={credit.name + '’s website'}
        aria-label={credit.name + '’s website'}
      >
        <House size={16} aria-hidden="true" />
      </a>
      {credit.links.map(({ platform, label, href }) => (
        <a
          key={href}
          href={href}
          aria-label={label}
          title={label}
          target="_blank"
          rel="noopener noreferrer"
        >
          {platform === 'X' ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                d="M18.9 2H22l-7.7 8.8L23.4 22h-7.1l-5.6-7.3L4.3 22H1.1l8.1-9.2L.5 2h7.3l5.1 6.7L18.9 2ZM17 20h2.3L6.6 3.9H4.1Z"
                fillRule="evenodd"
              />
            </svg>
          ) : platform === 'YouTube' ? (
            <Youtube className="youtube-mark" size={20} strokeWidth={1.6} aria-hidden="true" />
          ) : (
            <Github size={17} strokeWidth={1.6} aria-hidden="true" />
          )}
        </a>
      ))}
    </nav>
  )
}

function ShareView({ getHash }: { getHash: () => string }) {
  const [copied, setCopied] = useState(false)
  const manual = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  async function copy() {
    const link = new URL(location.pathname, location.origin)
    link.hash = getHash()
    try {
      await navigator.clipboard.writeText(link.href)
      setCopied(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 2100)
      document.dispatchEvent(new Event('playground:copy'))
    } catch {
      const field = manual.current?.querySelector('input')
      if (!field) return
      field.value = link.href
      manual.current?.showPopover()
      field.focus()
      field.select()
    }
  }
  return (
    <>
      <button className="share-view" title="Copy a link to this view" aria-label="Share" onClick={copy}>
        {copied ? <Check /> : <Share />}
        <span>Share</span>
      </button>
      <div role="status" className="share-status">
        {copied && 'Link copied'}
      </div>
      <div className="share-manual" ref={manual} popover="auto">
        <label>
          Copy this view’s link
          <input
            readOnly
            onCopy={(event) => {
              const field = event.currentTarget
              if (
                event.isTrusted &&
                field.selectionStart === 0 &&
                field.selectionEnd === field.value.length
              )
                document.dispatchEvent(new Event('playground:copy'))
            }}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      </div>
    </>
  )
}

type DrawerProps = {
  credit?: Credit
  backHref?: string
  children?: ReactNode
  fullscreen: boolean
  setFullscreen: (on: boolean) => void
  getHash: () => string
  open: boolean
  setOpen: (open: boolean) => void
}

export function PlaygroundDock({
  backHref,
  credit,
  children,
  open,
  setOpen,
  getHash,
  fullscreen,
  setFullscreen,
}: DrawerProps) {
  // In touch fullscreen, a tap reveals the controls briefly without
  // leaving an overlay over a rotating diagram.
  const [touchControls, setTouchControls] = useState(true)
  useEffect(() => {
    if (open || !matchMedia('(hover: none)').matches) return
    let timeout: number
    function reveal() {
      setTouchControls(true)
      window.clearTimeout(timeout)
      timeout = window.setTimeout(() => setTouchControls(false), 2500)
    }
    reveal()
    document.addEventListener('pointerdown', reveal, true)
    return () => {
      window.clearTimeout(timeout)
      document.removeEventListener('pointerdown', reveal, true)
    }
  }, [fullscreen, open])
  const toggle = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    function syncFullscreen() {
      setFullscreen(!!document.fullscreenElement)
      if (!document.fullscreenElement) setOpen(true)
    }
    function shortcut(event: KeyboardEvent) {
      if (document.querySelector('dialog[open], .share-manual:popover-open')) return
      if (event.key === 'Escape' && fullscreen && !document.fullscreenElement) {
        event.stopPropagation()
        setFullscreen(false)
        setOpen(true)
        return
      }
      if (
        event.key.toLowerCase() !== 'c' ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        (event.target instanceof HTMLInputElement && event.target.type !== 'range')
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
      setOpen(true)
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
      <div className="drawer-bar" data-sleep={fullscreen && !open && !touchControls}>
        <div className="lab-navigation">
          {open && backHref && (
            <a href={backHref} className="lab-back" aria-label="Back to Work" title="Back to Work">
              <ArrowLeft size={16} />
              <span className="work-label">Work</span>
              <span className="lab-title">Linear algebra</span>
            </a>
          )}
          {open && credit && <Byline credit={credit} />}
        </div>
        <div className="drawer-actions">
          {open && location.protocol !== 'file:' && <ShareView getHash={getHash} />}
          <button
            ref={toggle}
            className="drawer-toggle"
            aria-label={open ? 'Hide' : 'Controls'}
            aria-controls="drawer-content"
            aria-expanded={open}
            aria-keyshortcuts="c"
            title="Toggle controls (C)"
            onClick={() => setOpen(!open)}
          >
            <span>{open ? 'Hide' : 'Controls'}</span> <ChevronDown />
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
      <div id="drawer-content" inert={!open}>
        <div className="dock">{children}</div>
      </div>
    </div>
  )
}
