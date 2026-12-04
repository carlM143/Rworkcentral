<!--
  New / edit overtime request page (/employee/overtime/create, /employee/overtime/edit?id=123).
  Same page frame as the Work-from-Home and Leave request forms.
-->
<script setup lang="ts">
import { ArrowLeft, Clock, TimerReset } from 'lucide-vue-next'
import { employeeRequestError } from '~/composables/employee/leave/useLeave'
import { useOvertime } from '~/composables/employee/overtime/useOvertime'
import type { EmployeeRequest } from '~/composables/employee/useEmployeePortal'
import type { OvertimeRequestRecord } from '~/types/employee/overtime/overtime'
import { overtimeDuration } from '~/utils/employeeRequestTime'

const props = defineProps<{ mode: 'create' | 'edit' }>()

const BASE = '/employee/overtime'

const route = useRoute()
const api = useOvertime()
const { success } = useToast()

const editing = computed(() => props.mode === 'edit')
const editId = computed(() => Number(route.query.id))

const pad = (value: number) => String(value).padStart(2, '0')
const today = () => {
  const now = new Date()
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const form = reactive({ date: today(), startTime: '', endTime: '', endsNextDay: false, reason: '' })
const image = ref<EmployeeRequest['image']>()
const imageLoading = ref(false)
const saving = ref(false)
const formError = ref('')

const minutes = computed(() => overtimeDuration(form.startTime, form.endTime, form.endsNextDay))
const durationText = (value: number | null) => {
  if (!value || value <= 0) return 'Enter valid times'
  const hours = Math.floor(value / 60)
  const rest = value % 60
  return hours ? `${hours} hr${hours === 1 ? '' : 's'}${rest ? ` ${rest} min` : ''}` : `${rest} min`
}

/* ── Edit: load the request ─────────────────────────────── */
const existing = ref<OvertimeRequestRecord | null>(null)
const loadingRecord = ref(false)
const recordError = ref('')
const canEdit = computed(() => !editing.value || existing.value?.status.toLowerCase() === 'pending')

const loadExisting = async () => {
  if (!editId.value) {
    recordError.value = 'Request not found. Verify the link or return to your request list.'
    return
  }
  loadingRecord.value = true
  try {
    existing.value = (await api.list()).find(request => request.raw_id === editId.value) ?? null
    if (!existing.value) {
      recordError.value = 'Request not found. Verify the link or return to your request list.'
      return
    }
    Object.assign(form, {
      date: existing.value.start.slice(0, 10),
      startTime: existing.value.timing.startTime,
      endTime: existing.value.timing.endTime,
      endsNextDay: existing.value.timing.endsNextDay,
      reason: existing.value.reason,
    })
    image.value = existing.value.image ? { ...existing.value.image } : undefined
  } catch (cause) {
    recordError.value = employeeRequestError(cause, 'Unable to load the overtime request.')
  } finally {
    loadingRecord.value = false
  }
}

onMounted(() => { if (editing.value) void loadExisting() })

/* ── Save ───────────────────────────────────────────────── */
const save = async () => {
  if (saving.value || imageLoading.value) return
  if (!form.date) { formError.value = 'Choose the overtime date.'; return }
  if (minutes.value === null) {
    formError.value = 'Enter valid start and end times. For overnight overtime, tick "Ends next day". Maximum is 24 hours.'
    return
  }
  if (!form.reason.trim()) { formError.value = 'Please provide a reason for your request.'; return }

  // Only a newly picked image is sent; removing the current one sends remove_image
  const newImage = image.value?.dataUrl?.startsWith('data:') ? image.value.dataUrl : undefined
  const removeImage = Boolean(existing.value?.image && !image.value)
  const payload = {
    ot_date: form.date,
    start_time: form.startTime,
    end_time: form.endTime,
    ends_next_day: form.endsNextDay,
    reason: form.reason.trim(),
    image: removeImage ? null : newImage,
    remove_image: removeImage,
  }

  saving.value = true
  formError.value = ''
  try {
    const res = editing.value && existing.value
      ? await api.update(existing.value.raw_id, payload)
      : await api.create(payload)
    success(
      editing.value ? 'Overtime Request Updated' : 'Overtime Request Submitted',
      res.message || (editing.value ? 'Your overtime request was updated.' : 'Your overtime request was sent for approval.'),
    )
    await navigateTo(BASE)
  } catch (cause) {
    formError.value = employeeRequestError(cause, editing.value ? 'Unable to update the request.' : 'Unable to submit the request.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="request-form-page">
    <NuxtLink :to="BASE" class="back-link"><ArrowLeft :size="16" /> Back to Overtime Requests</NuxtLink>

    <div class="heading">
      <div class="heading-icon"><TimerReset :size="24" /></div>
      <div>
        <h1>{{ editing ? 'Edit' : 'New' }} Overtime Request</h1>
        <p>Enter the date and time you worked beyond your shift.</p>
      </div>
    </div>

    <div v-if="loadingRecord" class="form-card missing">Loading overtime request…</div>
    <div v-else-if="editing && !existing" class="form-card missing">{{ recordError || 'Request not found.' }}</div>
    <div v-else-if="!canEdit" class="form-card missing">
      This request is {{ existing?.status.toLowerCase() }} and can no longer be edited.
    </div>

    <form v-else class="form-card" @submit.prevent="save">
      <fieldset :disabled="saving" class="fields">
        <label class="full"><span>Overtime Date <b>*</b></span><input v-model="form.date" type="date" required></label>
        <label><span>Start Time <b>*</b></span><input v-model="form.startTime" type="time" required></label>
        <label><span>End Time <b>*</b></span><input v-model="form.endTime" type="time" required></label>
        <label class="full checkbox"><input v-model="form.endsNextDay" type="checkbox"> Ends next day (overnight overtime)</label>
        <p class="full duration"><Clock :size="14" /> Requested duration: <strong>{{ durationText(minutes) }}</strong></p>
        <label class="full">
          <span>Reason <b>*</b></span>
          <textarea v-model="form.reason" rows="4" maxlength="1000" required placeholder="Describe the work done during overtime..." />
        </label>
        <EmployeeRequestImageUpload v-model="image" :required="false" class="full" @busy="imageLoading = $event" />
      </fieldset>

      <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>

      <div class="form-actions">
        <NuxtLink :to="BASE" class="secondary" :class="{ disabled: saving }">Cancel</NuxtLink>
        <button type="submit" class="primary" :disabled="saving || imageLoading">
          {{ saving ? 'Saving…' : imageLoading ? 'Preparing Image…' : editing ? 'Update Request' : 'Submit Request' }}
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
/* Page frame: same as the Work-from-Home and Time Log Correction forms */
.request-form-page { max-width: 1040px; margin: 0 auto; color: var(--text-primary); }
.back-link { display: inline-flex; align-items: center; gap: 7px; margin-bottom: 20px; color: var(--primary); font-size: 12px; font-weight: 600; text-decoration: none; }
.heading { display: flex; align-items: center; gap: 15px; margin-bottom: 20px; }
.heading-icon { display: grid; flex-shrink: 0; width: 52px; height: 52px; place-items: center; border-radius: 12px; background: var(--primary-soft); color: var(--primary); }
.heading h1 { margin: 0 0 5px; font-size: 24px; }
.heading p { margin: 0; color: var(--text-secondary); font-size: 12px; }
.form-card { padding: 24px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); box-shadow: var(--shadow); }
.missing { color: var(--text-secondary); font-size: 13px; }

.fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; min-width: 0; margin: 0; padding: 0; border: 0; }
.fields label { display: flex; min-width: 0; flex-direction: column; gap: 7px; color: var(--text-secondary); font-size: 12px; }
.fields b { color: var(--red, #dc2626); }
.fields input:not([type="checkbox"]), .fields textarea { width: 100%; min-height: 42px; box-sizing: border-box; padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; outline: 0; background: var(--bg-card-soft); color: var(--text-primary); font: inherit; font-size: 13px; }
.fields textarea { min-height: 110px; resize: vertical; }
.fields input:focus, .fields textarea:focus { border-color: var(--primary); box-shadow: 0 0 0 2px var(--primary-soft); }
.fields .checkbox { flex-direction: row; align-items: center; gap: 8px; color: var(--text-primary); }
.full { grid-column: 1 / -1; }
.duration { display: flex; align-items: center; gap: 6px; margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--primary-soft); color: var(--text-secondary); font-size: 12px; }
.duration strong { color: var(--primary); }
.form-error { margin: 16px 0 0; color: var(--red, #dc2626); font-size: 12px; }

.form-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--border); }
.form-actions .primary, .form-actions .secondary { display: inline-flex; min-height: 41px; align-items: center; justify-content: center; padding: 10px 18px; border-radius: 8px; font: inherit; font-size: 12px; font-weight: 600; text-decoration: none; cursor: pointer; }
.primary { border: 0; background: linear-gradient(135deg, #1f68f2, #2878ff); color: #fff; }
.primary:disabled { opacity: .55; cursor: not-allowed; }
.secondary { border: 1px solid var(--border); background: transparent; color: var(--text-primary); }
.secondary.disabled { pointer-events: none; opacity: .55; }

@media (max-width: 640px) {
  .heading h1 { font-size: 20px; }
  .form-card { padding: 16px; }
  .fields { grid-template-columns: 1fr; }
  .form-actions > * { flex: 1; }
}
</style>
