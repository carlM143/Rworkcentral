<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  ArrowLeft,
  Check,
  ClipboardList,
  FileText,
  RotateCcw,
  CheckCircle2,
  Clock,
  ZoomIn,
  ZoomOut,
  X,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  ExternalLink,
  CalendarDays,
  Paperclip,
  History,
  Info,
  Ban,
  Printer,
  ShieldCheck,
  Pencil,
  Plus,
  Trash2,
  Save,
} from 'lucide-vue-next'
import WfhModalShell from '~/components/admin/wfh/WfhModalShell.vue'
import WfhStatusPill from '~/components/admin/wfh/WfhStatusPill.vue'
import {
  useWfhDocumentApi, wfhErrorMessage,
  type WfhDay, type WfhDocumentRecord, type WfhFile,
} from '~/composables/admin/wfh/useWfhDocumentApi'
import {
  wfhDateText, wfhDateTimeText, wfhPeriodText, wfhWeekday,
} from '~/composables/admin/wfh/useWfhFormat'
import { printWfhActivityLogForm } from '~/utils/wfhActivityLogPrint'

type Mode = 'days' | 'request' | 'history' | 'preview' | 'decide'

const props = withDefaults(defineProps<{
  record: WfhDocumentRecord
  initialMode?: Mode
}>(), {
  initialMode: 'days',
})

const emit = defineEmits<{
  close: []
  updated: [record: WfhDocumentRecord, message?: string]
  cancel: [record: WfhDocumentRecord]
}>()

const STATUS_LABELS: Record<string, string> = {
  not_submitted: 'Not Submitted',
  draft: 'Draft',
  submitted: 'Submitted (For Review)',
  accepted: 'Verified (Attendance Posted)',
  returned: 'Returned to Employee',
  voided: 'Voided (Missed 6:30 PM)',
}

const { user } = useAuth()
const isSupervisorRole = computed(() =>
  String(user.value?.role?.name ?? '').trim().toLowerCase() === 'supervisor',
)

const api = useWfhDocumentApi()
const detail = ref<WfhDocumentRecord>(props.record)
const mode = ref<Mode>(props.initialMode)
const loading = ref(true)
const saving = ref(false)
const error = ref('')

const title = computed(() => ({
  days: 'WFH Activity Log Review (APS.HRA.FL.079)',
  request: 'WFH Request Details',
  history: 'Activity History',
  preview: 'Document Preview',
  decide: decision.value === 'supervisor_approve'
    ? 'Supervisor Verification ("Noted by")'
    : decision.value === 'supervisor_return'
      ? 'Return Activity Log (Supervisor)'
      : decision.value === 'accept'
        ? 'HR Final Verification & Post Attendance'
        : 'Return Activity Log to Employee',
})[mode.value])

const subtitle = computed(() =>
  [detail.value.employee.name, detail.value.employee.department].filter(Boolean).join(' · '))

const applyUpdate = (record: WfhDocumentRecord, message?: string) => {
  detail.value = record
  emit('updated', record, message)
}

onMounted(async () => {
  try {
    const response = await api.show(props.record.id)
    applyUpdate(response.data)
  } catch (err) {
    error.value = wfhErrorMessage(err, 'Unable to load request details.')
  } finally {
    loading.value = false
  }
})

const backToDays = () => {
  error.value = ''
  mode.value = 'days'
}

// ---------- Verify (Supervisor / HR Accept) / Return ----------

type DecisionAction = 'supervisor_approve' | 'supervisor_return' | 'accept' | 'return'
const decision = ref<DecisionAction>('accept')
const decideDay = ref<WfhDay | null>(null)
const note = ref('')
const overrideSupervisor = ref(false)

const startDecision = (day: WfhDay, action: DecisionAction) => {
  closeLightbox()
  decideDay.value = day
  decision.value = action
  note.value = ''
  overrideSupervisor.value = false
  error.value = ''
  mode.value = 'decide'
}

const submitDecision = async () => {
  const trackerId = decideDay.value?.tracker_id
  if (!trackerId) return
  const isReturn = decision.value === 'return' || decision.value === 'supervisor_return'
  if (isReturn && !note.value.trim()) {
    error.value = 'Enter the reason for returning this WFH Daily Activity Log.'
    return
  }
  saving.value = true
  error.value = ''
  try {
    let response
    if (decision.value === 'supervisor_approve') {
      response = await api.supervisorApprove(trackerId, note.value.trim())
    } else if (decision.value === 'supervisor_return') {
      response = await api.supervisorReturn(trackerId, note.value.trim())
    } else if (decision.value === 'accept') {
      response = await api.accept(trackerId, note.value.trim(), overrideSupervisor.value)
    } else {
      response = await api.returnDay(trackerId, note.value.trim())
    }
    applyUpdate(response.data, response.message)
    mode.value = 'days'
  } catch (err) {
    error.value = wfhErrorMessage(err, 'Unable to save the review.')
  } finally {
    saving.value = false
  }
}

const printDayForm = (day: WfhDay) => {
  const r = detail.value
  printWfhActivityLogForm({
    requestNo: r.request_no,
    date: day.date,
    employeeName: r.employee.name,
    empId: r.employee.emp_id ? String(r.employee.emp_id) : null,
    position: r.employee.position,
    department: r.employee.department,
    workSchedule: r.employee.work_schedule,
    scheduleTime: day.schedule_time,
    entries: (day.entries ?? []).map(e => ({
      start_time: e.start_time,
      end_time: e.end_time,
      task_description: e.task_description,
      remarks_output: e.remarks_output,
      progress_updated_at: e.progress_updated_at,
      progress_proof_name: e.progress_proof?.name ?? null,
      duration_minutes: e.duration_minutes,
    })),
    endOfDaySummary: day.end_of_day_summary,
    totalWorkedMinutes: day.total_worked_minutes,
    employeeCertified: day.employee_certified,
    certifiedAt: day.certified_at,
    submittedAt: day.submitted_at,
    supervisorStatus: day.supervisor_status,
    supervisorName: day.supervisor_approved_by || r.supervisor_name,
    supervisorReviewedAt: day.supervisor_reviewed_at,
    supervisorRemarks: day.supervisor_remarks,
    hrStatus: day.status,
    hrName: day.reviewed_by,
    hrReviewedAt: day.reviewed_at,
    hrRemarks: day.remarks,
  })
}

const loggedEntriesOf = (day: WfhDay) =>
  (day.entries ?? []).filter(e => e.task_description?.trim())

const completedProgressCountOf = (day: WfhDay) =>
  loggedEntriesOf(day).filter(e => e.remarks_output?.trim() && e.progress_proof).length

const allTasksHaveProgressAndProof = (day: WfhDay) => {
  const logged = loggedEntriesOf(day)
  return logged.length === 0 || completedProgressCountOf(day) === logged.length
}

const formatWorkedHours = (minutes?: number) => {
  if (!minutes || minutes <= 0) return '0.0 hrs'
  const hrs = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}.0 hrs`
}

const formatTime12 = (hhmm?: string | null): string => {
  if (!hhmm) return '—'
  const [hStr, mStr] = hhmm.split(':')
  const h = Number(hStr)
  const m = Number(mStr ?? 0)
  if (Number.isNaN(h)) return hhmm
  const period = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`
}

const toMinutes = (hhmm: string): number => {
  const [h, m] = (hhmm || '00:00').split(':').map(Number)
  return (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m)
}

const fromMinutes = (total: number): string => {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total))
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
}

const normalizeDraftRowTime = (
  day: WfhDay,
  row: { start_time: string, end_time: string },
  changed: 'start' | 'end',
) => {
  const minM = toMinutes(day.shift_start || '08:00')
  const maxM = toMinutes(day.shift_end || '17:00')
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

// ---------- Supervisor / HR Edit or Add Tasks before Approval ----------

const editingTrackerId = ref<number | null>(null)
const draftEntries = ref<Array<{ id?: number, start_time: string, end_time: string, task_description: string }>>([])
const savingEntries = ref(false)

const startEditEntries = (day: WfhDay) => {
  if (!day.tracker_id) return
  error.value = ''
  editingTrackerId.value = day.tracker_id
  const current = loggedEntriesOf(day)
  draftEntries.value = current.length
    ? current.map(e => ({
        id: e.id,
        start_time: e.start_time,
        end_time: e.end_time,
        task_description: e.task_description,
      }))
    : [{ start_time: '09:00', end_time: '10:00', task_description: '' }]
}

const cancelEditEntries = () => {
  editingTrackerId.value = null
  draftEntries.value = []
}

const addDraftEntry = (day: WfhDay) => {
  const minM = toMinutes(day.shift_start || '08:00')
  const maxM = toMinutes(day.shift_end || '17:00')
  const last = draftEntries.value[draftEntries.value.length - 1]
  let startM = last?.end_time ? toMinutes(last.end_time) : minM
  if (startM === 12 * 60 && maxM >= 13 * 60) startM = 13 * 60
  if (maxM > minM && startM >= maxM) startM = Math.max(minM, maxM - 30)
  if (startM < minM) startM = minM
  const endM = maxM > minM ? Math.min(maxM, startM + 60) : (startM + 60) % (24 * 60)
  draftEntries.value.push({ start_time: fromMinutes(startM), end_time: fromMinutes(endM), task_description: '' })
}

const removeDraftEntry = (idx: number) => {
  if (draftEntries.value.length <= 1) return
  draftEntries.value.splice(idx, 1)
}

const saveEditedEntries = async (day: WfhDay) => {
  if (!day.tracker_id) return
  const cleaned = draftEntries.value
    .map(row => ({
      id: row.id,
      start_time: row.start_time,
      end_time: row.end_time,
      task_description: row.task_description.trim(),
    }))
    .filter(row => row.task_description !== '')

  if (!cleaned.length) {
    error.value = 'Please keep at least one task description before saving.'
    return
  }

  const minM = toMinutes(day.shift_start || '08:00')
  const maxM = toMinutes(day.shift_end || '17:00')
  if (maxM > minM) {
    for (let i = 0; i < cleaned.length; i++) {
      const row = cleaned[i]
      const s = toMinutes(row.start_time)
      const e = toMinutes(row.end_time)
      if (e <= s) {
        error.value = `Task #${i + 1}: End time must be after Start time.`
        return
      }
      if (s < minM || e > maxM) {
        error.value = `Task #${i + 1}: Time span must be within the employee's assigned schedule (${day.schedule_time || `${formatTime12(day.shift_start)} – ${formatTime12(day.shift_end)}`}).`
        return
      }
    }
  }

  savingEntries.value = true
  error.value = ''
  try {
    const response = await api.updateEntries(day.tracker_id, cleaned)
    applyUpdate(response.data, response.message)
    editingTrackerId.value = null
    draftEntries.value = []
  } catch (err) {
    error.value = wfhErrorMessage(err, 'Unable to update Activity Log tasks.')
  } finally {
    savingEntries.value = false
  }
}

// ---------- Full-Screen Big Image Lightbox & PDF Preview ----------

const previewFile = ref<WfhFile | null>(null)
const previewDate = ref('')
const lightboxDay = ref<WfhDay | null>(null)
const lightboxFiles = ref<WfhFile[]>([])
const lightboxIndex = ref(0)
const lightboxOpen = ref(false)
const lightboxZoom = ref(1)

const currentLightboxFile = computed(() => lightboxFiles.value[lightboxIndex.value] ?? null)

const openPreview = (day: WfhDay, file: WfhFile) => {
  previewDate.value = day.date
  lightboxDay.value = day
  if (file.mime === 'application/pdf') {
    previewFile.value = file
    mode.value = 'preview'
    return
  }

  const allImages: WfhFile[] = [...day.images]
  if (day.document && day.document.mime === 'image') {
    allImages.push(day.document)
  }
  const idx = allImages.findIndex(f => f.path === file.path)
  lightboxFiles.value = allImages.length ? allImages : [file]
  lightboxIndex.value = idx >= 0 ? idx : 0
  lightboxZoom.value = 1
  lightboxOpen.value = true
}

const closeLightbox = () => {
  lightboxOpen.value = false
  lightboxZoom.value = 1
}

const prevLightboxImage = () => {
  if (lightboxFiles.value.length <= 1) return
  lightboxIndex.value = (lightboxIndex.value - 1 + lightboxFiles.value.length) % lightboxFiles.value.length
  lightboxZoom.value = 1
}

const nextLightboxImage = () => {
  if (lightboxFiles.value.length <= 1) return
  lightboxIndex.value = (lightboxIndex.value + 1) % lightboxFiles.value.length
  lightboxZoom.value = 1
}

const toggleLightboxZoom = () => {
  lightboxZoom.value = lightboxZoom.value > 1 ? 1 : 2
}

// ---------- History ----------

const history = computed(() => {
  const r = detail.value
  const events: { when: string, action: string, actor: string, notes: string }[] = []
  if (r.request_date) events.push({ when: r.request_date, action: 'Request filed', actor: r.employee.name, notes: r.reason })
  if (r.approved_at) events.push({ when: r.approved_at, action: 'Request approved', actor: r.approved_by ?? '—', notes: r.remarks ?? '' })
  for (const day of r.days ?? []) {
    if (day.submitted_at) events.push({ when: day.submitted_at, action: `Activity log submitted for ${wfhDateText(day.date)}`, actor: r.employee.name, notes: '' })
    if (day.entries_edited_at) events.push({ when: day.entries_edited_at, action: `Tasks edited for ${wfhDateText(day.date)}`, actor: day.entries_edited_by ?? '—', notes: '' })
    if (day.reviewed_at) events.push({ when: day.reviewed_at, action: `${STATUS_LABELS[day.status]} ${wfhDateText(day.date)}`, actor: day.reviewed_by ?? '—', notes: day.remarks ?? '' })
  }
  return events.sort((a, b) => new Date(b.when).getTime() - new Date(a.when).getTime())
})
</script>

<template>
  <WfhModalShell
    :eyebrow="detail.request_no"
    :title="title"
    :subtitle="subtitle"
    :busy="saving || lightboxOpen"
    @close="emit('close')"
  >
    <!-- Top Web Toolbar: Summary Metrics + View Switcher Tabs -->
    <div class="web-modal-toolbar">
      <div class="toolbar-metrics">
        <span class="metric-chip">
          <CalendarDays :size="13" />
          <strong>{{ wfhPeriodText(detail.start_date, detail.end_date) }}</strong>
        </span>
        <span class="metric-chip verified">
          <CheckCircle2 :size="13" />
          <strong>{{ detail.counts?.accepted ?? 0 }} / {{ detail.counts?.expected ?? detail.number_of_days }} Verified</strong>
        </span>
        <span v-if="(detail.counts?.submitted ?? 0) > 0" class="metric-chip pending">
          <Clock :size="13" />
          <strong>{{ detail.counts.submitted }} For Review</strong>
        </span>
        <span class="metric-chip">
          <ClipboardList :size="13" />
          <strong>{{ detail.counts?.entries ?? 0 }} Task(s)</strong>
        </span>
      </div>

      <div class="toolbar-tabs">
        <button
          type="button"
          class="tab-btn"
          :class="{ active: mode === 'days' || mode === 'decide' }"
          @click="mode = 'days'"
        >
          <ClipboardList :size="14" />
          <span>Activity Logs</span>
        </button>
        <button
          type="button"
          class="tab-btn"
          :class="{ active: mode === 'request' }"
          @click="mode = 'request'"
        >
          <Info :size="14" />
          <span>Request Info</span>
        </button>
        <button
          type="button"
          class="tab-btn"
          :class="{ active: mode === 'history' }"
          @click="mode = 'history'"
        >
          <History :size="14" />
          <span>History</span>
        </button>
      </div>
    </div>

    <p v-if="loading" class="muted">Loading details...</p>

    <!-- DAYS (Multi-Column Web Grid) -->
    <template v-else-if="mode === 'days'">
      <p v-if="!detail.has_schedule" class="review-note">
        This employee has no work schedule assigned, so every calendar day in the WFH period is listed.
      </p>

      <div v-if="detail.days?.length" class="days-web-grid">
        <div v-for="day in detail.days" :key="day.date" class="day-card" :class="day.status">
          <div class="day-top">
            <div>
              <strong>{{ wfhWeekday(day.date) }}, {{ wfhDateText(day.date) }}</strong>
              <small v-if="day.schedule_time">Shift: {{ day.schedule_time }}</small>
              <small v-if="day.submitted_at">Submitted {{ wfhDateTimeText(day.submitted_at) }}</small>
              <small v-if="day.total_worked_minutes">Logged Work: {{ formatWorkedHours(day.total_worked_minutes) }} ({{ loggedEntriesOf(day).length }} task(s))</small>
            </div>
            <div style="display:flex;align-items:center;gap:0.4rem;">
              <button
                v-if="(day.entries?.length ?? 0) > 0 || day.status === 'submitted' || day.status === 'accepted'"
                type="button"
                class="btn ghost"
                style="padding:0.28rem 0.55rem;font-size:0.74rem;"
                title="Print / Save APS.HRA.FL.079 PDF"
                @click="printDayForm(day)"
              >
                <Printer :size="13" /> PDF
              </button>
              <WfhStatusPill :status="day.status" :label="STATUS_LABELS[day.status] ?? day.status" />
            </div>
          </div>

          <!-- Dual Approval Progress Strip -->
          <div v-if="day.status === 'submitted' || day.status === 'accepted' || day.supervisor_reviewed_at" class="dual-approval-strip">
            <div class="dual-step" :class="day.supervisor_status === 'approved' ? 'done' : day.supervisor_status === 'returned' ? 'returned' : 'pending'">
              <span>1. Supervisor ("Noted by")</span>
              <strong>
                {{ day.supervisor_status === 'approved'
                  ? `${day.supervisor_approved_by || 'Supervisor'} · ${wfhDateTimeText(day.supervisor_reviewed_at)}`
                  : day.supervisor_status === 'returned'
                    ? `Returned by ${day.supervisor_approved_by || 'Supervisor'}`
                    : 'Pending Supervisor' }}
              </strong>
            </div>
            <div class="dual-step" :class="day.status === 'accepted' ? 'done' : day.status === 'returned' ? 'returned' : 'pending'">
              <span>2. HR Final Verification</span>
              <strong>
                {{ day.status === 'accepted'
                  ? `${day.reviewed_by || 'HR'} · ${wfhDateTimeText(day.reviewed_at)}`
                  : day.supervisor_status === 'approved' || !detail.has_department_approvers
                    ? 'Ready for HR'
                    : 'Waiting for Supervisor' }}
              </strong>
            </div>
          </div>

          <!-- Activity Log Task Table (APS.HRA.FL.079) -->
          <div v-if="loggedEntriesOf(day).length || editingTrackerId === day.tracker_id" class="activity-entries-box">
            <div class="activity-entries-head">
              <span>Daily Activity Log ({{ loggedEntriesOf(day).length }} task(s))</span>
              <div style="display:flex;align-items:center;gap:0.4rem;">
                <span v-if="day.employee_certified" class="cert-chip">
                  <ShieldCheck :size="12" /> Certified
                </span>
                <button
                  v-if="detail.status === 'approved' && day.status === 'submitted' && day.tracker_id && editingTrackerId !== day.tracker_id"
                  type="button"
                  class="entry-edit-btn"
                  @click="startEditEntries(day)"
                >
                  <Pencil :size="11" /> Edit / Add Tasks
                </button>
              </div>
            </div>

            <!-- Inline Editor for Supervisor / HR before Approval -->
            <div v-if="editingTrackerId === day.tracker_id" class="entry-editor-wrap">
              <div v-for="(row, idx) in draftEntries" :key="idx" class="entry-editor-row">
                <div class="entry-editor-times">
                  <input
                    v-model="row.start_time"
                    type="time"
                    :min="day.shift_start || '08:00'"
                    :max="day.shift_end || '17:00'"
                    aria-label="Start time"
                    @change="normalizeDraftRowTime(day, row, 'start')"
                  />
                  <span>–</span>
                  <input
                    v-model="row.end_time"
                    type="time"
                    :min="row.start_time || day.shift_start || '08:00'"
                    :max="day.shift_end || '17:00'"
                    aria-label="End time"
                    @change="normalizeDraftRowTime(day, row, 'end')"
                  />
                </div>
                <input
                  v-model="row.task_description"
                  type="text"
                  class="entry-editor-task"
                  placeholder="Task / activity description…"
                />
                <button
                  type="button"
                  class="entry-editor-del"
                  :disabled="draftEntries.length <= 1"
                  title="Remove task"
                  @click="removeDraftEntry(idx)"
                >
                  <Trash2 :size="13" />
                </button>
              </div>

              <div class="entry-editor-actions">
                <button type="button" class="entry-edit-btn" @click="addDraftEntry(day)">
                  <Plus :size="12" /> Add Task
                </button>
                <div style="display:flex;gap:0.4rem;">
                  <button type="button" class="btn ghost" style="padding:0.3rem 0.65rem;font-size:0.74rem;" :disabled="savingEntries" @click="cancelEditEntries">
                    Cancel
                  </button>
                  <button type="button" class="btn approve" style="padding:0.3rem 0.7rem;font-size:0.74rem;" :disabled="savingEntries" @click="saveEditedEntries(day)">
                    <Save :size="12" /> {{ savingEntries ? 'Saving…' : 'Save Tasks' }}
                  </button>
                </div>
              </div>
            </div>

            <div v-else class="activity-entries-scroll">
              <table class="activity-mini-table">
                <thead>
                  <tr>
                    <th style="width:130px;">Time Span</th>
                    <th>Task / Activity</th>
                    <th>Progress &amp; Proof</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="entry in loggedEntriesOf(day)" :key="entry.id || `${entry.start_time}-${entry.end_time}`">
                    <td class="mono">{{ formatTime12(entry.start_time) }} – {{ formatTime12(entry.end_time) }}</td>
                    <td>{{ entry.task_description }}</td>
                    <td>
                      <div>{{ entry.remarks_output || '—' }}</div>
                      <div v-if="entry.progress_updated_at || entry.progress_proof" class="entry-progress-meta">
                        <span v-if="entry.progress_updated_at" class="entry-progress-time">
                          <Clock :size="10" /> {{ wfhDateTimeText(entry.progress_updated_at) }}
                        </span>
                        <button
                          v-if="entry.progress_proof"
                          type="button"
                          class="entry-progress-proof-btn"
                          :title="`View proof: ${entry.progress_proof.name}`"
                          @click="openPreview(day, entry.progress_proof)"
                        >
                          <Paperclip :size="10" /> {{ entry.progress_proof.name }}
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="day.entries_edited_by" class="eod-summary-line" style="color:#93c5fd;">
              <strong>Tasks Edited By:</strong> {{ day.entries_edited_by }}
              <template v-if="day.entries_edited_at"> on {{ wfhDateTimeText(day.entries_edited_at) }}</template>
            </p>
            <p v-if="day.end_of_day_summary" class="eod-summary-line">
              <strong>End-of-Day Summary:</strong> {{ day.end_of_day_summary }}
            </p>
          </div>

          <p v-if="day.supervisor_remarks" class="day-remarks">Supervisor remarks: {{ day.supervisor_remarks }}</p>
          <p v-if="day.remarks && day.remarks !== day.supervisor_remarks" class="day-remarks">HR remarks: {{ day.remarks }}</p>

          <div v-if="day.images.length || day.document" class="thumbs">
            <button
              v-for="img in day.images"
              :key="img.path"
              type="button"
              class="thumb"
              :aria-label="`Enlarge ${img.name}`"
              title="Click to enlarge image"
              @click="openPreview(day, img)"
            >
              <img :src="img.url" :alt="`Proof of work for ${wfhDateText(day.date)}`">
              <span class="thumb-zoom-hint">
                <Maximize2 :size="13" />
              </span>
            </button>
            <button
              v-if="day.document"
              type="button"
              class="thumb"
              :class="{ 'doc-thumb': day.document.mime === 'application/pdf' }"
              :aria-label="`Preview ${day.document.name}`"
              title="Click to preview document"
              @click="openPreview(day, day.document)"
            >
              <template v-if="day.document.mime === 'application/pdf'"><FileText :size="20" /><span>PDF</span></template>
              <template v-else>
                <img :src="day.document.url" :alt="`Supporting document for ${wfhDateText(day.date)}`">
                <span class="thumb-zoom-hint">
                  <Maximize2 :size="13" />
                </span>
              </template>
            </button>
          </div>

          <div v-else-if="!loggedEntriesOf(day).length" class="awaiting-upload-note">
            <Clock :size="13" />
            <span>
              {{ day.status === 'voided'
                ? 'Voided: Missed the 6:30 PM same-day submission cutoff.'
                : 'Waiting for employee to submit their WFH Daily Activity Log.' }}
            </span>
          </div>

          <!-- Dual-Approval Actions -->
          <div v-if="detail.status === 'approved' && day.status === 'submitted' && day.tracker_id" class="day-actions">
            <!-- Assigned Supervisor POV (or Supervisor Role) -->
            <template v-if="isSupervisorRole || (detail.is_assigned_supervisor && day.supervisor_status !== 'approved')">
              <template v-if="day.supervisor_status !== 'approved'">
                <button class="btn reject" @click="startDecision(day, 'supervisor_return')">
                  <RotateCcw :size="14" /> Return to Employee
                </button>
                <button class="btn approve" @click="startDecision(day, 'supervisor_approve')">
                  <Check :size="14" /> Approve ("Noted by")
                </button>
              </template>
              <div v-else class="verified-attendance-badge" style="width:100%;">
                <CheckCircle2 :size="13" />
                <span>Noted by Supervisor · Forwarded to HR for final verification</span>
              </div>
            </template>

            <!-- HR / Admin POV -->
            <template v-else>
              <button class="btn reject" @click="startDecision(day, 'return')">
                <RotateCcw :size="14" /> Return
              </button>

              <!-- Waiting for assigned Supervisor first -->
              <button
                v-if="day.supervisor_status !== 'approved' && detail.has_department_approvers"
                class="btn approve"
                disabled
                title="Waiting for the employee's assigned Supervisor to approve ('Noted by') first"
              >
                <Clock :size="14" /> Waiting for Supervisor ("Noted by")
              </button>

              <!-- Direct to HR only when NO supervisor is assigned -->
              <button
                v-else-if="day.supervisor_status !== 'approved'"
                class="btn approve"
                @click="startDecision(day, 'supervisor_approve')"
              >
                <Check :size="14" /> Approve Task Plan (Unlock Progress)
              </button>

              <!-- Step 2: Once Supervisor approved (or no supervisor assigned), Admin / HR approves Activity Log -->
              <button
                v-else
                class="btn approve"
                @click="startDecision(day, 'accept')"
              >
                <Check :size="14" /> Approve Activity Log
              </button>
            </template>
          </div>

          <div v-else-if="day.status === 'accepted'" class="verified-attendance-badge">
            <CheckCircle2 :size="13" />
            <span>Verified · Counted as complete attendance</span>
          </div>
        </div>
      </div>

      <p v-else class="muted">No scheduled working days fall within this WFH period.</p>
    </template>

    <!-- DECIDE -->
    <template v-else-if="mode === 'decide' && decideDay">
      <div
        class="decide-split-layout"
        :class="{ single: !loggedEntriesOf(decideDay).length && !decideDay.images.length && !decideDay.document }"
      >
        <div class="decide-left">
          <div class="review-note">
            <template v-if="decision === 'supervisor_approve'">
              Note and verify the WFH Daily Activity Log submitted by <strong>{{ detail.employee.name }}</strong> for
              <strong>{{ wfhWeekday(decideDay.date) }}, {{ wfhDateText(decideDay.date) }}</strong>
              ({{ formatWorkedHours(decideDay.total_worked_minutes) }} across {{ loggedEntriesOf(decideDay).length }} task(s)).
              This forwards the log to HR for final verification and attendance posting.
            </template>
            <template v-else-if="decision === 'accept'">
              Approve the WFH Activity Log task plan for <strong>{{ detail.employee.name }}</strong> on
              <strong>{{ wfhWeekday(decideDay.date) }}, {{ wfhDateText(decideDay.date) }}</strong>
              ({{ formatWorkedHours(decideDay.total_worked_minutes) }} logged).
              This unlocks sequential <strong>Progress &amp; Proof</strong> submission on the employee's Dashboard. Final attendance will be posted after HR reviews the completed proofs in <strong>WFH Progress Monitoring</strong>.
            </template>
            <template v-else>
              Return the WFH Daily Activity Log for
              <strong>{{ wfhWeekday(decideDay.date) }}, {{ wfhDateText(decideDay.date) }}</strong>
              back to the employee with remarks so they can revise and resubmit (resubmission is allowed after 6:30 PM).
            </template>
          </div>

          <label
            v-if="decision === 'accept' && decideDay.supervisor_status !== 'approved' && detail.has_department_approvers"
            style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.75rem;font-size:0.82rem;color:#fbbf24;cursor:pointer;"
          >
            <input v-model="overrideSupervisor" type="checkbox" />
            <span>Override pending Supervisor ("Noted by") verification and accept as HR</span>
          </label>

          <label for="wfh-note">
            {{ decision.startsWith('supervisor') ? 'Supervisor' : 'HR' }} remarks
            {{ decision === 'return' || decision === 'supervisor_return' ? '(required)' : '(optional)' }}
          </label>
          <textarea
            id="wfh-note"
            v-model="note"
            rows="4"
            :placeholder="decision === 'return' || decision === 'supervisor_return' ? 'Explain what the employee needs to revise or clarify...' : 'Optional verification note'"
          />
          <p v-if="error" class="error">{{ error }}</p>

          <div class="modal-actions">
            <button class="btn ghost" :disabled="saving" @click="backToDays">Cancel</button>
            <button
              class="btn"
              :class="decision === 'accept' || decision === 'supervisor_approve' ? 'approve' : 'reject'"
              :disabled="saving || (decision === 'accept' && decideDay.supervisor_status !== 'approved' && detail.has_department_approvers && !overrideSupervisor)"
              @click="submitDecision"
            >
              {{
                saving
                  ? 'Saving...'
                  : decision === 'supervisor_approve'
                    ? 'Approve ("Noted by")'
                    : decision === 'accept'
                      ? 'Approve Activity Log'
                      : 'Return Activity Log'
              }}
            </button>
          </div>
        </div>

        <div
          v-if="loggedEntriesOf(decideDay).length || decideDay.images.length || decideDay.document"
          class="decide-right"
        >
          <template v-if="loggedEntriesOf(decideDay).length">
            <h4>Submitted Tasks &amp; Progress ({{ loggedEntriesOf(decideDay).length }} task(s) · {{ formatWorkedHours(decideDay.total_worked_minutes) }})</h4>
            <div class="activity-entries-scroll" style="max-height:300px;border:1px solid var(--border-color,#1e293b);border-radius:8px;">
              <table class="activity-mini-table">
                <thead>
                  <tr>
                    <th style="width:140px;">Time Span</th>
                    <th>Task / Activity</th>
                    <th>Progress &amp; Proof</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="entry in loggedEntriesOf(decideDay)" :key="entry.id || `${entry.start_time}-${entry.end_time}`">
                    <td class="mono">{{ formatTime12(entry.start_time) }} – {{ formatTime12(entry.end_time) }}</td>
                    <td>{{ entry.task_description }}</td>
                    <td>
                      <div>{{ entry.remarks_output || '—' }}</div>
                      <div v-if="entry.progress_updated_at || entry.progress_proof" class="entry-progress-meta">
                        <span v-if="entry.progress_updated_at" class="entry-progress-time">
                          <Clock :size="10" /> {{ wfhDateTimeText(entry.progress_updated_at) }}
                        </span>
                        <button
                          v-if="entry.progress_proof"
                          type="button"
                          class="entry-progress-proof-btn"
                          :title="`View proof: ${entry.progress_proof.name}`"
                          @click="openPreview(decideDay, entry.progress_proof)"
                        >
                          <Paperclip :size="10" /> {{ entry.progress_proof.name }}
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="decideDay.end_of_day_summary" class="eod-summary-line" style="margin-top:8px;border-radius:6px;border:1px solid var(--border-color,#1e293b);">
              <strong>End-of-Day Summary:</strong> {{ decideDay.end_of_day_summary }}
            </p>
          </template>

          <template v-if="decideDay.images.length || decideDay.document">
            <h4 :style="loggedEntriesOf(decideDay).length ? 'margin-top:14px;' : ''">Submitted Proof of Work (Click to Enlarge)</h4>
            <div class="decide-preview-grid">
              <button
                v-for="img in decideDay.images"
                :key="img.path"
                type="button"
                class="decide-preview-card"
                title="Click to enlarge image"
                @click="openPreview(decideDay, img)"
              >
                <img :src="img.url" :alt="img.name">
                <span class="thumb-zoom-hint"><Maximize2 :size="13" /></span>
              </button>
            </div>
          </template>
        </div>
      </div>
    </template>

    <!-- REQUEST -->
    <template v-else-if="mode === 'request'">
      <div class="info-grid">
        <div><small>Employee No.</small><strong>{{ detail.employee.emp_id }}</strong></div>
        <div><small>Position</small><strong>{{ detail.employee.position || '—' }}</strong></div>
        <div><small>WFH Period</small><strong>{{ wfhPeriodText(detail.start_date, detail.end_date) }}</strong></div>
        <div><small>Number of Days</small><strong>{{ detail.number_of_days }}</strong></div>
        <div><small>Supervisor</small><strong>{{ detail.supervisor_name }}</strong></div>
        <div><small>Work Schedule</small><strong>{{ detail.employee.work_schedule || 'Not assigned' }}</strong></div>
        <div><small>Approved By</small><strong>{{ detail.approved_by || '—' }}</strong></div>
        <div><small>Approved On</small><strong>{{ wfhDateText(detail.approved_at) }}</strong></div>
      </div>

      <h3>Reason for WFH</h3>
      <p class="detail-text">{{ detail.reason }}</p>

      <template v-if="detail.remarks">
        <h3>Remarks</h3>
        <p class="detail-text">{{ detail.remarks }}</p>
      </template>

      <div class="modal-actions">
        <button v-if="detail.status === 'approved'" type="button" class="btn reject" @click="emit('cancel', detail)">
          <Ban :size="15" /> Cancel WFH
        </button>
        <button class="btn primary" @click="backToDays"><ClipboardList :size="15" /> Review days</button>
      </div>
    </template>

    <!-- HISTORY -->
    <template v-else-if="mode === 'history'">
      <div v-for="(h, i) in history" :key="i" class="timeline">
        <strong>{{ h.action }}</strong>
        <p>{{ h.when.length === 10 ? wfhDateText(h.when) : wfhDateTimeText(h.when) }} · {{ h.actor }}</p>
        <small v-if="h.notes">{{ h.notes }}</small>
      </div>
      <p v-if="!history.length" class="muted">No activity recorded yet.</p>
    </template>

    <!-- PREVIEW (PDF) -->
    <template v-else-if="mode === 'preview' && previewFile">
      <p class="muted">{{ previewFile.name }} · {{ wfhDateText(previewDate) }}</p>
      <iframe v-if="previewFile.mime === 'application/pdf'" class="preview-pdf" :src="previewFile.public_url || previewFile.url" title="Document preview" />
      <img v-else class="preview-image" :src="previewFile.url" :alt="`Proof of work for ${wfhDateText(previewDate)}`">

      <div class="modal-actions">
        <a class="btn ghost" :href="previewFile.public_url || previewFile.url" target="_blank" rel="noopener">Open in new tab</a>
        <button class="btn primary" @click="backToDays"><ArrowLeft :size="15" /> Back to days</button>
      </div>
    </template>

    <p v-if="error && !loading && mode !== 'decide'" class="error">{{ error }}</p>

    <!-- Full-Screen Big Image Lightbox -->
    <Teleport to="body">
      <div
        v-if="lightboxOpen && currentLightboxFile"
        class="wfh-lightbox-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Proof of work full-size image viewer"
        @click.self="closeLightbox"
      >
        <header class="wfh-lightbox-topbar">
          <div class="wfh-lightbox-meta">
            <strong>{{ detail.employee.name }} · {{ wfhWeekday(previewDate) }}, {{ wfhDateText(previewDate) }}</strong>
            <span>{{ currentLightboxFile.name }} ({{ lightboxIndex + 1 }} of {{ lightboxFiles.length }})</span>
          </div>

          <div class="wfh-lightbox-controls">
            <template v-if="detail.status === 'approved' && lightboxDay?.status === 'submitted' && lightboxDay.tracker_id">
              <button type="button" class="lb-action-btn reject" @click="startDecision(lightboxDay, 'return')">
                <RotateCcw :size="14" /> Return Day
              </button>
              <button type="button" class="lb-action-btn approve" @click="startDecision(lightboxDay, 'accept')">
                <Check :size="14" /> Verify as Attendance
              </button>
            </template>
            <button
              type="button"
              class="lb-btn"
              title="Zoom Out"
              :disabled="lightboxZoom <= 1"
              @click="lightboxZoom = Math.max(1, Number((lightboxZoom - 0.5).toFixed(1)))"
            >
              <ZoomOut :size="16" />
            </button>
            <span class="lb-zoom-text">{{ Math.round(lightboxZoom * 100) }}%</span>
            <button
              type="button"
              class="lb-btn"
              title="Zoom In"
              :disabled="lightboxZoom >= 3"
              @click="lightboxZoom = Math.min(3, Number((lightboxZoom + 0.5).toFixed(1)))"
            >
              <ZoomIn :size="16" />
            </button>
            <a
              :href="currentLightboxFile.public_url || currentLightboxFile.url"
              target="_blank"
              rel="noopener noreferrer"
              class="lb-btn"
              title="Open original in new tab"
            >
              <ExternalLink :size="16" />
            </a>
            <button type="button" class="lb-btn lb-close" title="Close full-screen preview" @click="closeLightbox">
              <X :size="18" />
            </button>
          </div>
        </header>

        <div class="wfh-lightbox-stage" @click.self="closeLightbox">
          <button
            v-if="lightboxFiles.length > 1"
            type="button"
            class="lb-nav lb-prev"
            aria-label="Previous image"
            @click.stop="prevLightboxImage"
          >
            <ChevronLeft :size="24" />
          </button>

          <div class="wfh-lightbox-img-wrap">
            <img
              :src="currentLightboxFile.url"
              :alt="currentLightboxFile.name"
              class="wfh-lightbox-img"
              :style="{ transform: `scale(${lightboxZoom})` }"
              @click.stop="toggleLightboxZoom"
            >
          </div>

          <button
            v-if="lightboxFiles.length > 1"
            type="button"
            class="lb-nav lb-next"
            aria-label="Next image"
            @click.stop="nextLightboxImage"
          >
            <ChevronRight :size="24" />
          </button>
        </div>
      </div>
    </Teleport>
  </WfhModalShell>
</template>

<style scoped>
.web-modal-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-bottom: 14px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--border, #29364d);
}

.toolbar-metrics {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.metric-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 8px;
  border: 1px solid var(--border, #29364d);
  background: var(--bg-card-soft, #182438);
  color: var(--text-secondary, #a2b0c6);
  font-size: 12px;
}

.metric-chip strong {
  color: var(--text-primary, #f8fafc);
  font-weight: 600;
}

.metric-chip.verified {
  border-color: rgba(16, 185, 129, 0.35);
  background: rgba(16, 185, 129, 0.1);
  color: #10b981;
}

.metric-chip.verified strong {
  color: #10b981;
}

.metric-chip.pending {
  border-color: rgba(50, 123, 255, 0.35);
  background: rgba(50, 123, 255, 0.12);
  color: #60a5fa;
}

.metric-chip.pending strong {
  color: #60a5fa;
}

.toolbar-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 9px;
  border: 1px solid var(--border, #29364d);
  background: var(--bg-card-soft, #182438);
}

.tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--text-secondary, #a2b0c6);
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.tab-btn.active {
  background: var(--primary, #327bff);
  color: #ffffff;
}

.days-web-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.day-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 18px 20px;
  border: 1px solid var(--border, #29364d);
  border-radius: 12px;
  background: var(--bg-card-soft, #182438);
  gap: 12px;
}

.day-card.accepted {
  border-color: rgba(16, 185, 129, 0.35);
  background: rgba(16, 185, 129, 0.05);
}

.day-card.submitted {
  border-color: rgba(50, 123, 255, 0.45);
  background: rgba(50, 123, 255, 0.06);
}

.day-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.day-top strong { display: block; font-size: 13.5px; }

.day-top small {
  display: block;
  margin-top: 3px;
  color: var(--text-muted, #7c8da8);
  font-size: 11px;
}

.day-remarks {
  margin: 0;
  color: var(--text-secondary, #a2b0c6);
  font-size: 12px;
  line-height: 1.5;
}

.awaiting-upload-note {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--text-muted, #7c8da8);
}

.verified-attendance-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 6px;
  background: rgba(16, 185, 129, 0.14);
  color: #10b981;
  font-size: 11px;
  font-weight: 600;
}

.thumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.thumb {
  position: relative;
  width: 110px;
  height: 82px;
  overflow: hidden;
  padding: 0;
  border: 1px solid var(--border, #29364d);
  border-radius: 9px;
  background: var(--bg-card, #131e30);
  cursor: zoom-in;
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.thumb:hover {
  transform: translateY(-1px);
  border-color: var(--primary, #327bff);
}

.thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumb-zoom-hint {
  position: absolute;
  right: 5px;
  bottom: 5px;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.78);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.thumb:focus-visible { outline: 2px solid var(--primary, #327bff); outline-offset: 2px; }

.doc-thumb {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: var(--primary, #327bff);
  font-size: 10px;
  font-weight: 700;
}

.day-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: auto;
  padding-top: 6px;
}

/* Decide Split Layout */
.decide-split-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
  gap: 20px;
  align-items: start;
}

.decide-split-layout.single {
  grid-template-columns: 1fr;
}

.decide-right {
  padding: 14px;
  border-radius: 10px;
  border: 1px solid var(--border, #29364d);
  background: var(--bg-card-soft, #182438);
}

.decide-right h4 {
  margin: 0 0 10px;
  font-size: 12.5px;
  color: var(--text-secondary, #a2b0c6);
}

.decide-preview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 10px;
}

.decide-preview-card {
  position: relative;
  height: 140px;
  padding: 0;
  border-radius: 9px;
  overflow: hidden;
  border: 1px solid var(--border, #29364d);
  background: var(--bg-card, #131e30);
  cursor: zoom-in;
}

.decide-preview-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.preview-image {
  display: block;
  max-width: 100%;
  max-height: 62vh;
  margin: auto;
  border-radius: 6px;
}

.preview-pdf {
  width: 100%;
  height: 60vh;
  border: 0;
}

/* Full-screen Big Image Lightbox */
.wfh-lightbox-overlay {
  position: fixed;
  inset: 0;
  z-index: 25000;
  background: rgba(8, 13, 24, 0.94);
  backdrop-filter: blur(8px);
  display: flex;
  flex-direction: column;
}

.wfh-lightbox-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 14px 22px;
  background: rgba(15, 23, 42, 0.88);
  border-bottom: 1px solid rgba(148, 163, 184, 0.18);
  color: #f8fafc;
}

.wfh-lightbox-meta strong {
  display: block;
  font-size: 14px;
}

.wfh-lightbox-meta span {
  display: block;
  font-size: 11.5px;
  color: #94a3b8;
  margin-top: 2px;
}

.wfh-lightbox-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.lb-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border-radius: 8px;
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.lb-action-btn.approve {
  background: #124d34;
  border: 1px solid #1c6b49;
  color: #76ffb9;
}

.lb-action-btn.reject {
  background: #52212b;
  border: 1px solid #7a2f3c;
  color: #ffabb1;
}

.lb-zoom-text {
  min-width: 44px;
  text-align: center;
  font-size: 12px;
  font-weight: 700;
  color: #e2e8f0;
}

.lb-btn {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(30, 41, 59, 0.85);
  color: #f8fafc;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  text-decoration: none;
}

.lb-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.lb-close {
  background: rgba(239, 68, 68, 0.2);
  border-color: rgba(239, 68, 68, 0.45);
  color: #fca5a5;
}

.wfh-lightbox-stage {
  flex: 1;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: auto;
  padding: 24px;
}

.wfh-lightbox-img-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  max-width: 92vw;
  max-height: 82vh;
}

.wfh-lightbox-img {
  max-width: 90vw;
  max-height: 80vh;
  object-fit: contain;
  border-radius: 10px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
  cursor: zoom-in;
  transition: transform 0.2s ease;
}

.lb-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: rgba(15, 23, 42, 0.82);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 2;
}

.lb-prev { left: 20px; }
.lb-next { right: 20px; }

.dual-approval-strip {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
  margin: 0.55rem 0;
}

.dual-step {
  padding: 0.45rem 0.65rem;
  border-radius: 8px;
  border: 1px solid var(--border-color, #1e293b);
  background: rgba(148, 163, 184, 0.06);
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
  font-size: 0.74rem;
}

.dual-step span {
  color: var(--text-secondary, #94a3b8);
  font-size: 0.68rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.dual-step.done {
  border-color: rgba(16, 185, 129, 0.35);
  background: rgba(16, 185, 129, 0.08);
}

.dual-step.returned {
  border-color: rgba(245, 158, 11, 0.35);
  background: rgba(245, 158, 11, 0.08);
}

.activity-entries-box {
  margin: 0.55rem 0;
  border: 1px solid var(--border-color, #1e293b);
  border-radius: 9px;
  overflow: hidden;
  background: rgba(15, 23, 42, 0.35);
}

.activity-entries-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.45rem 0.65rem;
  font-size: 0.75rem;
  font-weight: 600;
  background: rgba(148, 163, 184, 0.06);
  border-bottom: 1px solid var(--border-color, #1e293b);
}

.cert-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.15rem 0.45rem;
  border-radius: 999px;
  font-size: 0.68rem;
  background: rgba(16, 185, 129, 0.16);
  color: #34d399;
}

.activity-entries-scroll {
  max-height: 360px;
  overflow-y: auto;
}

.activity-mini-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.84rem;
}

.activity-mini-table th,
.activity-mini-table td {
  padding: 0.55rem 0.85rem;
  border-bottom: 1px solid var(--border-color, #1e293b);
  text-align: left;
  vertical-align: top;
}

.activity-mini-table th {
  font-size: 0.72rem;
  text-transform: uppercase;
  color: var(--text-secondary, #94a3b8);
}

.activity-mini-table td.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  white-space: nowrap;
  color: #93c5fd;
  font-weight: 600;
}

.eod-summary-line {
  margin: 0;
  padding: 0.65rem 0.85rem;
  font-size: 0.83rem;
  border-top: 1px solid var(--border-color, #1e293b);
  background: rgba(148, 163, 184, 0.04);
}

.entry-progress-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
  margin-top: 0.25rem;
}

.entry-progress-time {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.1rem 0.4rem;
  border-radius: 999px;
  font-size: 0.66rem;
  background: rgba(16, 185, 129, 0.14);
  color: #34d399;
}

.entry-progress-proof-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.1rem 0.42rem;
  border-radius: 999px;
  border: 1px solid rgba(59, 130, 246, 0.35);
  background: rgba(59, 130, 246, 0.12);
  color: #93c5fd;
  font-size: 0.66rem;
  cursor: pointer;
  max-width: 165px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.entry-progress-proof-btn:hover {
  background: rgba(59, 130, 246, 0.22);
}

.entry-edit-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.22rem 0.52rem;
  border-radius: 6px;
  border: 1px solid rgba(59, 130, 246, 0.35);
  background: rgba(59, 130, 246, 0.12);
  color: #93c5fd;
  font-size: 0.7rem;
  font-weight: 600;
  cursor: pointer;
}

.entry-edit-btn:hover {
  background: rgba(59, 130, 246, 0.22);
}

.entry-editor-wrap {
  padding: 0.6rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.entry-editor-row {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 0.4rem;
  align-items: center;
}

.entry-editor-times {
  display: flex;
  align-items: center;
  gap: 0.2rem;
}

.entry-editor-times input {
  width: 102px;
  padding: 0.28rem 0.35rem;
  border-radius: 6px;
  border: 1px solid var(--border-color, #334155);
  background: var(--bg-input, #0b1220);
  color: var(--text-primary, #f8fafc);
  color-scheme: dark;
  font-size: 0.74rem;
}

.entry-editor-task {
  width: 100%;
  padding: 0.32rem 0.5rem;
  border-radius: 6px;
  border: 1px solid var(--border-color, #334155);
  background: var(--bg-input, #0b1220);
  color: var(--text-primary, #f8fafc);
  font-size: 0.76rem;
}

.entry-editor-del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: #94a3b8;
  cursor: pointer;
}

.entry-editor-del:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.14);
  color: #f87171;
}

.entry-editor-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  padding-top: 0.35rem;
  border-top: 1px solid var(--border-color, #1e293b);
}

@media (max-width: 640px) {
  .entry-editor-row {
    grid-template-columns: 1fr auto;
  }
  .entry-editor-task {
    grid-column: 1 / -1;
  }
}

@media (max-width: 760px) {
  .decide-split-layout,
  .dual-approval-strip {
    grid-template-columns: 1fr;
  }
}
</style>
