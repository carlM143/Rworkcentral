/** Reusable confirmation modal (components/ui/ConfirmationModal.vue, composables/useConfirm.ts). */

/** primary = normal action, info = notice, warning = risky (orange), danger = destructive (red). */
export type ConfirmVariant = 'primary' | 'info' | 'warning' | 'danger'

export interface ConfirmOptions {
  title: string
  /** Line breaks (\n) are kept. */
  message?: string
  confirmText?: string
  cancelText?: string
  variant?: ConfirmVariant
  /**
   * Optional work to run when the user confirms. The modal shows "Please wait…"
   * and stays open while it runs; if it throws, the error is shown in the modal
   * and the user can retry or cancel. confirm() resolves true only after it succeeds.
   */
  action?: () => unknown | Promise<unknown>
}

export interface ConfirmState extends ConfirmOptions {
  open: boolean
  loading: boolean
  error: string
}
