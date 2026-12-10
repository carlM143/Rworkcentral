const STYLE_ID = 'theme-transition-style'
const CSS = `
::view-transition-old(root), ::view-transition-new(root) { animation: none; mix-blend-mode: normal; }
::view-transition-old(root) { z-index: 1; }
::view-transition-new(root) { z-index: 2; }
.theme-icon-enter-active, .theme-icon-leave-active { transition: transform .35s cubic-bezier(.34, 1.56, .64, 1), opacity .2s ease; }
.theme-icon-enter-from { transform: rotate(-120deg) scale(.4); opacity: 0; }
.theme-icon-leave-to { transform: rotate(120deg) scale(.4); opacity: 0; }
`

/** Adds the animation CSS once (so no CSS file needs editing). */
const ensureStyle = () => {
  if (document.getElementById(STYLE_ID)) return
  const el = document.createElement('style')
  el.id = STYLE_ID
  el.textContent = CSS
  document.head.appendChild(el)
}

export const switchTheme = async (event: MouseEvent | undefined, flip: () => void) => {
  if (!import.meta.client) return flip()
  ensureStyle()

  const doc = document as Document & {
    startViewTransition?: (cb: () => Promise<void> | void) => { ready: Promise<void> }
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!doc.startViewTransition || reduce) return flip()

  // Circle starts at the button and grows until it covers the whole screen.
  const x = event?.clientX ?? window.innerWidth - 60
  const y = event?.clientY ?? 40
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))

  const transition = doc.startViewTransition(async () => {
    flip()
    await nextTick()
  })

  await transition.ready
  document.documentElement.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
    { duration: 600, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' },
  )
}