<!-- Renders the useConfirm() modal. Mounted once in the layout. -->
<script setup lang="ts">
import ConfirmationModal from '~/components/ui/ConfirmationModal.vue'

const { state, accept, cancel, registerHost } = useConfirm()

// Tell useConfirm() a modal is on screen (otherwise it uses the browser dialog)
let unregister: (() => void) | null = null
onMounted(() => {
  unregister = registerHost()
})
onBeforeUnmount(() => {
  unregister?.()
  cancel() // a question still open when the layout goes away counts as "Cancel"
})
</script>

<template>
  <ConfirmationModal
    :open="!!state?.open"
    :title="state?.title ?? ''"
    :message="state?.message"
    :confirm-text="state?.confirmText"
    :cancel-text="state?.cancelText"
    :variant="state?.variant"
    :loading="state?.loading"
    :error="state?.error"
    @confirm="accept"
    @cancel="cancel"
  />
</template>
