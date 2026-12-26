type WebKitDocument = Document & {
  webkitFullscreenEnabled?: boolean
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => void
}
type WebKitElement = HTMLElement & { webkitRequestFullscreen?: () => void }
type Orientation = ScreenOrientation & { lock?: (direction: 'landscape') => Promise<void> }

export type MobileDisplay = 'ready' | 'active' | 'blocked' | 'ios' | 'unsupported' | 'standalone'

// The game, its HUD and the film canvas must share one fullscreen element.
export function mountMobileDisplay(root: WebKitElement, update: (mode: MobileDisplay) => void) {
  const doc = document as WebKitDocument
  const ios = navigator as Navigator & { standalone?: boolean }
  const standalone =
    ios.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
  const standard = typeof root.requestFullscreen === 'function' && doc.fullscreenEnabled !== false
  const supported = standard || (!!root.webkitRequestFullscreen && doc.webkitFullscreenEnabled !== false)
  const orientation = screen.orientation as Orientation | undefined
  let active = false
  let automatic = true
  let returningToTitle = false
  let disposed = false

  function unlock() {
    try {
      orientation?.unlock?.()
    } catch {
      // The browser may already have released the lock when exiting fullscreen.
    }
  }
  async function landscape() {
    try {
      await orientation?.lock?.('landscape')
    } catch {
      // Unsupported or locked by the OS. The portrait menu still offers a rotation cue.
    }
  }
  function changed() {
    const full = (doc.fullscreenElement ?? doc.webkitFullscreenElement) === root
    if (disposed || full === active) return
    active = full
    update(active ? 'active' : 'ready')
    if (active) void landscape()
    else {
      // Respect an explicit exit, including the phone's system Back gesture.
      automatic = returningToTitle
      returningToTitle = false
      unlock()
    }
  }
  function denied() {
    if (disposed || active) return
    automatic = false
    update('blocked')
  }
  async function enter() {
    try {
      if (standard) await root.requestFullscreen({ navigationUI: 'hide' })
      else root.webkitRequestFullscreen?.()
      changed()
    } catch {
      denied()
    }
  }
  async function exit() {
    try {
      if (standard) await doc.exitFullscreen()
      else doc.webkitExitFullscreen?.()
    } catch {
      // A system exit may already be in flight.
    }
    changed()
  }

  update(standalone ? 'standalone' : supported ? 'ready' : 'standalone' in ios ? 'ios' : 'unsupported')
  doc.addEventListener('fullscreenchange', changed)
  doc.addEventListener('webkitfullscreenchange', changed)
  root.addEventListener('webkitfullscreenerror', denied)
  return {
    // Call directly from the tap handler while user activation is still valid.
    handle(action: string) {
      const start = ['new', 'continue', 'level', 'replay'].includes(action)
      if (standalone) {
        if (start) void landscape()
        else if (action === 'title') unlock()
      } else if (supported) {
        if (action === 'fullscreen') {
          if (active) void exit()
          else void enter()
        } else if (start && automatic && !active) void enter()
        else if (action === 'title' && active) {
          returningToTitle = true
          void exit()
        }
      }
    },
    dispose() {
      disposed = true
      doc.removeEventListener('fullscreenchange', changed)
      doc.removeEventListener('webkitfullscreenchange', changed)
      root.removeEventListener('webkitfullscreenerror', denied)
      if (active || standalone) unlock()
      if (active) void exit()
    },
  }
}
