<script setup lang="ts">
import {
  X,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Printer,
  Paperclip,
  Save,
  Send,
  ShieldCheck,
  FileText,
  Upload,
} from 'lucide-vue-next'
import { employeeWfhError, useWorkFromHome } from '~/composables/employee/work-from-home/useWorkFromHome'
import type { WfhActivityLogEntry, WfhActivityLogResponse } from '~/types/employee/work-from-home/workFromHome'
import { printWfhActivityLogForm } from '~/utils/wfhActivityLogPrint'

const props = defineProps<{
  open: boolean
  requestId: number | null
  date: string | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved', mode: 'draft' | 'submit'): void
}>()

const api = useWorkFromHome()
const { success } = useToast()

const loading = ref(false)
const saving = ref(false)
const error = ref('')
const logData = ref<WfhActivityLogResponse | null>(null)

const entries = ref<WfhActivityLogEntry[]>([])
const endOfDaySummary = ref('')
const employeeCertified = ref(false)
const selectedImages = ref<File[]>([])
const selectedDocument = ref<File | null>(null)
const entryProofFiles = ref<Record<number, File>>({})
const savingProgress = ref(false)

const close = () => {
  if (saving.value) return
  emit('update:open', false)
}

const calcDurationMinutes = (start: string, end: string): number => {
  if (!start || !end) return 0
  const [sh, sm] = start.split(':').map(Number)
  const [eh, em] = end.split(':').map(Number)
  if ([sh, sm, eh, em].some(Number.isNaN)) return 0
  let diff = (eh * 60 + em) - (sh * 60 + sm)
  if (diff <= 0) diff += 24 * 60
  return diff
}

const totalLoggedMinutes = computed(() =>
  entries.value.reduce((sum, row) => {
    if (!row.task_description?.trim()) return sum
    return sum + calcDurationMinutes(row.start_time, row.end_time)
  }, 0),
)

const totalLoggedLabel = computed(() => {
  const mins = totalLoggedMinutes.value
  const hrs = Math.floor(mins / 60)
  const rem = mins % 60
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs}.0 hrs`
})

const loggedTaskCount = computed(() =>
  entries.value.filter(row => row.task_description?.trim()).length,
)

const isReadOnly = computed(() => !logData.value?.cutoff?.can_edit)

const shiftStart = computed(() => logData.value?.shift_start || logData.value?.default_slots?.[0]?.start_time || '08:00')
const shiftEnd = computed(() => {
  if (logData.value?.shift_end) return logData.value.shift_end
  const slots = logData.value?.default_slots ?? []
  return slots[slots.length - 1]?.end_time || '17:00'
})

const toMinutes = (hhmm: string): number => {
  const [h, m] = (hhmm || '00:00').split(':').map(Number)
  return (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m)
}

const fromMinutes = (total: number): string => {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total))
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
}

const normalizeRowTime = (row: WfhActivityLogEntry, changed: 'start' | 'end') => {
  const minM = toMinutes(shiftStart.value)
  const maxM = toMinutes(shiftEnd.value)
  // For standard same-day shifts, strictly clamp within [shiftStart, shiftEnd] and enforce end > start
  if (maxM <= minM) return

  let s = toMinutes(row.start_time)
  let e = toMinutes(row.end_time)

  if (s < minM) s = minM
  if (s >= maxM) s = Math.max(minM, maxM - 30)

  if (changed === 'start') {
    if (e <= s) e = Math.min(maxM, s + 30)
  } else {
    if (e > maxM) e = maxM
    if (e <= s) e = Math.min(maxM, s + 30)
  }

  if (e > maxM) e = maxM

  row.start_time = fromMinutes(s)
  row.end_time = fromMinutes(e)
}

// Remarks / Output / Progress unlocks only once the submitted tasks are approved
// (by Supervisor "Noted by" or HR acceptance) and not voided.
const canEditProgress = computed(() => {
  const tracker = logData.value?.tracker
  if (!tracker || tracker.status === 'voided') return false
  return tracker.supervisor_status === 'approved' || tracker.status === 'accepted'
})

const formatDisplayDate = (dateStr?: string | null) => {
  if (!dateStr) return '—'
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00`)
  return Number.isNaN(d.getTime())
    ? dateStr
    : d.toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
}

const formatStamp = (iso?: string | null) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

const loadActivityLog = async () => {
  if (!props.requestId || !props.date) return
  loading.value = true
  error.value = ''
  selectedImages.value = []
  selectedDocument.value = null
  entryProofFiles.value = {}

  try {
    const data = await api.getActivityLog(props.requestId, props.date)
    logData.value = data

    const existingEntries = data.tracker?.entries ?? []
    if (existingEntries.length > 0) {
      entries.value = existingEntries.map(e => ({
        id: e.id,
        start_time: e.start_time,
        end_time: e.end_time,
        task_description: e.task_description ?? '',
        remarks_output: e.remarks_output ?? '',
        progress_updated_at: e.progress_updated_at ?? null,
        progress_proof: e.progress_proof ?? null,
        duration_minutes: e.duration_minutes ?? calcDurationMinutes(e.start_time, e.end_time),
      }))
    } else {
      // Start with a single task row within the employee's assigned shift schedule
      const sMin = toMinutes(data.shift_start || data.default_slots[0]?.start_time || '09:00')
      const eMax = toMinutes(data.shift_end || data.default_slots[data.default_slots.length - 1]?.end_time || '18:00')
      const firstStart = fromMinutes(sMin)
      const firstEnd = eMax > sMin ? fromMinutes(Math.min(eMax, sMin + 60)) : fromMinutes((sMin + 60) % (24 * 60))
      entries.value = [{
        start_time: firstStart,
        end_time: firstEnd,
        task_description: '',
        remarks_output: '',
        progress_updated_at: null,
        progress_proof: null,
        duration_minutes: Math.max(1, toMinutes(firstEnd) - sMin),
      }]
    }

    endOfDaySummary.value = data.tracker?.end_of_day_summary ?? ''
    employeeCertified.value = Boolean(data.tracker?.employee_certified)
  } catch (err) {
    error.value = employeeWfhError(err, 'Unable to load WFH Daily Activity Log.')
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, props.requestId, props.date],
  ([isOpen]) => {
    if (isOpen) {
      void loadActivityLog()
    }
  },
  { immediate: true },
)

const addSlot = () => {
  const minM = toMinutes(shiftStart.value)
  const maxM = toMinutes(shiftEnd.value)
  const last = entries.value[entries.value.length - 1]
  let startM = last?.end_time ? toMinutes(last.end_time) : minM

  // Skip standard 12:00-13:00 lunch break automatically
  if (startM === 12 * 60 && maxM >= 13 * 60) startM = 13 * 60
  if (maxM > minM && startM >= maxM) startM = Math.max(minM, maxM - 30)
  if (startM < minM) startM = minM

  const endM = maxM > minM ? Math.min(maxM, startM + 60) : (startM + 60) % (24 * 60)
  entries.value.push({
    start_time: fromMinutes(startM),
    end_time: fromMinutes(endM),
    task_description: '',
    remarks_output: '',
    progress_updated_at: null,
    progress_proof: null,
    duration_minutes: Math.max(1, endM - startM),
  })
}

const removeSlot = (index: number) => {
  if (entries.value.length <= 1) return
  entries.value.splice(index, 1)
}

const onImagesPicked = (event: Event) => {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  selectedImages.value = [...selectedImages.value, ...files].slice(0, 10)
  input.value = ''
}

const onDocumentPicked = (event: Event) => {
  const input = event.target as HTMLInputElement
  selectedDocument.value = input.files?.[0] ?? null
  input.value = ''
}

const onEntryProofPicked = (entryId: number | undefined, event: Event) => {
  if (!entryId) return
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    entryProofFiles.value = { ...entryProofFiles.value, [entryId]: file }
  }
  input.value = ''
}

const removeEntryProof = (entryId: number | undefined) => {
  if (!entryId) return
  const next = { ...entryProofFiles.value }
  delete next[entryId]
  entryProofFiles.value = next
}

const isEntryCompleted = (row: WfhActivityLogEntry) =>
  Boolean(row.task_description?.trim() && row.remarks_output?.trim() && row.progress_proof)

// Strict sequential order: only the first incomplete task can be submitted at a time.
const activeProgressEntryId = computed<number | null>(() => {
  if (!canEditProgress.value) return null
  const firstPending = entries.value.find(r => r.id && r.task_description?.trim() && !isEntryCompleted(r))
  return firstPending?.id ?? null
})

const handleSaveProgress = async () => {
  if (!props.requestId || !props.date || !canEditProgress.value) return
  const activeId = activeProgressEntryId.value
  if (!activeId) return

  const row = entries.value.find(r => r.id === activeId)
  if (!row) return

  const remarks = (row.remarks_output ?? '').trim()
  const file = entryProofFiles.value[activeId]

  if (!remarks) {
    error.value = `Please enter your Progress / Output remarks for "${row.task_description}".`
    return
  }
  if (!file && !row.progress_proof) {
    error.value = `Please attach a Proof file (image or PDF) for "${row.task_description}".`
    return
  }

  savingProgress.value = true
  error.value = ''
  try {
    const res = await api.updateActivityProgress(props.requestId, {
      date_attendance: props.date,
      entries: [{ id: activeId, remarks_output: remarks }],
      proofs: file ? { [activeId]: file } : {},
    })
    success('Task Progress Submitted', res.message || `Submitted progress & proof for "${row.task_description}".`)
    await loadActivityLog()
    emit('saved', 'submit')
  } catch (err) {
    error.value = employeeWfhError(err, 'Unable to save task progress.')
  } finally {
    savingProgress.value = false
  }
}

const completedProgressCount = computed(() =>
  entries.value.filter(isEntryCompleted).length,
)

const handleSave = async (mode: 'draft' | 'submit') => {
  if (!props.requestId || !props.date) return
  error.value = ''

  // Validate every entry is within assigned shift schedule and end > start
  const minM = toMinutes(shiftStart.value)
  const maxM = toMinutes(shiftEnd.value)
  if (maxM > minM) {
    for (let i = 0; i < entries.value.length; i++) {
      const row = entries.value[i]
      const s = toMinutes(row.start_time)
      const e = toMinutes(row.end_time)
      if (e <= s) {
        error.value = `Task #${i + 1}: End time must be after Start time.`
        return
      }
      if (s < minM || e > maxM) {
        error.value = `Task #${i + 1}: Time span must be within your assigned schedule (${logData.value?.schedule_time || `${shiftStart.value} – ${shiftEnd.value}`}).`
        return
      }
    }
  }

  if (mode === 'submit') {
    if (loggedTaskCount.value === 0) {
      error.value = 'Please log at least one task or activity before submitting.'
      return
    }
    if (!employeeCertified.value) {
      error.value = 'Please check the Employee Certification before submitting.'
      return
    }
  }

  saving.value = true
  try {
    await api.submitActivityLog(props.requestId, {
      date_attendance: props.date,
      mode,
      entries: entries.value.map(row => ({
        start_time: row.start_time,
        end_time: row.end_time,
        task_description: row.task_description ?? '',
        remarks_output: row.remarks_output ?? null,
      })),
      end_of_day_summary: endOfDaySummary.value,
      employee_certified: employeeCertified.value,
      images: selectedImages.value,
      document: selectedDocument.value,
    })

    success(
      mode === 'submit' ? 'Activity Log Submitted' : 'Draft Saved',
      mode === 'submit'
        ? 'Your WFH Daily Activity Log was submitted for Supervisor and HR review.'
        : 'Your WFH Daily Activity Log draft has been saved.',
    )
    emit('saved', mode)
    emit('update:open', false)
  } catch (err) {
    error.value = employeeWfhError(err, 'Unable to save WFH Daily Activity Log.')
  } finally {
    saving.value = false
  }
}

const handlePrint = () => {
  if (!logData.value) return
  const d = logData.value
  printWfhActivityLogForm({
    requestNo: d.wfh.request_no,
    date: d.date,
    employeeName: d.employee.name,
    empId: d.employee.emp_id,
    position: d.employee.position,
    department: d.employee.department,
    workSchedule: d.employee.work_schedule,
    scheduleTime: d.schedule_time,
    entries: entries.value.map(e => ({
      start_time: e.start_time,
      end_time: e.end_time,
      task_description: e.task_description,
      remarks_output: e.remarks_output,
      progress_updated_at: e.progress_updated_at,
      progress_proof_name: e.progress_proof?.name ?? null,
      duration_minutes: calcDurationMinutes(e.start_time, e.end_time),
    })),
    endOfDaySummary: endOfDaySummary.value,
    totalWorkedMinutes: totalLoggedMinutes.value,
    employeeCertified: employeeCertified.value,
    certifiedAt: d.tracker?.certified_at,
    submittedAt: d.tracker?.submitted_at,
    supervisorStatus: d.tracker?.supervisor_status,
    supervisorName: d.tracker?.supervisor_approved_by || d.wfh.supervisor_name,
    supervisorReviewedAt: d.tracker?.supervisor_reviewed_at,
    supervisorRemarks: d.tracker?.supervisor_remarks,
    hrStatus: d.tracker?.status,
    hrName: d.tracker?.reviewed_by,
    hrReviewedAt: d.tracker?.reviewed_at,
    hrRemarks: d.tracker?.remarks,
  })
}

const statusLabel = computed(() => {
  const s = logData.value?.tracker?.status ?? 'not_submitted'
  if (s === 'submitted') {
    return logData.value?.tracker?.supervisor_status === 'approved'
      ? 'Noted by Supervisor · Awaiting HR'
      : 'Submitted · Awaiting Supervisor'
  }
  const map: Record<string, string> = {
    not_submitted: 'Not Submitted',
    draft: 'Draft Saved',
    accepted: 'Verified & Posted to Attendance',
    returned: 'Returned for Revision',
    voided: 'Voided (Missed 6:30 PM Cutoff)',
  }
  return map[s] ?? s
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="dal-overlay" @click.self="close">
      <section class="dal-modal" role="dialog" aria-modal="true" aria-labelledby="dal-title">
        <header class="dal-head">
          <div>
            <p class="dal-eyebrow">
              APS.HRA.FL.079 · {{ logData?.wfh.request_no || 'WFH Daily Activity Log' }}
            </p>
            <h2 id="dal-title">Work-From-Home Daily Activity Log</h2>
            <p class="dal-sub">
              {{ formatDisplayDate(date) }}
              <template v-if="logData?.schedule_time"> · Shift: {{ logData.schedule_time }}</template>
            </p>
          </div>
          <div class="dal-head-right">
            <span v-if="logData" class="dal-status-pill" :class="logData.tracker?.status || 'not_submitted'">
              {{ statusLabel }}
            </span>
            <button
              v-if="logData"
              type="button"
              class="dal-icon-btn"
              title="Print / Save as PDF (APS.HRA.FL.079)"
              @click="handlePrint"
            >
              <Printer :size="16" />
              <span>Print PDF</span>
            </button>
            <button type="button" class="dal-close-btn" aria-label="Close" @click="close">
              <X :size="18" />
            </button>
          </div>
        </header>

        <div v-if="loading" class="dal-loading">
          Loading Daily Activity Log…
        </div>

        <div v-else-if="logData" class="dal-body">
          <!-- Cutoff / Status Banners -->
          <div v-if="logData.cutoff.is_voided" class="dal-banner danger">
            <AlertTriangle :size="16" />
            <div>
              <strong>Scheduled Time Out Cutoff ({{ logData.cutoff.cutoff_time }}) Passed — Record Voided</strong>
              <p>This WFH Daily Activity Log was not submitted before your scheduled Time Out ({{ logData.cutoff.cutoff_time }}) and is rendered null and void.</p>
            </div>
          </div>

          <div v-else-if="logData.cutoff.is_returned" class="dal-banner warning">
            <AlertTriangle :size="16" />
            <div>
              <strong>Returned for Revision</strong>
              <p>
                {{ logData.tracker?.supervisor_remarks || logData.tracker?.remarks || 'Please revise and resubmit your activity log.' }}
                <br />
                <small>Note: Returned logs may be corrected and resubmitted even after your scheduled Time Out ({{ logData.cutoff.cutoff_time }}).</small>
              </p>
            </div>
          </div>

          <div v-else-if="logData.tracker?.status === 'accepted'" class="dal-banner success">
            <CheckCircle2 :size="16" />
            <div>
              <strong>Verified &amp; Posted to Attendance</strong>
              <p>
                Noted by {{ logData.tracker.supervisor_approved_by || 'Supervisor' }}
                <template v-if="logData.tracker.supervisor_reviewed_at"> ({{ formatStamp(logData.tracker.supervisor_reviewed_at) }})</template>
                · Verified by HR {{ logData.tracker.reviewed_by || '' }}
                <template v-if="logData.tracker.reviewed_at"> ({{ formatStamp(logData.tracker.reviewed_at) }})</template>.
                This log is locked and credited to your attendance record.
              </p>
            </div>
          </div>

          <div v-else-if="logData.tracker?.status === 'submitted'" class="dal-banner info">
            <Clock :size="16" />
            <div>
              <strong>Submitted — Awaiting Dual Verification</strong>
              <p>
                Submitted on {{ formatStamp(logData.tracker.submitted_at) }}.
                Supervisor ("Noted by"): <strong>{{ logData.tracker.supervisor_status === 'approved' ? `Approved by ${logData.tracker.supervisor_approved_by}` : 'Pending' }}</strong>
                · HR Final Verification: <strong>Pending</strong>.
              </p>
            </div>
          </div>

          <div v-else class="dal-banner notice">
            <Clock :size="16" />
            <div>
              <strong>Same-Day Cutoff: {{ logData.cutoff.cutoff_time }} (Your Scheduled Time Out)</strong>
              <p>
                Add your tasks with their time spans below and submit before <strong>{{ logData.cutoff.cutoff_time }}</strong> today.
                Once approved by your Supervisor/HR, you can log progress and attach proof for each completed task.
              </p>
            </div>
          </div>

          <div v-if="logData.tracker?.entries_edited_by" class="dal-banner info">
            <Clock :size="16" />
            <div>
              <strong>Tasks Updated by {{ logData.tracker.entries_edited_by }}</strong>
              <p>
                Your WFH Daily Activity Log tasks were edited by <strong>{{ logData.tracker.entries_edited_by }}</strong>
                <template v-if="logData.tracker.entries_edited_at"> on {{ formatStamp(logData.tracker.entries_edited_at) }}</template>.
              </p>
            </div>
          </div>

          <div v-if="canEditProgress" class="dal-banner success">
            <CheckCircle2 :size="16" />
            <div>
              <strong>Tasks Approved — Submit Progress &amp; Proof per Task ({{ completedProgressCount }} / {{ loggedTaskCount }} completed)</strong>
              <p>
                For each completed task below, enter your <strong>Progress / Output</strong> and attach a <strong>Proof file (image or PDF)</strong> (both are required).
                Each submission automatically records the timestamp for Supervisor and HR monitoring.
              </p>
            </div>
          </div>

          <p v-if="error" class="dal-error" role="alert">{{ error }}</p>

          <!-- Activity Log Table -->
          <div class="dal-table-card">
            <div class="dal-table-head">
              <div>
                <h3>Activity Log Tasks &amp; Time Spans</h3>
                <p>
                  {{ canEditProgress
                    ? 'Your tasks are approved. Log progress and attach proof whenever a task is completed.'
                    : `Add each task and set its time span for your assigned shift (${logData.employee.work_schedule}).` }}
                </p>
              </div>
              <div class="dal-summary-chip">
                <Clock :size="14" />
                <span><strong>{{ loggedTaskCount }}</strong> tasks · <strong>{{ totalLoggedLabel }}</strong> logged</span>
              </div>
            </div>

            <div class="dal-table-wrap">
              <table class="dal-table">
                <thead>
                  <tr>
                    <th class="dal-th-time">Time Span</th>
                    <th>Task / Activity Description</th>
                    <th v-if="canEditProgress">Progress &amp; Proof (Completed Tasks)</th>
                    <th v-if="!isReadOnly" class="dal-th-act" />
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, idx) in entries" :key="idx">
                    <td class="dal-td-time" data-label="Time Span">
                      <div class="dal-mobile-row-label">Task #{{ idx + 1 }} · Time Span</div>
                      <div class="dal-time-inputs">
                        <input
                          v-model="row.start_time"
                          type="time"
                          :min="shiftStart"
                          :max="shiftEnd"
                          :disabled="isReadOnly"
                          aria-label="Start time"
                          @change="normalizeRowTime(row, 'start')"
                        />
                        <span class="dal-time-sep">–</span>
                        <input
                          v-model="row.end_time"
                          type="time"
                          :min="row.start_time || shiftStart"
                          :max="shiftEnd"
                          :disabled="isReadOnly"
                          aria-label="End time"
                          @change="normalizeRowTime(row, 'end')"
                        />
                      </div>
                    </td>
                    <td class="dal-td-task" data-label="Task / Activity">
                      <div class="dal-mobile-field-label">Task / Activity Description</div>
                      <input
                        v-model="row.task_description"
                        type="text"
                        class="dal-text-input"
                        :disabled="isReadOnly"
                        placeholder="Describe task or activity performed…"
                      />
                    </td>
                    <td v-if="canEditProgress" class="dal-td-remarks" data-label="Progress & Proof">
                      <div class="dal-mobile-field-label">Progress &amp; Proof</div>
                      <div class="dal-progress-cell">
                        <input
                          v-model="row.remarks_output"
                          type="text"
                          class="dal-text-input"
                          :disabled="!row.id || row.id !== activeProgressEntryId"
                          :placeholder="
                            isEntryCompleted(row)
                              ? 'Completed'
                              : row.id === activeProgressEntryId
                                ? 'Enter progress, output, or deliverable…'
                                : 'Locked — complete previous task first'
                          "
                        />

                        <div
                          v-if="(row.id === activeProgressEntryId) || row.progress_updated_at || row.progress_proof || row.task_description?.trim()"
                          class="dal-progress-meta"
                        >
                          <span
                            v-if="isEntryCompleted(row)"
                            class="dal-progress-time"
                          >
                            <Clock :size="11" />
                            <span>Submitted {{ formatStamp(row.progress_updated_at) }}</span>
                          </span>
                          <span
                            v-else-if="row.id === activeProgressEntryId"
                            class="dal-progress-picked"
                          >
                            Current Task · Required: Progress + Proof
                          </span>
                          <span
                            v-else-if="row.task_description?.trim()"
                            class="dal-progress-time"
                            style="background:rgba(148,163,184,0.14);color:#94a3b8;"
                          >
                            Locked until previous task is done
                          </span>

                          <a
                            v-if="row.progress_proof && !(row.id && entryProofFiles[row.id])"
                            :href="row.progress_proof.url"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="dal-progress-proof-link"
                          >
                            <Paperclip :size="11" />
                            <span>{{ row.progress_proof.name }}</span>
                          </a>

                          <span v-if="row.id && entryProofFiles[row.id]" class="dal-progress-picked">
                            <Paperclip :size="11" />
                            <span>{{ entryProofFiles[row.id]?.name }}</span>
                            <button type="button" @click="removeEntryProof(row.id)">×</button>
                          </span>

                          <label
                            v-if="row.id && row.id === activeProgressEntryId"
                            class="dal-progress-attach-btn"
                          >
                            <Upload :size="11" />
                            <span>{{ entryProofFiles[row.id] ? 'Change Proof' : 'Attach Proof' }}</span>
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              hidden
                              @change="onEntryProofPicked(row.id, $event)"
                            />
                          </label>
                        </div>
                      </div>
                    </td>
                    <td v-if="!isReadOnly" class="dal-col-act">
                      <button
                        type="button"
                        class="dal-remove-btn"
                        :disabled="entries.length <= 1"
                        title="Remove slot"
                        @click="removeSlot(idx)"
                      >
                        <Trash2 :size="14" />
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="!isReadOnly" class="dal-table-foot">
              <button type="button" class="dal-add-slot-btn" @click="addSlot">
                <Plus :size="14" /> Add Task
              </button>
            </div>
          </div>

          <!-- End-of-Day Summary -->
          <div class="dal-field">
            <label for="dal-eod-summary">End-of-Day Summary / Remarks</label>
            <textarea
              id="dal-eod-summary"
              v-model="endOfDaySummary"
              rows="3"
              :disabled="isReadOnly"
              placeholder="Summarize key accomplishments, blockers, or pending items for the day…"
            />
          </div>

          <!-- Employee Certification -->
          <label class="dal-cert-box" :class="{ checked: employeeCertified, disabled: isReadOnly }">
            <input
              v-model="employeeCertified"
              type="checkbox"
              :disabled="isReadOnly"
            />
            <div>
              <strong><ShieldCheck :size="14" /> Employee Certification</strong>
              <p>
                I hereby certify that all entries recorded in this Work-From-Home Daily Activity Log are true, accurate, and reflect the actual work I performed during my scheduled WFH hours.
              </p>
            </div>
          </label>
        </div>

        <footer class="dal-foot">
          <button type="button" class="dal-btn secondary" :disabled="saving || savingProgress" @click="close">
            Close
          </button>
          <div v-if="logData && !isReadOnly" class="dal-foot-actions">
            <button
              type="button"
              class="dal-btn outline"
              :disabled="saving"
              @click="handleSave('draft')"
            >
              <Save :size="15" />
              <span>{{ saving ? 'Saving…' : 'Save Draft' }}</span>
            </button>
            <button
              type="button"
              class="dal-btn primary"
              :disabled="saving || !logData.cutoff.can_submit"
              @click="handleSave('submit')"
            >
              <Send :size="15" />
              <span>{{ saving ? 'Submitting…' : 'Submit Activity Log' }}</span>
            </button>
          </div>
          <div v-else-if="logData && canEditProgress && activeProgressEntryId" class="dal-foot-actions">
            <button
              type="button"
              class="dal-btn primary"
              :disabled="savingProgress"
              @click="handleSaveProgress"
            >
              <Send :size="15" />
              <span>{{ savingProgress ? 'Submitting…' : 'Submit Current Task Progress & Proof' }}</span>
            </button>
          </div>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.dal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(2, 6, 23, 0.72);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.dal-modal {
  width: min(1100px, 100%);
  max-height: 92dvh;
  display: flex;
  flex-direction: column;
  background: var(--bg-card, #0f172a);
  color: var(--text-primary, #f8fafc);
  border: 1px solid var(--border-color, #1e293b);
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
  box-sizing: border-box;
}

.dal-modal *,
.dal-modal *::before,
.dal-modal *::after {
  box-sizing: border-box;
}

.dal-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  padding: 1.15rem 1.35rem;
  border-bottom: 1px solid var(--border-color, #1e293b);
  background: var(--bg-elevated, rgba(15, 23, 42, 0.6));
}

.dal-eyebrow {
  margin: 0 0 0.2rem;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #60a5fa;
}

.dal-head h2 {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
}

.dal-sub {
  margin: 0.2rem 0 0;
  font-size: 0.82rem;
  color: var(--text-secondary, #94a3b8);
}

.dal-head-right {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  flex-wrap: wrap;
}

.dal-status-pill {
  padding: 0.28rem 0.65rem;
  border-radius: 999px;
  font-size: 0.74rem;
  font-weight: 600;
  background: rgba(148, 163, 184, 0.16);
  color: #cbd5e1;
}

.dal-status-pill.submitted { background: rgba(59, 130, 246, 0.16); color: #60a5fa; }
.dal-status-pill.accepted { background: rgba(16, 185, 129, 0.16); color: #34d399; }
.dal-status-pill.returned { background: rgba(245, 158, 11, 0.16); color: #fbbf24; }
.dal-status-pill.voided { background: rgba(239, 68, 68, 0.16); color: #f87171; }
.dal-status-pill.draft { background: rgba(168, 85, 247, 0.16); color: #c084fc; }

.dal-icon-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.4rem 0.7rem;
  border-radius: 8px;
  border: 1px solid var(--border-color, #334155);
  background: transparent;
  color: var(--text-primary, #f8fafc);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.dal-icon-btn:hover { background: rgba(148, 163, 184, 0.12); }

.dal-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid var(--border-color, #334155);
  background: transparent;
  color: var(--text-secondary, #94a3b8);
  cursor: pointer;
}

.dal-loading {
  padding: 3rem;
  text-align: center;
  color: var(--text-secondary, #94a3b8);
}

.dal-body {
  padding: 1.15rem 1.35rem;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  flex: 1 1 auto;
  min-height: 0;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.3) transparent;
}

.dal-body > * {
  flex-shrink: 0;
}

.dal-body::-webkit-scrollbar,
.dal-table-wrap::-webkit-scrollbar {
  width: 7px;
  height: 7px;
}

.dal-body::-webkit-scrollbar-track,
.dal-table-wrap::-webkit-scrollbar-track {
  background: transparent;
}

.dal-body::-webkit-scrollbar-thumb,
.dal-table-wrap::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.28);
  border-radius: 999px;
}

.dal-body::-webkit-scrollbar-thumb:hover,
.dal-table-wrap::-webkit-scrollbar-thumb:hover {
  background: rgba(148, 163, 184, 0.45);
}

.dal-banner {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
  padding: 0.75rem 0.95rem;
  border-radius: 10px;
  font-size: 0.82rem;
  border: 1px solid transparent;
}

.dal-banner p { margin: 0.15rem 0 0; line-height: 1.45; }
.dal-banner.notice { background: rgba(59, 130, 246, 0.1); border-color: rgba(59, 130, 246, 0.3); color: #93c5fd; }
.dal-banner.info { background: rgba(59, 130, 246, 0.12); border-color: rgba(59, 130, 246, 0.35); color: #bfdbfe; }
.dal-banner.warning { background: rgba(245, 158, 11, 0.12); border-color: rgba(245, 158, 11, 0.35); color: #fde68a; }
.dal-banner.danger { background: rgba(239, 68, 68, 0.12); border-color: rgba(239, 68, 68, 0.35); color: #fecaca; }
.dal-banner.success { background: rgba(16, 185, 129, 0.12); border-color: rgba(16, 185, 129, 0.35); color: #a7f3d0; }

.dal-error {
  margin: 0;
  padding: 0.65rem 0.85rem;
  border-radius: 8px;
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.35);
  color: #fca5a5;
  font-size: 0.83rem;
}

.dal-table-card {
  border: 1px solid var(--border-color, #1e293b);
  border-radius: 12px;
  overflow: hidden;
}

.dal-table-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 0.95rem;
  background: rgba(148, 163, 184, 0.06);
  border-bottom: 1px solid var(--border-color, #1e293b);
  flex-wrap: wrap;
}

.dal-table-head h3 { margin: 0; font-size: 0.9rem; font-weight: 600; }
.dal-table-head p { margin: 0.1rem 0 0; font-size: 0.76rem; color: var(--text-secondary, #94a3b8); }

.dal-summary-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.32rem 0.7rem;
  border-radius: 999px;
  background: rgba(59, 130, 246, 0.14);
  color: #93c5fd;
  font-size: 0.78rem;
}

.dal-table-wrap {
  max-height: 360px;
  overflow-y: auto;
  overflow-x: auto;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.3) transparent;
}

.dal-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.82rem;
}

.dal-table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--bg-card, #0f172a);
}

.dal-th-time {
  width: 248px;
  min-width: 242px;
}

.dal-th-act {
  width: 44px;
}

.dal-table th {
  text-align: left;
  padding: 0.55rem 0.75rem;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-secondary, #94a3b8);
  border-bottom: 1px solid var(--border-color, #1e293b);
}

.dal-table td {
  padding: 0.42rem 0.55rem;
  border-bottom: 1px solid var(--border-color, #1e293b);
  vertical-align: middle;
}

.dal-time-inputs {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}

.dal-time-sep {
  color: var(--text-secondary, #94a3b8);
  flex-shrink: 0;
}

.dal-time-inputs input {
  width: 112px;
  min-width: 106px;
  padding: 0.36rem 0.42rem;
  border-radius: 6px;
  border: 1px solid var(--border-color, #334155);
  background: var(--bg-input, #0b1220);
  color: var(--text-primary, #f8fafc);
  color-scheme: dark;
  font-size: 0.78rem;
}

.dal-text-input {
  width: 100%;
  padding: 0.38rem 0.55rem;
  border-radius: 6px;
  border: 1px solid var(--border-color, #334155);
  background: var(--bg-input, #0b1220);
  color: var(--text-primary, #f8fafc);
  font-size: 0.82rem;
}

.dal-text-input:disabled,
.dal-time-inputs input:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.dal-progress-cell {
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
}

.dal-progress-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
  font-size: 0.7rem;
}

.dal-progress-time {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.14rem 0.45rem;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.14);
  color: #34d399;
}

.dal-progress-proof-link {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.14rem 0.45rem;
  border-radius: 999px;
  background: rgba(59, 130, 246, 0.14);
  color: #93c5fd;
  text-decoration: none;
  max-width: 170px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dal-progress-proof-link:hover {
  text-decoration: underline;
}

.dal-progress-picked {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.14rem 0.45rem;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.16);
  color: #fbbf24;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dal-progress-picked button {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-weight: 700;
  padding: 0 0.1rem;
}

.dal-progress-attach-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.16rem 0.48rem;
  border-radius: 6px;
  border: 1px dashed var(--border-color, #334155);
  color: #60a5fa;
  cursor: pointer;
  font-weight: 600;
}

.dal-progress-attach-btn:hover {
  background: rgba(59, 130, 246, 0.12);
}

.dal-col-act { text-align: center; }

.dal-remove-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: #94a3b8;
  cursor: pointer;
}

.dal-remove-btn:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.14);
  color: #f87171;
}

.dal-table-foot {
  padding: 0.55rem 0.75rem;
  background: rgba(148, 163, 184, 0.04);
}

.dal-add-slot-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.36rem 0.75rem;
  border-radius: 7px;
  border: 1px dashed var(--border-color, #334155);
  background: transparent;
  color: #60a5fa;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.dal-field label {
  display: block;
  font-size: 0.8rem;
  font-weight: 600;
  margin-bottom: 0.35rem;
}

.dal-field textarea {
  width: 100%;
  padding: 0.6rem 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--border-color, #334155);
  background: var(--bg-input, #0b1220);
  color: var(--text-primary, #f8fafc);
  font-size: 0.84rem;
  resize: vertical;
}

.dal-attachments-box {
  border: 1px solid var(--border-color, #1e293b);
  border-radius: 10px;
  padding: 0.8rem 0.95rem;
}

.dal-att-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.dal-att-head h4 {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin: 0;
  font-size: 0.84rem;
}

.dal-att-head h4 small { color: var(--text-secondary, #94a3b8); font-weight: 400; }
.dal-att-head p { margin: 0.15rem 0 0; font-size: 0.75rem; color: var(--text-secondary, #94a3b8); }

.dal-upload-btns { display: flex; gap: 0.45rem; }

.dal-upload-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.36rem 0.7rem;
  border-radius: 7px;
  border: 1px solid var(--border-color, #334155);
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
}

.dal-picked-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.65rem;
}

.dal-file-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.24rem 0.55rem;
  border-radius: 999px;
  background: rgba(59, 130, 246, 0.14);
  color: #93c5fd;
  font-size: 0.74rem;
}

.dal-file-pill button {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-weight: 700;
}

.dal-existing-files {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  margin-top: 0.7rem;
}

.dal-existing-thumb {
  display: flex;
  flex-direction: column;
  width: 84px;
  text-decoration: none;
  color: var(--text-secondary, #94a3b8);
  font-size: 0.7rem;
}

.dal-existing-thumb img {
  width: 84px;
  height: 58px;
  object-fit: cover;
  border-radius: 6px;
  border: 1px solid var(--border-color, #334155);
}

.dal-existing-doc {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.45rem 0.7rem;
  border-radius: 8px;
  border: 1px solid var(--border-color, #334155);
  color: #60a5fa;
  text-decoration: none;
  font-size: 0.78rem;
}

.dal-cert-box {
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  padding: 0.85rem 0.95rem;
  border-radius: 10px;
  border: 1px solid var(--border-color, #334155);
  background: rgba(148, 163, 184, 0.05);
  cursor: pointer;
}

.dal-cert-box.checked {
  border-color: rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.08);
}

.dal-cert-box.disabled { cursor: default; }

.dal-cert-box input {
  margin-top: 0.2rem;
  width: 16px;
  height: 16px;
  accent-color: #10b981;
}

.dal-cert-box strong {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.84rem;
}

.dal-cert-box p {
  margin: 0.2rem 0 0;
  font-size: 0.77rem;
  color: var(--text-secondary, #94a3b8);
  line-height: 1.45;
}

.dal-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding: 0.95rem 1.35rem;
  border-top: 1px solid var(--border-color, #1e293b);
  background: var(--bg-elevated, rgba(15, 23, 42, 0.6));
}

.dal-foot-actions { display: flex; gap: 0.6rem; }

.dal-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.52rem 1rem;
  border-radius: 8px;
  font-size: 0.83rem;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}

.dal-btn.secondary {
  background: transparent;
  border-color: var(--border-color, #334155);
  color: var(--text-primary, #f8fafc);
}

.dal-btn.outline {
  background: rgba(59, 130, 246, 0.1);
  border-color: rgba(59, 130, 246, 0.35);
  color: #60a5fa;
}

.dal-btn.primary {
  background: #2563eb;
  color: #fff;
}

.dal-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.dal-mobile-row-label,
.dal-mobile-field-label {
  display: none;
}

/* Tablet & Mobile Responsive Layout */
@media (max-width: 768px) {
  .dal-overlay {
    padding: 0;
    align-items: flex-end;
  }

  .dal-modal {
    width: 100%;
    max-height: 94dvh;
    border-radius: 18px 18px 0 0;
    border-bottom: none;
  }

  .dal-head {
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.75rem 0.9rem 0.65rem;
  }

  .dal-head h2 {
    font-size: 0.98rem;
  }

  .dal-sub {
    font-size: 0.74rem;
  }

  .dal-head-right {
    width: 100%;
    justify-content: space-between;
  }

  .dal-body {
    padding: 0.75rem 0.85rem;
    gap: 0.7rem;
  }

  .dal-banner {
    padding: 0.6rem 0.75rem;
    font-size: 0.76rem;
  }

  .dal-table-head {
    padding: 0.65rem 0.8rem;
    gap: 0.45rem;
  }

  .dal-table-wrap {
    max-height: none;
    overflow: visible;
  }

  /* Transform table rows into clean, touch-friendly stacked cards on mobile */
  .dal-table thead {
    display: none;
  }

  .dal-table,
  .dal-table tbody {
    display: block;
    width: 100%;
  }

  .dal-table tr {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.55rem;
    padding: 0.75rem 0.8rem;
    border-bottom: 1px solid var(--border-color, #1e293b);
    background: rgba(15, 23, 42, 0.25);
  }

  .dal-table tr:last-child {
    border-bottom: none;
  }

  .dal-table td {
    display: block;
    padding: 0;
    border-bottom: none;
  }

  .dal-mobile-row-label {
    display: block;
    font-size: 0.7rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #93c5fd;
    margin-bottom: 0.3rem;
  }

  .dal-mobile-field-label {
    display: block;
    font-size: 0.68rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--text-secondary, #94a3b8);
    margin-bottom: 0.25rem;
  }

  .dal-td-time {
    grid-column: 1 / 2;
  }

  .dal-col-act {
    grid-column: 2 / 3;
    grid-row: 1 / 2;
    align-self: end;
  }

  .dal-remove-btn {
    width: 38px;
    height: 44px;
    border: 1px solid var(--border-color, #334155);
  }

  .dal-td-task,
  .dal-td-remarks {
    grid-column: 1 / -1;
  }

  .dal-time-inputs {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 0.3rem;
    width: 100%;
  }

  .dal-time-inputs input {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: 0.45rem 0.4rem;
    font-size: 14px;
  }

  .dal-text-input {
    min-height: 44px;
    padding: 0.5rem 0.7rem;
    font-size: 15px;
  }

  .dal-field textarea {
    font-size: 15px;
    padding: 0.6rem 0.7rem;
  }

  .dal-add-slot-btn {
    width: 100%;
    min-height: 40px;
    justify-content: center;
    font-size: 0.82rem;
  }

  .dal-progress-attach-btn {
    width: 100%;
    min-height: 40px;
    justify-content: center;
    font-size: 0.8rem;
  }

  /* Compact single-row mobile footer so tasks get maximum screen height */
  .dal-foot {
    flex-direction: row;
    align-items: center;
    padding: 0.65rem 0.85rem calc(0.75rem + env(safe-area-inset-bottom, 0px));
    gap: 0.5rem;
  }

  .dal-foot:has(.dal-foot-actions) > .dal-btn.secondary {
    display: none;
  }

  .dal-foot > .dal-btn.secondary {
    width: 100%;
  }

  .dal-foot-actions {
    width: 100%;
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.5rem;
  }

  .dal-btn {
    justify-content: center;
    min-height: 42px;
    padding: 0.55rem 0.85rem;
    font-size: 0.84rem;
    white-space: nowrap;
  }
}
</style>
