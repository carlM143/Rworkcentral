<script setup lang="ts">
import { Save, X } from 'lucide-vue-next'
import type { LocationFormData, LocationGroup } from '~/types/settings/location'
import { useWageOrders, type WageMeta } from '~/composables/admin/compensation/useWageOrders'

const props = defineProps<{
  open: boolean
  /** Location being edited; null when adding. */
  location: LocationGroup | null
  saving?: boolean
  error?: string
}>()

const emit = defineEmits<{
  close: []
  submit: [form: LocationFormData]
}>()

const form = reactive<LocationFormData>({
  location_name: '',
  city: '',
  province: '',
  region_code: '',
  wage_classification: 'non_agriculture',
  status: true,
})

// Regions and wage classifications (same lists as Compensation › Regional Rates)
const wageApi = useWageOrders()
const meta = ref<WageMeta | null>(null)
const loadMeta = async () => {
  if (meta.value) return
  try {
    meta.value = (await wageApi.meta()).data
  } catch {
    meta.value = null
  }
}

// Fill the form each time the modal opens
watch(() => props.open, (open) => {
  if (!open) return
  void loadMeta()
  Object.assign(form, {
    location_name: props.location?.location_name ?? '',
    city: props.location?.city ?? '',
    province: props.location?.province ?? '',
    region_code: props.location?.region_code ?? '',
    wage_classification: props.location?.wage_classification ?? 'non_agriculture',
    status: props.location?.status ?? true,
  })
}, { immediate: true })

const close = () => {
  if (!props.saving) emit('close')
}

const onEscape = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && props.open) close()
}

onMounted(() => window.addEventListener('keydown', onEscape))
onBeforeUnmount(() => window.removeEventListener('keydown', onEscape))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="loc-overlay" @click.self="close">
      <div class="loc-dialog" role="dialog" aria-modal="true" aria-labelledby="loc-form-title">
        <header class="loc-dialog-head">
          <div>
            <h2 id="loc-form-title">{{ location ? 'Edit Location' : 'Add Location' }}</h2>
            <p>
              {{ location && location.records.length > 1
                ? `Changes apply to this location in all ${location.records.length} companies that use it.`
                : 'Assign it to companies in Company Information.' }}
            </p>
          </div>
          <button type="button" class="loc-close" aria-label="Close" :disabled="saving" @click="close">
            <X :size="18" />
          </button>
        </header>

        <form @submit.prevent="emit('submit', { ...form })">
          <div class="loc-grid">
            <label>
              <span>Location Name <b>*</b></span>
              <input v-model="form.location_name" type="text" maxlength="255" required :disabled="saving" placeholder="e.g. Main Office" />
            </label>

            <label>
              <span>City <b>*</b></span>
              <input v-model="form.city" type="text" maxlength="255" required :disabled="saving" placeholder="e.g. Davao City" />
            </label>

            <label>
              <span>Province</span>
              <input v-model="form.province" type="text" maxlength="255" :disabled="saving" placeholder="Optional" />
            </label>

            <label>
              <span>Region <b>*</b></span>
              <select v-model="form.region_code" required :disabled="saving || !meta">
                <option value="" disabled>{{ meta ? 'Select region' : 'Loading regions...' }}</option>
                <option v-for="r in meta?.regions ?? []" :key="r.code" :value="r.code">{{ r.name }}</option>
              </select>
            </label>

            <label>
              <span>Wage Classification</span>
              <select v-model="form.wage_classification" :disabled="saving || !meta">
                <option v-for="c in meta?.classifications ?? []" :key="c.key" :value="c.key">{{ c.name }}</option>
              </select>
            </label>

            <p class="loc-note">The region decides the minimum wage of this location’s employees (Compensation › Regional Rates).</p>

            <label>
              <span>Status</span>
              <select v-model="form.status" :disabled="saving">
                <option :value="true">Active</option>
                <option :value="false">Inactive</option>
              </select>
            </label>
          </div>

          <p v-if="error" class="form-error" role="alert">{{ error }}</p>

          <footer class="loc-dialog-foot">
            <button type="button" class="loc-btn secondary" :disabled="saving" @click="close">Cancel</button>
            <button type="submit" class="loc-btn primary" :disabled="saving">
              <Save :size="14" />
              {{ saving ? 'Saving...' : location ? 'Save Changes' : 'Create Location' }}
            </button>
          </footer>
        </form>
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
  width: min(560px, 100%);
  max-height: 90vh;
  overflow-y: auto;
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

.loc-dialog-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}

.loc-dialog-head p {
  margin: 5px 0 0;
  color: var(--text-secondary);
  font-size: 11px;
}

.loc-close {
  display: inline-flex;
  padding: 6px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--bg-card);
  color: var(--text-secondary);
  cursor: pointer;
}

.loc-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.loc-grid label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.loc-grid label > span {
  font-size: 11px;
  font-weight: 650;
}

.loc-grid b {
  color: var(--red);
}

.loc-grid input,
.loc-grid select {
  width: 100%;
  min-height: 38px;
  padding: 9px 11px;
  border: 1px solid var(--border);
  border-radius: 8px;
  outline: 0;
  background: var(--bg-card-soft);
  color: var(--text-primary);
  font: inherit;
  font-size: 12px;
  color-scheme: light dark;
}

.loc-grid input:focus,
.loc-grid select:focus {
  border-color: var(--primary);
}

.loc-note {
  grid-column: 1 / -1;
  margin: -4px 0 0;
  color: var(--text-muted);
  font-size: 11px;
}

.form-error {
  margin: 10px 0 0;
  color: var(--red);
  font-size: 11px;
  font-weight: 600;
}

.loc-dialog-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}

.loc-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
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

.loc-btn.primary {
  background: #246bfd;
  color: #fff;
}

.loc-btn.secondary {
  border-color: var(--border);
  background: var(--bg-card);
  color: var(--text-primary);
}

@media (max-width: 600px) {
  .loc-grid {
    grid-template-columns: 1fr;
  }
}
</style>
