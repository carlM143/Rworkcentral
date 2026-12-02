<script setup lang="ts">
import type { LocationGroup } from '~/types/settings/location'

const props = defineProps<{
  /** Location to delete; the dialog is open while this is set. */
  location: LocationGroup | null
  busy?: boolean
}>()

const emit = defineEmits<{
  cancel: []
  confirm: []
}>()

const cancel = () => {
  if (!props.busy) emit('cancel')
}

const onEscape = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && props.location) cancel()
}

onMounted(() => window.addEventListener('keydown', onEscape))
onBeforeUnmount(() => window.removeEventListener('keydown', onEscape))
</script>

<template>
  <Teleport to="body">
    <div v-if="location" class="loc-overlay" @click.self="cancel">
      <div class="loc-dialog" role="dialog" aria-modal="true" aria-labelledby="loc-delete-title">
        <h2 id="loc-delete-title">Delete {{ location.location_name }}?</h2>
        <p>
          <template v-if="location.records.length > 1">
            This removes it from all {{ location.records.length }} companies that use it.
          </template>
          A location used by employees, holidays or calendar events can't be deleted; set it to inactive instead.
          Each company must also keep at least one location.
        </p>
        <footer>
          <button type="button" class="loc-btn secondary" :disabled="busy" @click="cancel">Cancel</button>
          <button type="button" class="loc-btn danger" :disabled="busy" @click="emit('confirm')">
            {{ busy ? 'Deleting...' : 'Delete Location' }}
          </button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.loc-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(5, 15, 30, 0.55);
}

.loc-dialog {
  width: min(420px, 100%);
  padding: 22px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg-card);
  color: var(--text-primary);
  box-shadow: 0 20px 70px rgba(0, 0, 0, 0.27);
}

.loc-dialog h2 {
  margin: 0;
  font-size: 16px;
}

.loc-dialog p {
  margin: 10px 0 0;
  color: var(--text-muted);
  font-size: 11px;
}

footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}

.loc-btn {
  padding: 10px 14px;
  border: 1px solid transparent;
  border-radius: 9px;
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

.loc-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.loc-btn.secondary {
  border-color: var(--border);
  background: var(--bg-card);
  color: var(--text-primary);
}

.loc-btn.danger {
  background: #dc2626;
  color: #fff;
}
</style>
