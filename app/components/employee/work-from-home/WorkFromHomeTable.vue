<!-- Employee WFH requests: shared EmployeeRequestTable on desktop, cards on mobile. -->
<script setup lang="ts">
import { CheckCircle2, Clock, FileText } from 'lucide-vue-next'
import EmployeeRequestTable from '~/components/shared-table/employee-table/EmployeeRequestTable.vue'
import type { WfhRequest } from '~/types/employee/work-from-home/workFromHome'

const props = withDefaults(defineProps<{
  records: WfhRequest[]
  loading?: boolean
  pageSize?: number
}>(), {
  loading: false,
  pageSize: 8,
})

const emit = defineEmits<{
  open: [record: WfhRequest]
  /** Pending requests only. */
  edit: [record: WfhRequest]
}>()

const columns = [
  { key: 'request_no', label: 'Request' },
  { key: 'dates', label: 'Dates' },
  { key: 'days', label: 'Days' },
  { key: 'supervisor', label: 'Supervisor', hideOnMobile: true },
  { key: 'status', label: 'WFH Status' },
  { key: 'activity_log', label: 'Activity Log Status', hideOnMobile: true },
  { key: 'actions', label: '', hideOnMobile: true },
]

const formatDate = (value?: string | null) => {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T12:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

const formatPeriod = (start?: string, end?: string) => {
  if (!start && !end) return '—'
  if (!end || start === end) return formatDate(start)
  return `${formatDate(start)} – ${formatDate(end)}`
}

const dayLabel = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`

const activityLogState = (record: WfhRequest): { label: string, tone: string, actionLabel: string } => {
  if (record.status !== 'approved') {
    return { label: '—', tone: 'neutral', actionLabel: 'Details' }
  }

  const days = record.days ?? []
  const expected = record.counts?.expected ?? days.length
  const accepted = record.counts?.accepted ?? days.filter(d => d.status === 'accepted').length
  const returned = record.counts?.returned ?? days.filter(d => d.status === 'returned').length
  const voided = record.counts?.voided ?? days.filter(d => d.status === 'voided').length
  const hasSupApproved = days.some(d => d.status === 'submitted' && d.supervisor_status === 'approved')
  const hasSubmitted = days.some(d => d.status === 'submitted')
  const hasDraft = days.some(d => d.status === 'draft')

  const allTaskEntries = days.flatMap(d => (d.entries ?? []).filter(e => e.task_description?.trim()))
  const completedTaskEntries = allTaskEntries.filter(e => e.remarks_output?.trim() && e.progress_proof)

  if (expected > 0 && accepted === expected) {
    if (allTaskEntries.length > 0 && completedTaskEntries.length < allTaskEntries.length) {
      return {
        label: `Verified · Submit Progress & Proof (${completedTaskEntries.length}/${allTaskEntries.length})`,
        tone: 'approved-tasks',
        actionLabel: 'Submit Progress & Proof',
      }
    }
    return { label: `Verified & Completed (${accepted}/${expected})`, tone: 'complete', actionLabel: 'View Activity Log' }
  }
  if (hasSupApproved) {
    return {
      label: `Tasks Approved · Submit Progress (${completedTaskEntries.length}/${allTaskEntries.length})`,
      tone: 'approved-tasks',
      actionLabel: 'Submit Progress & Proof',
    }
  }
  if (returned > 0) {
    return { label: `Returned (${returned})`, tone: 'returned', actionLabel: 'Revise Activity Log' }
  }
  if (hasSubmitted) {
    return { label: 'For Approval', tone: 'pending', actionLabel: 'View Activity Log' }
  }
  if (voided > 0 && accepted === 0) {
    return { label: `Voided (${voided})`, tone: 'voided', actionLabel: 'View Details' }
  }
  if (hasDraft) {
    return { label: 'Draft Saved', tone: 'draft', actionLabel: 'Fill Out Activity Log' }
  }
  return { label: 'Not Submitted', tone: 'neutral', actionLabel: 'Fill Out Activity Log' }
}

// Shared table rows carry the record itself so slots can read every field
const rows = computed(() => props.records.map(record => ({ id: record.id, record })))
const recordOf = (row: Record<string, unknown>) => row.record as WfhRequest

const onRowClick = (row: Record<string, unknown>) => emit('open', recordOf(row))
</script>

<template>
  <EmployeeRequestTable
    class="desktop-request-table"
    :columns="columns"
    :rows="rows"
    :page-size="pageSize"
    :loading="loading"
    empty-message="No work-from-home requests yet."
    mobile-hint="Tap a request to fill out or track your Daily Activity Log."
    @row-click="onRowClick"
  >
    <template #cell-request_no="{ row }">
      <strong>{{ recordOf(row).request_no }}</strong>
    </template>

    <template #cell-dates="{ row }">
      {{ formatPeriod(recordOf(row).start_date, recordOf(row).end_date) }}
    </template>

    <template #cell-days="{ row }">
      {{ dayLabel(recordOf(row).number_of_days) }}
    </template>

    <template #cell-supervisor="{ row }">
      {{ recordOf(row).supervisor_name }}
    </template>

    <template #cell-status="{ row }">
      <span class="status" :class="recordOf(row).status">{{ recordOf(row).status }}</span>
    </template>

    <template #cell-activity_log="{ row }">
      <span
        v-if="recordOf(row).status === 'approved'"
        class="pow-summary-badge"
        :class="activityLogState(recordOf(row)).tone"
      >
        <CheckCircle2 v-if="activityLogState(recordOf(row)).tone === 'complete' || activityLogState(recordOf(row)).tone === 'approved-tasks'" :size="12" />
        <Clock v-else-if="activityLogState(recordOf(row)).tone === 'pending'" :size="12" />
        <FileText v-else :size="12" />
        {{ activityLogState(recordOf(row)).label }}
      </span>
      <span v-else class="muted">—</span>
    </template>

    <template #cell-actions="{ row }">
      <div class="row-actions">
        <button type="button" class="details-btn" @click.stop="emit('open', recordOf(row))">
          {{ activityLogState(recordOf(row)).actionLabel }}
        </button>
        <button
          v-if="recordOf(row).status.toLowerCase() === 'pending'"
          type="button"
          class="details-btn"
          @click.stop="emit('edit', recordOf(row))"
        >
          Edit
        </button>
      </div>
    </template>
  </EmployeeRequestTable>

  <!-- Mobile: cards instead of the table -->
  <div class="mobile-requests">
    <p v-if="loading" class="mobile-empty" role="status">Loading requests…</p>
    <p v-else-if="!records.length" class="mobile-empty">No work-from-home requests yet.</p>
    <button
      v-for="record in loading ? [] : records"
      :key="record.id"
      type="button"
      class="request-card"
      :aria-label="`View ${record.request_no} details`"
      @click="emit('open', record)"
    >
      <span class="request-card-header">
        <strong>{{ record.request_no }}</strong>
        <span class="status" :class="record.status">{{ record.status }}</span>
      </span>
      <span class="request-card-dates">{{ formatPeriod(record.start_date, record.end_date) }}</span>
      <span class="request-card-meta">
        {{ dayLabel(record.number_of_days) }} · {{ record.supervisor_name }}
        <template v-if="record.status === 'approved'">
          · Activity Log: {{ activityLogState(record).label }}
        </template>
      </span>
      <span class="request-card-link">
        {{ activityLogState(record).actionLabel }} →
      </span>
    </button>
  </div>
</template>

<style scoped>
/* Slot content renders in this component's scope, so these styles apply inside the shared table. */
.status { display: inline-block; text-transform: capitalize; border-radius: 6px; padding: 4px 9px; font-size: 11px; font-weight: 600; background: #eab30822; color: #d18b00; }
.status.approved { background: #22c55e22; color: #16a34a; }
.status.rejected { background: #ef444422; color: #ef4444; }

.pow-summary-badge { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 700; background: rgba(148, 163, 184, 0.14); color: #94a3b8; }
.pow-summary-badge.pending { background: rgba(245, 158, 11, 0.14); color: #f59e0b; }
.pow-summary-badge.approved-tasks { background: rgba(59, 130, 246, 0.16); color: #60a5fa; }
.pow-summary-badge.complete { background: rgba(16, 185, 129, 0.14); color: #10b981; }
.pow-summary-badge.returned { background: rgba(249, 115, 22, 0.16); color: #fb923c; }
.pow-summary-badge.voided { background: rgba(239, 68, 68, 0.14); color: #f87171; }
.pow-summary-badge.draft { background: rgba(168, 85, 247, 0.14); color: #c084fc; }
.muted { color: var(--text-muted); }

.row-actions { display: flex; gap: 6px; }
.details-btn { padding: 7px 11px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card); color: var(--text-primary); font: inherit; font-size: 11px; font-weight: 600; white-space: nowrap; cursor: pointer; }
.details-btn:hover { border-color: var(--primary); color: var(--primary); }

.mobile-requests { display: none; }

@media (max-width: 720px) {
  .desktop-request-table { display: none; }
  .mobile-requests { display: flex; flex-direction: column; gap: 10px; }
  .mobile-empty { padding: 20px; text-align: center; color: var(--text-muted); font-size: 13px; }
  .request-card {
    display: flex;
    flex-direction: column;
    gap: 5px;
    text-align: left;
    padding: 13px 14px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--bg-card);
    color: var(--text-primary);
    cursor: pointer;
  }
  .request-card-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .request-card-dates { font-size: 13px; font-weight: 600; }
  .request-card-meta { font-size: 12px; color: var(--text-muted); }
  .request-card-link { font-size: 12px; font-weight: 600; color: var(--primary); margin-top: 2px; }
}
</style>
