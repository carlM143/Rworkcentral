/**
 * Promise-based confirmation modal, rendered once by <AppConfirmHost /> in the layout.
 *
 *   const { confirm } = useConfirm()
 *
 *   // Ask only
 *   if (!(await confirm({ title: 'Delete this period?', variant: 'danger', confirmText: 'Delete' }))) return
 *
 *   // Ask and run: the modal shows progress and any error, and closes when it succeeds
 *   await confirm({
 *     title: 'Finalize payroll?',
 *     message: 'This cannot be undone.',
 *     variant: 'warning',
 *     action: () => api.finalize(id),
 *   })
 *
 * Call useConfirm() in setup (it needs the Nuxt app); confirm() can then be called anytime.
 * Replaces window.confirm on the admin side.
 */
import type { ShallowRef } from 'vue'
import type { ConfirmOptions, ConfirmState } from '~/types/confirm'

interface ConfirmStore {
  state: ShallowRef<ConfirmState | null>
  resolver: ((ok: boolean) => void) | null
  /** <AppConfirmHost /> instances on screen; with none, the browser dialog is used */
  hosts: number
}

/**
 * One store per Nuxt app (kept on the app, not in this module): the module can be
 * loaded twice (auto-import vs. explicit import, Windows path casing, hot reload),
 * and every copy must share the same modal.
 */
const storeOf = (): ConfirmStore => {
  const nuxtApp = useNuxtApp() as unknown as { _confirmStore?: ConfirmStore }
  nuxtApp._confirmStore ??= { state: shallowRef(null), resolver: null, hosts: 0 }
  return nuxtApp._confirmStore
}

const errorMessage = (err: unknown) => {
  const e = err as { data?: { message?: string, errors?: Record<string, string[] | string> }, message?: string }
  const first = Object.values(e?.data?.errors ?? {})[0]
  return (Array.isArray(first) ? first[0] : first) || e?.data?.message || e?.message || 'Something went wrong. Please try again.'
}

// Fallback when no modal host is mounted: same result, plain browser dialog.
const browserConfirm = async (options: ConfirmOptions): Promise<boolean> => {
  const text = [options.title, options.message].filter(Boolean).join('\n\n')
  if (!window.confirm(text)) return false
  if (!options.action) return true
  try {
    await options.action()
    return true
  } catch (err) {
    window.alert(errorMessage(err))
    return false
  }
}

export const useConfirm = () => {
  const store = storeOf()

  const close = (ok: boolean) => {
    store.resolver?.(ok)
    store.resolver = null
    store.state.value = store.state.value ? { ...store.state.value, open: false } : null
  }

  const confirm = (options: ConfirmOptions): Promise<boolean> => {
    if (import.meta.server) return Promise.resolve(false)

    if (store.hosts === 0) return browserConfirm(options)

    // A new question replaces one still open (the old one counts as cancelled)
    store.resolver?.(false)

    return new Promise<boolean>((resolve) => {
      store.resolver = resolve
      store.state.value = { ...options, open: true, loading: false, error: '' }
    })
  }

  const accept = async () => {
    const current = store.state.value
    if (!current?.open || current.loading) return

    if (!current.action) {
      close(true)
      return
    }

    store.state.value = { ...current, loading: true, error: '' }
    try {
      await current.action()
      close(true)
    } catch (err) {
      // Stay open so the user can retry or cancel
      store.state.value = { ...current, loading: false, error: errorMessage(err) }
    }
  }

  const cancel = () => {
    if (store.state.value?.loading) return
    close(false)
  }

  /** Used by <AppConfirmHost />: marks a modal as on screen; returns the undo. */
  const registerHost = () => {
    store.hosts++
    return () => {
      store.hosts = Math.max(0, store.hosts - 1)
    }
  }

  return { confirm, state: readonly(store.state), accept, cancel, registerHost }
}
