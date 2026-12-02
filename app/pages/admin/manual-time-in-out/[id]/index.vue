<script setup lang="ts">
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  FileText,
  Paperclip,
  PencilLine,
  RefreshCw,
  ShieldCheck,
  Timer,
  UserRound,
} from 'lucide-vue-next'

import type { ManualTimeEntry } from '~/types/manualTimeEntry'

definePageMeta({ layout: 'admin' })

const route = useRoute()
const router = useRouter()

const { getManualEntry, employees } = useManualTimeEntries()

const entryId = computed(() => Number(route.params.id))

const entry = ref<ManualTimeEntry | null>(null)
const loading = ref(true)
const loadError = ref('')

const loadEntry = async () => {
  loading.value = true
  loadError.value = ''

  try {
    if (!Number.isInteger(entryId.value) || entryId.value <= 0) {
      throw new Error('Invalid manual entry ID.')
    }

    entry.value = await getManualEntry(entryId.value)
  } catch (err: unknown) {
    const apiError = err as { data?: { message?: string }, message?: string }

    entry.value = null
    loadError.value =
      apiError.data?.message ??
      apiError.message ??
      'Unable to load manual attendance.'
  } finally {
    loading.value = false
  }
}

watch(entryId, loadEntry, { immediate: true })

// Department / position come from the employee directory, which may finish loading after the entry
const employee = computed(() =>
  employees.value.find(item => item.employeeNumber === entry.value?.employeeNumber) ?? null,
)

const department = computed(() => entry.value?.department || employee.value?.department || '—')
const position = computed(() => entry.value?.position || employee.value?.position || '—')

const goBack = () => router.push('/admin/manual-time-in-out')
const goEdit = () => entry.value && router.push(`/admin/manual-time-in-out/${entry.value.id}/edit`)
const goEmployee = () => entry.value && router.push(`/admin/employees/${entry.value.employeeId}`)
const goTimeLog = () => entry.value && router.push({
  path: '/admin/time-logs',
  query: { employee: entry.value.employeeNumber, date: entry.value.attendanceDate },
})

const formatDate = (value?: string | null) => {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })
}

const formatDateTime = (value?: string | null) => {
  if (!value) return '—'
  const date = new Date(value.replace(' ', 'T'))
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

// "HH:mm" → "08:00 AM"
const formatTime = (value?: string | null) => {
  if (!value) return '—'
  const match = value.match(/(\d{1,2}):(\d{2})/)
  if (!match) return value
  const hour = Number(match[1])
  return `${String(hour % 12 || 12).padStart(2, '0')}:${match[2]} ${hour >= 12 ? 'PM' : 'AM'}`
}

// 125 → "2h 5m"
const formatMinutes = (value?: number | null) => {
  const minutes = Number(value) || 0
  if (minutes <= 0) return '0m'
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours ? `${hours}h` : '', rest ? `${rest}m` : ''].filter(Boolean).join(' ')
}

const attendanceStatus = computed(() => {
  const current = entry.value
  if (!current) return ''
  if (current.attendanceStatus) return current.attendanceStatus
  if (current.timeIn && current.timeOut) return 'Complete'
  if (!current.timeIn && !current.timeOut) return 'Missing'
  return 'Incomplete'
})

const statusClass = computed(() => {
  const status = attendanceStatus.value.trim().toLowerCase()
  if (status === 'complete') return 'status-complete'
  if (status === 'late' || status === 'incomplete') return 'status-warning'
  if (status === 'undertime') return 'status-undertime'
  if (['missing', 'missing log', 'absent'].includes(status)) return 'status-missing'
  return 'status-default'
})

const sourceLabel = (value?: string) =>
  value ? value.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()) : '—'
</script>

<template>
  <section class="manual-details-page">
    <button type="button" class="back-link" @click="goBack">
      <ArrowLeft :size="15" />
      Back to Manual Time In/Out
    </button>

    <PageHeader
      title="Manual Time Entry Details"
      description="Review the manually recorded attendance, its computed late and undertime, and audit information."
    >
      <AppButton variant="secondary" :icon="RefreshCw" :disabled="loading" @click="loadEntry">
        Refresh
      </AppButton>
      <AppButton
        v-if="entry && entry.status !== 'Cancelled'"
        :icon="PencilLine"
        @click="goEdit"
      >
        Edit Entry
      </AppButton>
    </PageHeader>

    <div v-if="loading" class="page-state" role="status">
      <span class="loader" aria-hidden="true" />
      <strong>Loading manual attendance...</strong>
    </div>

    <div v-else-if="loadError" class="page-state error-state" role="alert">
      <strong>Unable to display manual attendance</strong>
      <p>{{ loadError }}</p>
      <AppButton variant="secondary" :icon="RefreshCw" @click="loadEntry">Try Again</AppButton>
    </div>

    <template v-else-if="entry">
      <!-- SUMMARY -->
      <article class="summary-card">
        <div class="summary-icon"><Clock3 :size="24" /></div>
        <div class="summary-copy">
          <span>{{ entry.entryNumber }}</span>
          <h2>{{ entry.employeeName }}</h2>
          <p>{{ formatDate(entry.attendanceDate) }}</p>
        </div>
        <span class="status-pill" :class="statusClass">{{ attendanceStatus }}</span>
      </article>

      <!-- ATTENDANCE TIMES -->
      <article class="detail-card full-width">
        <header>
          <span class="section-icon"><Timer :size="18" /></span>
          <div><h3>Attendance</h3><p>Recorded time compared with the scheduled shift.</p></div>
        </header>
        <div class="amount-grid">
          <div><span>Schedule</span><strong>{{ entry.schedule || 'Not recorded' }}</strong></div>
          <div>
            <span>Time In</span>
            <strong :class="{ muted: !entry.timeIn }">{{ formatTime(entry.timeIn) }}</strong>
          </div>
          <div>
            <span>Time Out</span>
            <strong :class="{ muted: !entry.timeOut }">{{ formatTime(entry.timeOut) }}</strong>
          </div>
          <div><span>Worked</span><strong>{{ formatMinutes(entry.workedMinutes) }}</strong></div>
          <div>
            <span>Late (chargeable)</span>
            <strong :class="{ warn: (entry.chargeableLateMinutes ?? 0) > 0 }">{{ formatMinutes(entry.chargeableLateMinutes) }}</strong>
            <small>Actual {{ formatMinutes(entry.rawLateMinutes) }} · Grace {{ formatMinutes(entry.gracePeriodMinutes) }}</small>
          </div>
          <div>
            <span>Undertime</span>
            <strong :class="{ warn: (entry.undertimeMinutes ?? 0) > 0 }">{{ formatMinutes(entry.undertimeMinutes) }}</strong>
          </div>
        </div>
      </article>

      <div class="details-grid">
        <!-- EMPLOYEE -->
        <article class="detail-card">
          <header>
            <span class="section-icon"><UserRound :size="18" /></span>
            <div><h3>Employee Information</h3><p>Employee this attendance belongs to.</p></div>
          </header>
          <dl>
            <div><dt>Employee</dt><dd>{{ entry.employeeName }}</dd></div>
            <div><dt>Employee ID</dt><dd>{{ entry.employeeNumber || '—' }}</dd></div>
            <div><dt>Department</dt><dd>{{ department }}</dd></div>
            <div><dt>Position</dt><dd>{{ position }}</dd></div>
          </dl>
          <footer class="card-actions">
            <AppButton variant="secondary" :icon="UserRound" @click="goEmployee">View Employee</AppButton>
          </footer>
        </article>

        <!-- AUDIT -->
        <article class="detail-card">
          <header>
            <span class="section-icon"><ShieldCheck :size="18" /></span>
            <div><h3>Audit Information</h3><p>How and when this attendance was recorded.</p></div>
          </header>
          <dl>
            <div><dt>Source</dt><dd>{{ sourceLabel(entry.source) }}</dd></div>
            <div><dt>Encoded By</dt><dd>{{ entry.encodedBy || '—' }}</dd></div>
            <div><dt>Encoded At</dt><dd>{{ formatDateTime(entry.encodedAt) }}</dd></div>
            <div><dt>Last Updated</dt><dd>{{ formatDateTime(entry.updatedAt) }}</dd></div>
            <div><dt>Validated By</dt><dd>{{ entry.validatedBy || 'Not validated' }}</dd></div>
            <div v-if="entry.validatedAt"><dt>Validated At</dt><dd>{{ formatDateTime(entry.validatedAt) }}</dd></div>
          </dl>
          <footer class="card-actions">
            <AppButton variant="secondary" :icon="CalendarDays" @click="goTimeLog">View Time Log</AppButton>
          </footer>
        </article>
      </div>

      <!-- REMARKS -->
      <article class="detail-card full-width">
        <header>
          <span class="section-icon"><FileText :size="18" /></span>
          <div><h3>Remarks</h3><p>Reason or notes recorded with this entry.</p></div>
        </header>
        <p class="remarks">{{ entry.remarks || entry.reason || 'No remarks recorded.' }}</p>

        <div v-if="entry.attachment" class="attachment">
          <Paperclip :size="15" />
          <div>
            <span>Attachment</span>
            <a v-if="entry.attachment.url" :href="entry.attachment.url" target="_blank" rel="noopener">{{ entry.attachment.name }}</a>
            <strong v-else>{{ entry.attachment.name }}</strong>
          </div>
        </div>

        <div v-if="entry.validationNotes" class="notes">
          <span>Validation Notes</span>
          <p>{{ entry.validationNotes }}</p>
        </div>
      </article>
    </template>
  </section>
</template>

<style scoped>
.manual-details-page { width: 100%; max-width: 1320px; min-width: 0; margin: 0 auto; }
.back-link {
  display: inline-flex; align-items: center; gap: 6px; margin-bottom: 14px; padding: 0;
  border: 0; background: transparent; color: var(--primary); font-size: 12px; font-weight: 600; cursor: pointer;
}
.page-state {
  display: flex; min-height: 300px; flex-direction: column; align-items: center; justify-content: center;
  gap: 10px; padding: 28px; border: 1px solid var(--border); border-radius: 12px;
  background: var(--bg-card); color: var(--text-secondary); text-align: center;
}
.page-state strong { color: var(--text-primary); font-size: 15px; }
.page-state p { max-width: 520px; margin: 0; color: var(--text-secondary); font-size: 12px; }
.error-state strong { color: var(--red, #ef4444); }
.loader { width: 22px; height: 22px; border: 2px solid var(--border); border-top-color: var(--primary); border-radius: 50%; animation: spin .75s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.summary-card, .detail-card { border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); box-shadow: var(--shadow); }
.summary-card { display: flex; align-items: center; gap: 14px; padding: 18px; margin-bottom: 14px; }
.summary-icon, .section-icon { display: grid; flex: 0 0 auto; place-items: center; background: var(--primary-soft); color: var(--primary); }
.summary-icon { width: 46px; height: 46px; border-radius: 11px; }
.summary-copy { min-width: 0; flex: 1; }
.summary-copy span { color: var(--text-muted); font-size: 11px; }
.summary-copy h2 { margin: 3px 0 0; color: var(--text-primary); font-size: 18px; }
.summary-copy p { margin: 4px 0 0; color: var(--text-secondary); font-size: 12px; }

.status-pill { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; }
.status-pill::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.status-complete { background: rgba(16, 185, 129, 0.13); color: #10b981; }
.status-warning { background: rgba(245, 158, 11, 0.13); color: #f59e0b; }
.status-undertime { background: rgba(249, 115, 22, 0.13); color: #fb923c; }
.status-missing { background: rgba(239, 68, 68, 0.13); color: #f87171; }
.status-default { background: var(--primary-soft); color: var(--primary); }

.details-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-bottom: 14px; }
.detail-card { display: flex; flex-direction: column; }
.detail-card.full-width { margin-bottom: 14px; }
.detail-card header { display: flex; align-items: center; gap: 11px; padding: 15px 17px; border-bottom: 1px solid var(--border-soft); }
.section-icon { width: 36px; height: 36px; border-radius: 9px; }
.detail-card h3 { margin: 0; color: var(--text-primary); font-size: 15px; }
.detail-card header p { margin: 3px 0 0; color: var(--text-muted); font-size: 11px; }
.detail-card dl { flex: 1; margin: 0; padding: 5px 17px; }
.detail-card dl > div { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 12px 0; border-bottom: 1px solid var(--border-soft); }
.detail-card dl > div:last-child { border-bottom: 0; }
.detail-card dt { color: var(--text-muted); font-size: 12px; }
.detail-card dd { margin: 0; color: var(--text-primary); font-size: 13px; font-weight: 600; text-align: right; }
.card-actions { display: flex; justify-content: flex-end; padding: 12px 17px; border-top: 1px solid var(--border-soft); }

.amount-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; padding: 17px; }
.amount-grid > div { padding: 14px; border: 1px solid var(--border-soft); border-radius: 9px; background: var(--bg-card-soft); }
.amount-grid span { display: block; color: var(--text-muted); font-size: 11px; }
.amount-grid strong { display: block; margin-top: 6px; color: var(--text-primary); font-size: 15px; font-variant-numeric: tabular-nums; }
.amount-grid strong.muted { color: var(--text-muted); font-weight: 400; }
.amount-grid strong.warn { color: #f59e0b; }
.amount-grid small { display: block; margin-top: 4px; color: var(--text-muted); font-size: 11px; }

.remarks { min-height: 72px; margin: 0; padding: 17px; color: var(--text-primary); font-size: 13px; line-height: 1.7; white-space: pre-wrap; }
.attachment, .notes { margin: 0 17px 17px; padding: 12px 14px; border: 1px solid var(--border-soft); border-radius: 9px; background: var(--bg-card-soft); }
.attachment { display: flex; align-items: center; gap: 10px; color: var(--primary); }
.attachment span, .notes span { display: block; color: var(--text-muted); font-size: 11px; }
.attachment strong, .attachment a { color: var(--text-primary); font-size: 13px; font-weight: 600; }
.attachment a { color: var(--primary); }
.notes p { margin: 4px 0 0; color: var(--text-primary); font-size: 13px; line-height: 1.6; }

@media (max-width: 900px) { .amount-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 650px) {
  .summary-card { align-items: flex-start; flex-wrap: wrap; }
  .summary-copy { min-width: calc(100% - 60px); }
  .details-grid, .amount-grid { grid-template-columns: 1fr; }
  .detail-card dl > div { align-items: flex-start; flex-direction: column; gap: 5px; }
  .detail-card dd { text-align: left; }
}
@media (prefers-reduced-motion: reduce) { .loader { animation: none; } }
</style>
