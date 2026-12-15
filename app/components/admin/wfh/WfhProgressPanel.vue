<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  Activity,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Paperclip,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-vue-next'
import PageHeader from '~/components/shared/PageHeader.vue'
import StatCard from '~/components/shared/StatCard.vue'
import WfhStatusPill from '~/components/admin/wfh/WfhStatusPill.vue'
import {
  useWfhDocumentApi,
  wfhErrorMessage,
  type WfhFile,
  type WfhProgressRecord,
} from '~/composables/admin/wfh/useWfhDocumentApi'
import { wfhDateText, wfhDateTimeText, wfhWeekday } from '~/composables/admin/wfh/useWfhFormat'
import { printWfhActivityLogForm } from '~/utils/wfhActivityLogPrint'

const api = useWfhDocumentApi()
const { user } = useAuth()
const { success: toastSuccess } = useToast()

const isSupervisorRole = computed(() =>
  String(user.value?.role?.name ?? '').trim().toLowerCase() === 'supervisor',
)

const records = ref<WfhProgressRecord[]>([])
const loading = ref(false)
const loadError = ref('')

const search = ref('')
const department = ref('All')
const dateFilter = ref('')
const progressFilter = ref('All')

const previewModal = ref<{ file: WfhFile, employee: string, date: string } | null>(null)

// Stage 3: Final Proof Verification & Attendance Posting modal (only shown when ALL tasks have Progress & Proof)
const actionModal = ref<{
  record: WfhProgressRecord
  type: 'verify_progress' | 'decline_progress'
} | null>(null)
const actionRemarks = ref('')
const actionBusy = ref(false)
const actionError = ref('')

const allTasksCompleteWithProof = (r: WfhProgressRecord): boolean => {
  if (!r.tasks_total) return false
  return r.entries.every(e => Boolean(e.remarks_output?.trim()) && Boolean(e.progress_proof))
}

const openActionModal = (record: WfhProgressRecord, type: 'verify_progress' | 'decline_progress') => {
  actionModal.value = { record, type }
  actionRemarks.value = ''
  actionError.value = ''
}

const submitAction = async () => {
  if (!actionModal.value?.record.tracker_id) return
  const { record, type } = actionModal.value
  const trackerId = record.tracker_id

  if (type === 'decline_progress' && !actionRemarks.value.trim()) {
    actionError.value = 'Please enter remarks explaining why the progress/proof is declined.'
    return
  }

  actionBusy.value = true
  actionError.value = ''
  try {
    const res = type === 'verify_progress'
      ? await api.verifyProgress(trackerId, actionRemarks.value.trim())
      : await api.declineProgress(trackerId, actionRemarks.value.trim())
    toastSuccess('Updated', res.message || 'WFH Progress updated successfully.')
    actionModal.value = null
    await load()
  } catch (err) {
    actionError.value = wfhErrorMessage(err, 'Unable to complete action.')
  } finally {
    actionBusy.value = false
  }
}

const load = async () => {
  loading.value = true
  loadError.value = ''
  try {
    const response = await api.progress()
    records.value = response.data
  } catch (error) {
    loadError.value = wfhErrorMessage(error, 'Unable to load WFH progress monitoring records.')
  } finally {
    loading.value = false
  }
}

onMounted(load)

const departments = computed(() =>
  [...new Set(records.value.map(r => r.employee.department).filter((d): d is string => Boolean(d)))],
)

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return records.value.filter((r) => {
    const matchesSearch = !q || [
      r.request_no,
      r.employee.name,
      r.employee.emp_id,
      r.employee.department,
      ...r.entries.map(e => `${e.task_description} ${e.remarks_output ?? ''}`),
    ].join(' ').toLowerCase().includes(q)

    const matchesDept = department.value === 'All' || r.employee.department === department.value
    const matchesDate = !dateFilter.value || r.date === dateFilter.value

    let matchesProgress = true
    if (progressFilter.value === 'completed') {
      matchesProgress = r.tasks_total > 0 && r.tasks_with_progress === r.tasks_total
    } else if (progressFilter.value === 'in_progress') {
      matchesProgress = r.tasks_with_progress > 0 && r.tasks_with_progress < r.tasks_total
    } else if (progressFilter.value === 'not_started') {
      matchesProgress = r.tasks_with_progress === 0
    }

    return matchesSearch && matchesDept && matchesDate && matchesProgress
  })
})

const stats = computed(() => {
  const totalDays = records.value.length
  const totalTasks = records.value.reduce((s, r) => s + r.tasks_total, 0)
  const totalUpdated = records.value.reduce((s, r) => s + r.tasks_with_progress, 0)
  const totalProofs = records.value.reduce((s, r) => s + r.tasks_with_proof, 0)
  return [
    { label: 'Monitored WFH Days', value: totalDays, description: 'Approved WFH activity logs', icon: CalendarDays, tone: 'blue' as const },
    { label: 'Total Tasks', value: totalTasks, description: 'Logged across all WFH days', icon: ClipboardList, tone: 'purple' as const },
    { label: 'Tasks With Progress', value: `${totalUpdated} / ${totalTasks}`, description: 'Updated with timestamp', icon: Activity, tone: 'green' as const },
    { label: 'Proofs Attached', value: totalProofs, description: 'Images & PDFs uploaded', icon: Paperclip, tone: 'orange' as const },
  ]
})

const resetFilters = () => {
  search.value = ''
  department.value = 'All'
  dateFilter.value = ''
  progressFilter.value = 'All'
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

const progressPercent = (r: WfhProgressRecord): number => {
  if (!r.tasks_total) return 0
  return Math.round((r.tasks_with_progress / r.tasks_total) * 100)
}

const stageBadge = (r: WfhProgressRecord): { status: string, label: string } => {
  if (r.status === 'voided') return { status: 'cancelled', label: 'Declined / Voided' }
  if (r.status === 'accepted') {
    if (r.progress_verified_at) return { status: 'accepted', label: 'Verified & Attendance Posted' }
    if (allTasksCompleteWithProof(r)) return { status: 'for_review', label: 'Proofs Complete · Ready for Review' }
    return { status: 'submitted', label: 'Awaiting Task Proofs' }
  }
  return { status: r.status, label: r.status }
}

const printPdf = (r: WfhProgressRecord) => {
  printWfhActivityLogForm({
    requestNo: r.request_no,
    date: r.date,
    employeeName: r.employee.name,
    empId: r.employee.emp_id ? String(r.employee.emp_id) : null,
    position: r.employee.position,
    department: r.employee.department,
    workSchedule: r.employee.work_schedule,
    scheduleTime: r.schedule_time,
    entries: r.entries.map(e => ({
      start_time: e.start_time,
      end_time: e.end_time,
      task_description: e.task_description,
      remarks_output: e.remarks_output,
      progress_updated_at: e.progress_updated_at,
      progress_proof_name: e.progress_proof?.name ?? null,
      duration_minutes: e.duration_minutes,
    })),
    endOfDaySummary: r.end_of_day_summary,
    totalWorkedMinutes: r.total_worked_minutes,
    employeeCertified: r.employee_certified,
    certifiedAt: r.certified_at,
    submittedAt: r.submitted_at,
    supervisorStatus: r.supervisor_status,
    supervisorName: r.supervisor_approved_by || r.supervisor_name,
    supervisorReviewedAt: r.supervisor_reviewed_at,
    supervisorRemarks: r.supervisor_remarks,
    hrStatus: r.status,
    hrName: r.reviewed_by,
    hrReviewedAt: r.reviewed_at,
    hrRemarks: r.remarks,
  })
}
</script>

<template>
  <section class="wfh-page">
    <PageHeader
      title="WFH Progress Monitoring"
      description="Monitor employee WFH task progress, recorded completion timestamps, and attached proofs in real time."
    >
      <button type="button" class="btn ghost" :disabled="loading" @click="load">
        <RefreshCw :size="15" /> Refresh
      </button>
    </PageHeader>

    <div class="stats-grid">
      <StatCard
        v-for="s in stats"
        :key="s.label"
        :label="s.label"
        :value="s.value"
        :description="s.description"
        :icon="s.icon"
        :tone="s.tone"
      />
    </div>

    <!-- Filter Bar -->
    <div class="progress-filter-bar">
      <div class="pf-search">
        <Search :size="15" />
        <input
          v-model="search"
          type="text"
          placeholder="Search employee, request no., task, or progress…"
        />
      </div>

      <select v-model="department" class="pf-select" aria-label="Filter by department">
        <option value="All">All Departments</option>
        <option v-for="dept in departments" :key="dept" :value="dept">{{ dept }}</option>
      </select>

      <input v-model="dateFilter" type="date" class="pf-select" aria-label="Filter by WFH date" />

      <select v-model="progressFilter" class="pf-select" aria-label="Filter by progress status">
        <option value="All">All Progress</option>
        <option value="completed">All Tasks Updated</option>
        <option value="in_progress">In Progress</option>
        <option value="not_started">No Progress Yet</option>
      </select>

      <button type="button" class="btn ghost" @click="resetFilters">Reset</button>
    </div>

    <div v-if="loadError" class="progress-empty-card error-card">
      <strong>Unable to load WFH progress records</strong>
      <p>{{ loadError }}</p>
      <button type="button" class="btn ghost" @click="load">Retry</button>
    </div>

    <div v-else-if="loading" class="progress-empty-card">
      Loading WFH progress monitoring…
    </div>

    <div v-else-if="!filtered.length" class="progress-empty-card">
      <strong>{{ records.length ? 'No matching WFH progress records' : 'No WFH Activity Logs to monitor yet' }}</strong>
      <p>{{ records.length ? 'Try adjusting your search or filters.' : 'Once employees submit WFH Activity Logs, their task progress and proofs will appear here.' }}</p>
    </div>

    <!-- Full-Width Progress Cards -->
    <div v-else class="progress-cards-list">
      <article v-for="r in filtered" :key="`${r.wfh_id}-${r.date}`" class="progress-day-card">
        <header class="pdc-head">
          <div class="pdc-who">
            <div class="pdc-title-row">
              <span class="pdc-req-no">{{ r.request_no }}</span>
              <h3>{{ r.employee.name }}</h3>
              <span v-if="r.employee.emp_id" class="pdc-emp-id">#{{ r.employee.emp_id }}</span>
            </div>
            <p class="pdc-meta">
              {{ r.employee.department || 'No Department' }}
              <template v-if="r.employee.position"> · {{ r.employee.position }}</template>
              · <strong>{{ wfhWeekday(r.date) }}, {{ wfhDateText(r.date) }}</strong>
              <template v-if="r.schedule_time"> · Shift: {{ r.schedule_time }}</template>
            </p>
          </div>

          <div class="pdc-right">
            <WfhStatusPill :status="stageBadge(r).status" :label="stageBadge(r).label" />
            <button type="button" class="btn ghost pdc-pdf-btn" @click="printPdf(r)">
              <Printer :size="14" /> PDF
            </button>
          </div>
        </header>

        <!-- Progress Meter -->
        <div class="pdc-meter-row">
          <div class="pdc-meter-label">
            <span>
              <CheckCircle2 :size="13" />
              <strong>{{ r.tasks_with_progress }} / {{ r.tasks_total }}</strong> tasks with progress ({{ progressPercent(r) }}%)
              · <strong>{{ r.tasks_with_proof }}</strong> proof(s) attached
            </span>
            <span v-if="r.last_progress_at" class="pdc-last-update">
              <Clock :size="12" /> Last updated: {{ wfhDateTimeText(r.last_progress_at) }}
            </span>
          </div>
          <div class="pdc-bar-track">
            <div class="pdc-bar-fill" :style="{ width: `${progressPercent(r)}%` }" />
          </div>
        </div>

        <!-- Tasks Progress Table -->
        <div class="pdc-table-wrap">
          <table class="pdc-table">
            <thead>
              <tr>
                <th style="width: 170px;">Time Span</th>
                <th style="width: 32%;">Task / Activity</th>
                <th>Progress / Output</th>
                <th style="width: 175px;">Recorded Time</th>
                <th style="width: 175px;">Proof Attachment</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="entry in r.entries" :key="entry.id || `${entry.start_time}-${entry.end_time}`">
                <td class="pdc-mono">{{ formatTime12(entry.start_time) }} – {{ formatTime12(entry.end_time) }}</td>
                <td>{{ entry.task_description }}</td>
                <td>
                  <span v-if="entry.remarks_output">{{ entry.remarks_output }}</span>
                  <span v-else class="pdc-muted">Not yet updated</span>
                </td>
                <td>
                  <span v-if="entry.progress_updated_at" class="pdc-time-pill">
                    <Clock :size="11" /> {{ wfhDateTimeText(entry.progress_updated_at) }}
                  </span>
                  <span v-else class="pdc-muted">—</span>
                </td>
                <td>
                  <button
                    v-if="entry.progress_proof"
                    type="button"
                    class="pdc-proof-btn"
                    @click="previewModal = { file: entry.progress_proof, employee: r.employee.name, date: r.date }"
                  >
                    <FileText v-if="entry.progress_proof.mime === 'application/pdf'" :size="12" />
                    <Paperclip v-else :size="12" />
                    <span>{{ entry.progress_proof.name }}</span>
                  </button>
                  <span v-else class="pdc-muted">—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <footer class="pdc-foot">
          <div class="pdc-foot-left">
            <span v-if="r.end_of_day_summary"><strong>End-of-Day Summary:</strong> {{ r.end_of_day_summary }}</span>
            <span v-if="r.entries_edited_by" class="pdc-edited-note">
              Tasks edited by {{ r.entries_edited_by }}
              <template v-if="r.entries_edited_at"> on {{ wfhDateTimeText(r.entries_edited_at) }}</template>
            </span>
          </div>

          <div class="pdc-foot-actions">
            <!-- Already verified & posted to attendance -->
            <span
              v-if="r.status === 'accepted' && r.progress_verified_at"
              class="pdc-verified-note"
            >
              <CheckCircle2 :size="13" />
              Verified &amp; Posted by {{ r.progress_verified_by || 'HR' }} on {{ wfhDateTimeText(r.progress_verified_at) }}
            </span>

            <!-- All tasks have Progress & Proof: requires manual HR/Admin review (never auto-approves) -->
            <template v-else-if="r.status === 'accepted' && allTasksCompleteWithProof(r) && !isSupervisorRole && r.tracker_id">
              <button
                type="button"
                class="btn pdc-btn-return"
                @click="openActionModal(r, 'decline_progress')"
              >
                <RotateCcw :size="13" /> Decline
              </button>
              <button
                type="button"
                class="btn pdc-btn-approve"
                @click="openActionModal(r, 'verify_progress')"
              >
                <Check :size="13" /> Approve &amp; Post Attendance
              </button>
            </template>

            <!-- Still waiting for employee proofs: NO approve button, auto-declines at scheduled Time Out -->
            <span
              v-else-if="r.status === 'accepted' && !allTasksCompleteWithProof(r)"
              class="pdc-auto-decline-note"
            >
              <Clock :size="12" /> Auto-declines if Progress &amp; Proof are not attached before scheduled Time Out
            </span>

            <span
              v-else-if="r.status === 'voided'"
              class="pdc-declined-note"
            >
              {{ r.remarks || 'Declined: Missing Progress & Proof attachment(s) past scheduled Time Out.' }}
            </span>
          </div>
        </footer>
      </article>
    </div>

    <!-- Action Confirmation Modal (Final Proof Review: Approve & Post Attendance / Decline) -->
    <Teleport to="body">
      <div
        v-if="actionModal"
        class="pdc-preview-overlay"
        role="dialog"
        aria-modal="true"
        @click.self="!actionBusy && (actionModal = null)"
      >
        <div class="pdc-action-card">
          <header class="pdc-preview-head">
            <div>
              <strong>
                {{
                  actionModal.type === 'verify_progress'
                    ? 'Approve Progress & Post Attendance'
                    : 'Decline WFH Progress & Proofs'
                }}
              </strong>
              <small>{{ actionModal.record.employee.name }} · {{ wfhDateText(actionModal.record.date) }} ({{ actionModal.record.request_no }})</small>
            </div>
            <button type="button" class="pdc-close-btn" :disabled="actionBusy" @click="actionModal = null">
              <X :size="18" />
            </button>
          </header>

          <div class="pdc-action-body">
            <p class="pdc-action-desc">
              <template v-if="actionModal.type === 'verify_progress'">
                Confirm that you have reviewed all <strong>{{ actionModal.record.tasks_total }} / {{ actionModal.record.tasks_total }}</strong> submitted task Progress &amp; Proofs. Approving will post <strong>complete WFH attendance</strong> to Time Logs for Payroll.
              </template>
              <template v-else>
                Decline these WFH Progress &amp; Proofs. This WFH day will be marked voided and will <strong>not</strong> be credited to attendance or payroll.
              </template>
            </p>

            <label class="pdc-action-label">
              Remarks {{ actionModal.type === 'decline_progress' ? '(required)' : '(optional)' }}
            </label>
            <textarea
              v-model="actionRemarks"
              rows="3"
              class="pdc-action-textarea"
              :placeholder="actionModal.type === 'decline_progress' ? 'Explain why the proof/progress was declined…' : 'Optional verification note…'"
            />
            <p v-if="actionError" class="pdc-action-error">{{ actionError }}</p>
          </div>

          <footer class="pdc-action-foot">
            <button type="button" class="btn ghost" :disabled="actionBusy" @click="actionModal = null">
              Cancel
            </button>
            <button
              type="button"
              class="btn"
              :class="actionModal.type === 'decline_progress' ? 'pdc-btn-return' : 'pdc-btn-approve'"
              :disabled="actionBusy"
              @click="submitAction"
            >
              {{
                actionBusy
                  ? 'Saving…'
                  : actionModal.type === 'verify_progress'
                    ? 'Approve & Post Attendance'
                    : 'Decline WFH Day'
              }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- Proof Lightbox / PDF Preview Modal -->
    <Teleport to="body">
      <div
        v-if="previewModal"
        class="pdc-preview-overlay"
        role="dialog"
        aria-modal="true"
        @click.self="previewModal = null"
      >
        <div class="pdc-preview-card">
          <header class="pdc-preview-head">
            <div>
              <strong>{{ previewModal.file.name }}</strong>
              <small>{{ previewModal.employee }} · {{ wfhDateText(previewModal.date) }}</small>
            </div>
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <a
                :href="previewModal.file.public_url || previewModal.file.url"
                target="_blank"
                rel="noopener noreferrer"
                class="btn ghost"
                style="padding:0.32rem 0.65rem;font-size:0.76rem;text-decoration:none;"
              >
                Open in new tab
              </a>
              <button type="button" class="pdc-close-btn" @click="previewModal = null">
                <X :size="18" />
              </button>
            </div>
          </header>
          <div class="pdc-preview-body">
            <iframe
              v-if="previewModal.file.mime === 'application/pdf'"
              :src="previewModal.file.public_url || previewModal.file.url"
              class="pdc-preview-pdf"
              title="Proof PDF preview"
            />
            <img
              v-else
              :src="previewModal.file.url"
              :alt="previewModal.file.name"
              class="pdc-preview-img"
            />
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped src="../../../assets/css/wfh-panel.css"></style>

<style scoped>
.progress-filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  align-items: center;
  padding: 0.85rem 1rem;
  border-radius: 12px;
  border: 1px solid var(--border, #1e293b);
  background: var(--bg-card, #0f172a);
}

.pf-search {
  flex: 1 1 260px;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.48rem 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--border, #29364d);
  background: var(--bg-card-soft, #0b1220);
  color: var(--text-secondary, #94a3b8);
}

.pf-search input {
  width: 100%;
  border: none;
  background: transparent;
  color: var(--text-primary, #f8fafc);
  font-size: 0.84rem;
  outline: none;
}

.pf-select {
  padding: 0.48rem 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--border, #29364d);
  background: var(--bg-card-soft, #0b1220);
  color: var(--text-primary, #f8fafc);
  color-scheme: dark;
  font-size: 0.82rem;
}

.progress-empty-card {
  padding: 2.5rem 1.5rem;
  text-align: center;
  border-radius: 12px;
  border: 1px solid var(--border, #1e293b);
  background: var(--bg-card, #0f172a);
  color: var(--text-secondary, #94a3b8);
}

.progress-empty-card strong {
  display: block;
  color: var(--text-primary, #f8fafc);
  margin-bottom: 0.3rem;
}

.progress-cards-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.progress-day-card {
  border-radius: 14px;
  border: 1px solid var(--border, #1e293b);
  background: var(--bg-card, #0f172a);
  overflow: hidden;
}

.pdc-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  padding: 1rem 1.2rem;
  border-bottom: 1px solid var(--border, #1e293b);
  flex-wrap: wrap;
}

.pdc-title-row {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  flex-wrap: wrap;
}

.pdc-req-no {
  font-size: 0.74rem;
  font-weight: 700;
  color: #60a5fa;
  padding: 0.16rem 0.5rem;
  border-radius: 6px;
  background: rgba(59, 130, 246, 0.14);
}

.pdc-title-row h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  color: var(--text-primary, #f8fafc);
}

.pdc-emp-id {
  font-size: 0.76rem;
  color: var(--text-secondary, #94a3b8);
}

.pdc-meta {
  margin: 0.3rem 0 0;
  font-size: 0.8rem;
  color: var(--text-secondary, #94a3b8);
}

.pdc-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.pdc-pdf-btn {
  padding: 0.32rem 0.65rem;
  font-size: 0.76rem;
}

.pdc-meter-row {
  padding: 0.75rem 1.2rem;
  background: rgba(148, 163, 184, 0.04);
  border-bottom: 1px solid var(--border, #1e293b);
}

.pdc-meter-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  font-size: 0.78rem;
  color: var(--text-secondary, #cbd5e1);
  margin-bottom: 0.45rem;
}

.pdc-meter-label span {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.pdc-last-update {
  color: #34d399;
  font-size: 0.74rem;
}

.pdc-bar-track {
  height: 7px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.16);
  overflow: hidden;
}

.pdc-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #3b82f6, #10b981);
  transition: width 0.25s ease;
}

.pdc-table-wrap {
  overflow-x: auto;
}

.pdc-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.84rem;
}

.pdc-table th,
.pdc-table td {
  padding: 0.65rem 1rem;
  border-bottom: 1px solid var(--border, #1e293b);
  text-align: left;
  vertical-align: top;
}

.pdc-table th {
  font-size: 0.71rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-secondary, #94a3b8);
  background: rgba(148, 163, 184, 0.03);
}

.pdc-table tr:last-child td {
  border-bottom: none;
}

.pdc-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  white-space: nowrap;
  color: #93c5fd;
  font-weight: 600;
}

.pdc-muted {
  color: var(--text-secondary, #64748b);
  font-size: 0.78rem;
}

.pdc-time-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.18rem 0.5rem;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.14);
  color: #34d399;
  font-size: 0.72rem;
  white-space: nowrap;
}

.pdc-proof-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.24rem 0.6rem;
  border-radius: 7px;
  border: 1px solid rgba(59, 130, 246, 0.35);
  background: rgba(59, 130, 246, 0.12);
  color: #93c5fd;
  font-size: 0.74rem;
  cursor: pointer;
  max-width: 170px;
}

.pdc-proof-btn span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pdc-proof-btn:hover {
  background: rgba(59, 130, 246, 0.22);
}

.pdc-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding: 0.75rem 1.2rem;
  font-size: 0.8rem;
  color: var(--text-secondary, #cbd5e1);
  background: rgba(148, 163, 184, 0.04);
  border-top: 1px solid var(--border, #1e293b);
}

.pdc-foot-left {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.pdc-foot-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-left: auto;
}

.pdc-auto-decline-note {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.28rem 0.65rem;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.14);
  color: #fbbf24;
  font-size: 0.74rem;
  font-weight: 600;
}

.pdc-declined-note {
  padding: 0.28rem 0.65rem;
  border-radius: 999px;
  background: rgba(239, 68, 68, 0.14);
  color: #f87171;
  font-size: 0.74rem;
  font-weight: 600;
}

.pdc-verified-note {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.28rem 0.7rem;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.14);
  color: #34d399;
  font-size: 0.75rem;
  font-weight: 600;
}

.pdc-btn-approve {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.42rem 0.85rem;
  border-radius: 8px;
  border: 1px solid rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.16);
  color: #34d399;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.pdc-btn-approve:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pdc-btn-return {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.42rem 0.8rem;
  border-radius: 8px;
  border: 1px solid rgba(239, 68, 68, 0.4);
  background: rgba(239, 68, 68, 0.14);
  color: #f87171;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.pdc-action-card {
  width: min(500px, 100%);
  border-radius: 14px;
  border: 1px solid var(--border, #1e293b);
  background: var(--bg-card, #0f172a);
  overflow: hidden;
}

.pdc-action-body {
  padding: 1rem 1.15rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.pdc-action-desc {
  margin: 0;
  font-size: 0.83rem;
  line-height: 1.5;
  color: var(--text-secondary, #cbd5e1);
}

.pdc-action-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text-primary, #f8fafc);
}

.pdc-action-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 0.6rem 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--border, #334155);
  background: var(--bg-card-soft, #0b1220);
  color: var(--text-primary, #f8fafc);
  font-size: 0.84rem;
  resize: vertical;
}

.pdc-action-error {
  margin: 0;
  font-size: 0.8rem;
  color: #f87171;
}

.pdc-action-foot {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.8rem 1.15rem;
  border-top: 1px solid var(--border, #1e293b);
}

.pdc-edited-note {
  color: #93c5fd;
  font-size: 0.75rem;
}

.pdc-preview-overlay {
  position: fixed;
  inset: 0;
  z-index: 1300;
  background: rgba(2, 6, 23, 0.78);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.pdc-preview-card {
  width: min(920px, 100%);
  max-height: 90dvh;
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  border: 1px solid var(--border, #1e293b);
  background: var(--bg-card, #0f172a);
  overflow: hidden;
}

.pdc-preview-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 0.85rem 1.1rem;
  border-bottom: 1px solid var(--border, #1e293b);
}

.pdc-preview-head strong {
  display: block;
  color: var(--text-primary, #f8fafc);
  font-size: 0.9rem;
}

.pdc-preview-head small {
  color: var(--text-secondary, #94a3b8);
  font-size: 0.76rem;
}

.pdc-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid var(--border, #334155);
  background: transparent;
  color: var(--text-secondary, #94a3b8);
  cursor: pointer;
}

.pdc-preview-body {
  padding: 1rem;
  overflow: auto;
  display: flex;
  justify-content: center;
  align-items: center;
}

.pdc-preview-img {
  max-width: 100%;
  max-height: 74dvh;
  border-radius: 8px;
}

.pdc-preview-pdf {
  width: 100%;
  height: 74dvh;
  border: none;
  border-radius: 8px;
}
</style>
