<!--
  Adjust Credits: add or deduct leave credits for ONE employee and ONE leave type,
  with a reason. Saved as an "adjustment" in the leave credit ledger (audit trail).
  POST /admin/leave-credit-transactions/adjust
-->
<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ArrowRight, Check, Minus, Plus, Search, SlidersHorizontal, X } from 'lucide-vue-next'
import type { EmployeeLeaveBalance } from '~/types/leaveBalance'

const props = defineProps<{
  open: boolean
  employees: EmployeeLeaveBalance[]
  /** Optional: employee chosen beforehand (e.g. from a table row). */
  employeeId?: number | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved'): void
}>()

const { $api } = useNuxtApp()
const toast = useToast() as Record<string, (title: string, message?: string) => void>

const form = reactive({
  employeeId: null as number | null,
  policyId: null as number | null,
  action: 'add' as 'add' | 'deduct',
  days: '' as string | number,
  remarks: '',
})
const employeeSearch = ref('')
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const searchInput = ref<HTMLInputElement | null>(null)

const reset = () => {
  form.employeeId = props.employeeId ?? null
  form.policyId = null
  form.action = 'add'
  form.days = ''
  form.remarks = ''
  employeeSearch.value = ''
  errors.value = {}
}

watch(() => props.open, async (isOpen) => {
  if (!isOpen) return
  reset()
  await nextTick()
  searchInput.value?.focus()
})

const employeeChoices = computed(() => {
  const term = employeeSearch.value.trim().toLowerCase()
  return [...props.employees]
    .sort((a, b) => a.employee.localeCompare(b.employee))
    .filter(e => !term
      || e.employee.toLowerCase().includes(term)
      || String(e.emp_id ?? '').toLowerCase().includes(term)
      || (e.department ?? '').toLowerCase().includes(term))
})

const selectedEmployee = computed(() =>
  props.employees.find(e => e.employee_id === form.employeeId) ?? null,
)

const leaveChoices = computed(() => selectedEmployee.value?.records ?? [])

const selectedRecord = computed(() =>
  leaveChoices.value.find(r => r.leave_policy_id === form.policyId) ?? null,
)

watch(() => form.employeeId, () => {
  form.policyId = leaveChoices.value.length === 1 ? leaveChoices.value[0]!.leave_policy_id : null
})

const daysValue = computed(() => Number(form.days) || 0)
const current = computed(() => Number(selectedRecord.value?.available ?? 0))
const after = computed(() => Math.round((current.value + (form.action === 'add' ? daysValue.value : -daysValue.value)) * 100) / 100)

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2))

const problems = computed(() => {
  const p: Record<string, string> = {}
  if (!form.employeeId) p.employee_id = 'Select an employee.'
  if (!form.policyId) p.leave_policy_id = 'Select a leave type.'
  if (daysValue.value <= 0) p.days = 'Enter the number of days (e.g. 1 or 0.5).'
  else if (!/^\d+(\.\d{1,2})?$/.test(String(form.days))) p.days = 'Use up to 2 decimal places.'
  else if (form.action === 'deduct' && after.value < 0) p.days = `Only ${fmt(current.value)} day(s) available to deduct.`
  if (form.remarks.trim().length < 5) p.remarks = 'Write a reason (at least 5 characters).'
  return p
})
const canSave = computed(() => !saving.value)

const pickEmployee = (id: number) => {
  form.employeeId = id
  employeeSearch.value = ''
  delete errors.value.employee_id
}
const changeEmployee = async () => {
  form.employeeId = null
  await nextTick()
  searchInput.value?.focus()
}

// Clear a field's error as soon as it becomes valid
watch(problems, (p) => {
  for (const key of Object.keys(errors.value)) if (!p[key]) delete errors.value[key]
})

const close = () => { if (!saving.value) emit('close') }

const save = async () => {
  errors.value = { ...problems.value }
  if (Object.keys(errors.value).length) return

  saving.value = true
  try {
    await $api('/admin/leave-credit-transactions/adjust', {
      method: 'POST',
      body: {
        employee_id: form.employeeId,
        leave_policy_id: form.policyId,
        action: form.action,
        days: daysValue.value,
        remarks: form.remarks.trim(),
      },
    })
    const verb = form.action === 'add' ? 'Added' : 'Deducted'
    toast.success?.('Leave credits adjusted', `${verb} ${fmt(daysValue.value)} day(s) of ${selectedRecord.value?.leave_type ?? 'leave'} for ${selectedEmployee.value?.employee}.`)
    emit('saved')
    emit('close')
  } catch (err: any) {
    const data = err?.data ?? err?.response?._data ?? {}
    const fieldErrors: Record<string, string> = {}
    for (const [k, v] of Object.entries(data.errors ?? {})) fieldErrors[k] = Array.isArray(v) ? String(v[0]) : String(v)
    errors.value = fieldErrors
    const status = err?.response?.status ?? err?.statusCode
    const message = status === 403
      ? 'You do not have permission to adjust leave credits.'
      : (Object.values(fieldErrors)[0] || data.message || 'Unable to save the adjustment.')
    toast.error?.('Adjustment not saved', message)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="lca-fade">
      <div v-if="open" class="lca-overlay" @mousedown.self="close" @keydown.esc="close">
        <form class="lca-panel" role="dialog" aria-modal="true" aria-labelledby="lca-title" @submit.prevent="save">
          <header class="lca-head">
            <span class="lca-head-icon"><SlidersHorizontal :size="18" /></span>
            <div>
              <h2 id="lca-title">Adjust Leave Credits</h2>
              <p>Add or deduct credits for one employee and leave type. Every adjustment is recorded with your name and reason.</p>
            </div>
            <button type="button" class="lca-x" aria-label="Close" :disabled="saving" @click="close"><X :size="16" /></button>
          </header>

          <div class="lca-body">
            <!-- EMPLOYEE -->
            <div class="lca-field">
              <span>Employee *</span>

              <!-- Selected employee -->
              <div v-if="selectedEmployee" class="lca-picked">
                <span class="lca-picked-check"><Check :size="14" /></span>
                <div class="lca-picked-info">
                  <strong>{{ selectedEmployee.employee }}</strong>
                  <small>{{ selectedEmployee.emp_id }}{{ selectedEmployee.department ? ` · ${selectedEmployee.department}` : '' }}</small>
                </div>
                <button type="button" class="lca-link" :disabled="saving" @click="changeEmployee">Change</button>
              </div>

              <!-- Search + list -->
              <template v-else>
                <div class="lca-search" :class="{ invalid: errors.employee_id }">
                  <Search :size="14" />
                  <input
                    ref="searchInput"
                    v-model="employeeSearch"
                    type="text"
                    placeholder="Search name, employee ID or department…"
                    autocomplete="off"
                    @keydown.enter.prevent="employeeChoices.length === 1 && pickEmployee(employeeChoices[0]!.employee_id)"
                  >
                </div>
                <div class="lca-list" role="listbox" aria-label="Employees">
                  <button
                    v-for="e in employeeChoices"
                    :key="e.employee_id"
                    type="button"
                    role="option"
                    :aria-selected="false"
                    class="lca-option"
                    @click="pickEmployee(e.employee_id)"
                  >
                    <strong>{{ e.employee }}</strong>
                    <small>{{ e.emp_id }}{{ e.department ? ` · ${e.department}` : '' }}</small>
                  </button>
                  <p v-if="!employeeChoices.length" class="lca-muted lca-empty">No employee matches the search.</p>
                </div>
              </template>
              <small v-if="errors.employee_id" class="lca-error">{{ errors.employee_id }}</small>
            </div>

            <!-- LEAVE TYPE -->
            <div class="lca-field">
              <span>Leave Type *</span>
              <select v-model="form.policyId" :disabled="!selectedEmployee" :class="{ invalid: errors.leave_policy_id }">
                <option :value="null" disabled>{{ selectedEmployee ? 'Select a leave type' : 'Select an employee first' }}</option>
                <option v-for="r in leaveChoices" :key="r.leave_policy_id" :value="r.leave_policy_id">
                  {{ r.leave_type || `Policy #${r.leave_policy_id}` }} — {{ fmt(Number(r.available)) }} day(s) available
                </option>
              </select>
              <small v-if="selectedEmployee && !leaveChoices.length" class="lca-muted">This employee has no eligible paid leave policy.</small>
              <small v-if="errors.leave_policy_id" class="lca-error">{{ errors.leave_policy_id }}</small>
            </div>

            <!-- ACTION + DAYS -->
            <div class="lca-grid">
              <div class="lca-field">
                <span>Action *</span>
                <div class="lca-toggle" role="radiogroup" aria-label="Action">
                  <button type="button" :class="{ on: form.action === 'add' }" :aria-checked="form.action === 'add'" role="radio" @click="form.action = 'add'">
                    <Plus :size="14" /> Add
                  </button>
                  <button type="button" :class="{ on: form.action === 'deduct', minus: true }" :aria-checked="form.action === 'deduct'" role="radio" @click="form.action = 'deduct'">
                    <Minus :size="14" /> Deduct
                  </button>
                </div>
              </div>
              <div class="lca-field">
                <span>Days *</span>
                <input v-model="form.days" type="number" min="0.5" step="0.5" inputmode="decimal" placeholder="e.g. 1 or 0.5" :class="{ invalid: errors.days }">
                <small v-if="errors.days" class="lca-error">{{ errors.days }}</small>
              </div>
            </div>

            <!-- PREVIEW -->
            <div v-if="selectedRecord" class="lca-preview">
              <div>
                <small>Current</small>
                <strong>{{ fmt(current) }}</strong>
              </div>
              <ArrowRight :size="16" />
              <div>
                <small>After {{ form.action === 'add' ? 'adding' : 'deducting' }}</small>
                <strong :class="{ neg: after < 0, up: form.action === 'add' && daysValue > 0, down: form.action === 'deduct' && daysValue > 0 }">{{ fmt(after) }}</strong>
              </div>
              <em>day(s) of {{ selectedRecord.leave_type }} · {{ new Date().getFullYear() }}</em>
            </div>

            <!-- REASON -->
            <div class="lca-field">
              <span>Reason *</span>
              <textarea
                v-model="form.remarks"
                rows="3"
                maxlength="1000"
                placeholder="e.g. Opening balance from previous system, carry-over from 2025, correction of wrong deduction…"
                :class="{ invalid: errors.remarks }"
              />
              <small v-if="errors.remarks" class="lca-error">{{ errors.remarks }}</small>
              <small v-else-if="form.remarks.trim().length < 5" class="lca-muted">{{ form.remarks.trim().length }}/5 characters minimum</small>
            </div>
          </div>

          <footer class="lca-foot">
            <button type="button" class="lca-btn" :disabled="saving" @click="close">Cancel</button>
            <button type="submit" class="lca-btn primary" :disabled="!canSave">
              {{ saving ? 'Saving…' : 'Save Adjustment' }}
            </button>
          </footer>
        </form>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.lca-overlay { position: fixed; inset: 0; z-index: 1500; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(5, 10, 20, .55); backdrop-filter: blur(3px); }
.lca-panel { display: flex; flex-direction: column; width: min(560px, 100%); max-height: calc(100vh - 32px); border: 1px solid var(--border); border-radius: 14px; background: var(--bg-card); color: var(--text-primary); box-shadow: 0 24px 60px rgba(0, 0, 0, .35); }
.lca-head { display: flex; align-items: flex-start; gap: 12px; padding: 18px 18px 14px; border-bottom: 1px solid var(--border); }
.lca-head h2 { margin: 0; font-size: 15px; font-weight: 700; }
.lca-head p { margin: 4px 0 0; color: var(--text-muted); font-size: 11px; line-height: 1.45; }
.lca-head-icon { display: grid; flex-shrink: 0; place-items: center; width: 36px; height: 36px; border-radius: 10px; background: var(--primary-soft); color: var(--primary); }
.lca-x { display: grid; flex-shrink: 0; place-items: center; width: 30px; height: 30px; margin-left: auto; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); color: var(--text-muted); cursor: pointer; }
.lca-body { display: flex; flex-direction: column; gap: 14px; padding: 16px 18px; overflow-y: auto; }
.lca-field { display: flex; flex-direction: column; gap: 6px; }
.lca-field > span { color: var(--text-secondary); font-size: 11px; font-weight: 600; }
.lca-panel *, .lca-panel *::before, .lca-panel *::after { box-sizing: border-box; }
.lca-field input, .lca-field select, .lca-field textarea { width: 100%; padding: 9px 11px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); color: var(--text-primary); font: inherit; font-size: 12px; outline: none; }
.lca-search { display: flex; align-items: center; gap: 8px; padding: 0 11px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); color: var(--text-muted); }
.lca-search:focus-within { border-color: var(--primary); }
.lca-field .lca-search input { padding: 9px 0; border: 0; background: transparent; }
.lca-list { display: flex; flex-direction: column; gap: 2px; max-height: 190px; padding: 4px; overflow-y: auto; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); }
.lca-option { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; width: 100%; padding: 7px 10px; border: 0; border-radius: 6px; background: transparent; color: var(--text-primary); font: inherit; text-align: left; cursor: pointer; }
.lca-option strong { font-size: 12.5px; font-weight: 600; }
.lca-option small { color: var(--text-muted); font-size: 11px; }
.lca-option:hover, .lca-option:focus-visible { background: var(--primary-soft); outline: none; }
.lca-empty { margin: 0; padding: 10px; text-align: center; }
.lca-picked { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--primary); border-radius: 8px; background: var(--primary-soft); }
.lca-picked-check { display: grid; flex-shrink: 0; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--primary); color: #fff; }
.lca-picked-info { display: flex; flex-direction: column; min-width: 0; }
.lca-picked-info strong { font-size: 13px; }
.lca-picked-info small { color: var(--text-muted); font-size: 11px; }
.lca-link { margin-left: auto; padding: 4px 8px; border: 0; background: transparent; color: var(--primary); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.lca-field input:focus, .lca-field select:focus, .lca-field textarea:focus { border-color: var(--primary); }
.lca-field select:disabled { opacity: .55; }
.lca-field textarea { resize: vertical; }
.invalid { border-color: var(--red) !important; }
.lca-error { color: var(--red); font-size: 10.5px; }
.lca-muted { color: var(--text-muted); font-size: 10.5px; }
.lca-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.lca-toggle { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.lca-toggle button { display: inline-flex; align-items: center; justify-content: center; gap: 5px; height: 38px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); color: var(--text-muted); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.lca-toggle button.on { border-color: var(--green); background: color-mix(in srgb, var(--green) 14%, transparent); color: var(--green); }
.lca-toggle button.on.minus { border-color: var(--red); background: color-mix(in srgb, var(--red) 14%, transparent); color: var(--red); }
.lca-preview { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 12px 14px; border: 1px dashed var(--border); border-radius: 10px; background: var(--bg-card-soft); color: var(--text-muted); }
.lca-preview div { display: flex; flex-direction: column; gap: 2px; }
.lca-preview small { font-size: 10px; }
.lca-preview strong { color: var(--text-primary); font-size: 20px; }
.lca-preview strong.up { color: var(--green); }
.lca-preview strong.down { color: var(--orange, #f59e0b); }
.lca-preview strong.neg { color: var(--red); }
.lca-preview em { margin-left: auto; font-size: 11px; font-style: normal; }
.lca-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 18px; border-top: 1px solid var(--border); }
.lca-btn { height: 36px; padding: 0 16px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); color: var(--text-primary); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.lca-btn.primary { border-color: var(--primary); background: var(--primary); color: #fff; }
.lca-btn:disabled { opacity: .5; cursor: not-allowed; }
.lca-fade-enter-active, .lca-fade-leave-active { transition: opacity .15s ease; }
.lca-fade-enter-from, .lca-fade-leave-to { opacity: 0; }
@media (max-width: 560px) { .lca-grid { grid-template-columns: 1fr; } .lca-preview em { margin-left: 0; } }
</style>
