<!--
  Reusable confirmation modal (admin and employee side).

  Two ways to use it:
   1. Promise style (recommended):  const { confirm } = useConfirm()
        if (await confirm({ title: 'Delete?', variant: 'danger' })) { ... }
      The single <AppConfirmHost /> in the layout renders it.
   2. Directly in a template with :open / @confirm / @cancel (older pages).
-->
<script setup lang="ts">
import { AlertTriangle, HelpCircle, Info } from 'lucide-vue-next'
import type { ConfirmVariant } from '~/types/confirm'

const props = withDefaults(defineProps<{
  open: boolean
  title: string
  message?: string
  confirmText?: string
  cancelText?: string
  variant?: ConfirmVariant
  loading?: boolean
  /** Shown under the message, e.g. when the action failed (the modal stays open). */
  error?: string
}>(), {
  message: '',
  confirmText: 'Confirm',
  cancelText: 'Cancel',
  variant: 'primary',
  loading: false,
  error: '',
})

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const confirmButton = ref<HTMLElement | null>(null)

// Close with the Esc key
const onKeydown = (e: KeyboardEvent) => {
  if (props.open && e.key === 'Escape' && !props.loading) emit('cancel')
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

// Keyboard users land on the main action when the modal opens
watch(() => props.open, async (open) => {
  if (!open) return
  await nextTick()
  ;(confirmButton.value?.querySelector('button') ?? confirmButton.value)?.focus?.()
})

const icon = computed(() => ({ danger: AlertTriangle, warning: AlertTriangle, info: Info, primary: HelpCircle })[props.variant])
</script>

<template>
  <Teleport to="body">
    <Transition name="cm">
      <div
        v-if="open"
        class="cm-overlay"
        @click.self="!loading && emit('cancel')"
      >
        <div
          class="cm-card"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cm-title"
          :aria-describedby="message ? 'cm-message' : undefined"
        >
          <div class="cm-icon" :class="`cm-icon--${variant}`">
            <component :is="icon" :size="22" />
          </div>

          <h3 id="cm-title" class="cm-title">
            {{ title }}
          </h3>

          <p v-if="message" id="cm-message" class="cm-message">
            {{ message }}
          </p>

          <!-- Optional extra content (details, a list, a reason field...) -->
          <div v-if="$slots.default" class="cm-body">
            <slot />
          </div>

          <p v-if="error" class="cm-error" role="alert">
            {{ error }}
          </p>

          <div class="cm-actions">
            <AppButton
              variant="secondary"
              :disabled="loading"
              @click="emit('cancel')"
            >
              {{ cancelText }}
            </AppButton>

            <span ref="confirmButton">
              <AppButton
                :disabled="loading"
                :class="`cm-btn--${variant}`"
                @click="emit('confirm')"
              >
                {{ loading ? 'Please wait…' : confirmText }}
              </AppButton>
            </span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.cm-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgb(0 0 0 / 60%);
  backdrop-filter: blur(3px);
}

.cm-card {
  width: 100%;
  max-width: 440px;
  padding: 26px 24px 22px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg-card);
  box-shadow: 0 20px 50px rgb(0 0 0 / 40%);
  text-align: center;
}

.cm-icon {
  display: grid;
  width: 48px;
  height: 48px;
  margin: 0 auto 14px;
  place-items: center;
  border-radius: 50%;
}

.cm-icon--primary,
.cm-icon--info {
  background: rgb(59 130 246 / 12%);
  color: #3b82f6;
}

.cm-icon--warning {
  background: rgb(251 146 60 / 12%);
  color: #fb923c;
}

.cm-icon--danger {
  background: rgb(248 113 113 / 12%);
  color: #f87171;
}

.cm-title {
  margin: 0;
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 700;
}

.cm-message {
  margin: 8px 0 0;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-line; /* keeps the line breaks (\n) in the message */
}

.cm-body {
  margin-top: 14px;
  text-align: left;
}

.cm-error {
  margin: 12px 0 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: rgb(248 113 113 / 10%);
  color: #f87171;
  font-size: 12px;
}

.cm-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  margin-top: 22px;
}

.cm-btn--warning {
  background: #ea580c !important;
  border-color: #ea580c !important;
}

.cm-btn--danger {
  background: #dc2626 !important;
  border-color: #dc2626 !important;
}

/* Fade + scale animation */
.cm-enter-active,
.cm-leave-active {
  transition: opacity .2s ease;
}

.cm-enter-active .cm-card,
.cm-leave-active .cm-card {
  transition: transform .2s ease;
}

.cm-enter-from,
.cm-leave-to {
  opacity: 0;
}

.cm-enter-from .cm-card,
.cm-leave-to .cm-card {
  transform: scale(.95);
}

@media (prefers-reduced-motion: reduce) {
  .cm-enter-active,
  .cm-leave-active,
  .cm-enter-active .cm-card,
  .cm-leave-active .cm-card {
    transition: none;
  }
}
</style>
