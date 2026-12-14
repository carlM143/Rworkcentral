<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  Ban, CheckCircle2, ClipboardList, Clock, Download, FileText, History,
  RefreshCw, RotateCcw,
} from 'lucide-vue-next'
import PageHeader from '~/components/shared/PageHeader.vue'
import StatCard from '~/components/shared/StatCard.vue'
import BaseDataTable from '~/components/shared-table/BaseDataTable.vue'
import BaseTableFooter from '~/components/shared-table/BaseTableFooter.vue'
import WfhActionMenu from '~/components/admin/wfh/WfhActionMenu.vue'
import WfhFilters from '~/components/admin/wfh/WfhFilters.vue'
import WfhStatusPill from '~/components/admin/wfh/WfhStatusPill.vue'
import WfhDocumentModal from '~/components/admin/wfh/WfhDocumentModal.vue'
import WfhDeleteConfirmModal from '~/components/admin/wfh/WfhDeleteConfirmModal.vue'
import {
  useWfhDocumentApi, wfhErrorMessage,
  type WfhDocumentRecord,
} from '~/composables/admin/wfh/useWfhDocumentApi'
import {
  useWfhPagination, wfhDownloadCsv, wfhPeriodText,
  type WfhMenuItem,
} from '~/composables/admin/wfh/useWfhFormat'

// Success messages show as a toast, like the other modules.
const { success: toastSuccess } = useToast()


type DocMode = 'days' | 'upload' | 'request' | 'history'

const STATUS_LABELS: Record<string, string> = {
  for_review: 'For Review',
  returned: 'Returned',
  incomplete: 'Incomplete',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

const api = useWfhDocumentApi()

// =====================================================
// DATA
// =====================================================

const records = ref<WfhDocumentRecord[]>([])
const loading = ref(false)
const loadError = ref('')
const flash = ref('')

const load = async () => {
  loading.value = true
  loadError.value = ''
  try {
    const response = await api.list()
    records.value = response.data
  } catch (error) {
    loadError.value = wfhErrorMessage(error, 'Unable to load WFH documents. Check that the API is running.')
  } finally {
    loading.value = false
  }
}

onMounted(load)

// =====================================================
// FILTERS + PAGINATION
// =====================================================

const search = ref('')
const department = ref('All')
const status = ref('All')

const departments = computed(() =>
  [...new Set(records.value.map(r => r.employee.department).filter((d): d is string => Boolean(d)))])

const statusOptions = Object.entries(STATUS_LABELS) as [string, string][]

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return records.value.filter(r =>
    [r.request_no, r.employee.name, r.employee.emp_id, r.employee.department, r.reason]
      .join(' ').toLowerCase().includes(q)
    && (status.value === 'All' || r.document_status === status.value)
    && (department.value === 'All' || r.employee.department === department.value))
})

const { page, totalItems, totalPages, showingFrom, showingTo, pageRows } = useWfhPagination(() => filtered.value, 8)

watch([search, department, status], () => {
  page.value = 1
})

const sum = (pick: (r: WfhDocumentRecord) => number) => records.value.reduce((n, r) => n + pick(r), 0)

const stats = computed(() => [
  { label: 'Awaiting Supervisor', value: sum(r => r.status === 'approved' ? (r.counts.awaiting_supervisor ?? 0) : 0), description: 'Pending Supervisor "Noted by"', icon: Clock, tone: 'orange' as const },
  { label: 'Ready for HR Final', value: sum(r => r.status === 'approved' ? (r.counts.awaiting_hr ?? 0) : 0), description: 'Noted by Supervisor, ready to post', icon: ClipboardList, tone: 'blue' as const },
  { label: 'Verified & Posted', value: sum(r => r.status === 'approved' ? r.counts.accepted : 0), description: 'Days posted to Time Logs', icon: CheckCircle2, tone: 'green' as const },
  { label: 'Returned / Voided', value: sum(r => r.status === 'approved' ? (r.counts.returned + (r.counts.voided ?? 0)) : 0), description: 'Returned or missed 6:30 PM cutoff', icon: RotateCcw, tone: 'red' as const },
])

const approvalStageOf = (d: WfhDocumentRecord): { status: string, label: string } => {
  if (d.status === 'cancelled') return { status: 'cancelled', label: 'Cancelled' }
  const awaitingSup = d.counts.awaiting_supervisor ?? 0
  const awaitingHr = d.counts.awaiting_hr ?? 0
  if (awaitingSup > 0) return { status: 'for_review', label: `Awaiting Supervisor (${awaitingSup})` }
  if (awaitingHr > 0) return { status: 'for_review', label: `Ready for HR (${awaitingHr})` }
  if (d.counts.returned > 0) return { status: 'returned', label: `Returned (${d.counts.returned})` }
  if (d.counts.expected > 0 && d.counts.accepted === d.counts.expected) return { status: 'completed', label: 'Verified & Posted' }
  if ((d.counts.voided ?? 0) > 0 && d.counts.accepted === 0) return { status: 'cancelled', label: `Voided (${d.counts.voided})` }
  return { status: 'incomplete', label: 'Not Submitted' }
}

// =====================================================
// ROW ACTIONS
// =====================================================

const menuItems = (record: WfhDocumentRecord): WfhMenuItem[] => [
  { key: 'days', label: 'Review Daily Activity Logs', icon: ClipboardList },
  { key: 'request', label: 'View Request', icon: FileText },
  { key: 'history', label: 'View History', icon: History, dividerBefore: true },
  ...(record.status === 'approved' ? [{ key: 'cancel', label: 'Cancel WFH', icon: Ban, danger: true, dividerBefore: true }] : []),
]

const modalRecord = ref<WfhDocumentRecord | null>(null)
const modalMode = ref<DocMode>('days')
const cancelRecord = ref<WfhDocumentRecord | null>(null)
const cancelBusy = ref(false)
const cancelError = ref('')

const open = (record: WfhDocumentRecord, mode: string) => {
  if (mode === 'cancel') {
    cancelRecord.value = record
    cancelError.value = ''
    return
  }
  modalMode.value = mode as DocMode
  modalRecord.value = record
}

const handleCancelConfirm = async (id: number) => {
  cancelBusy.value = true
  cancelError.value = ''
  try {
    const res = await api.cancel(id)
    const index = records.value.findIndex(r => r.id === id)
    if (index >= 0) records.value[index] = res.data
    status.value = 'cancelled'
    toastSuccess('WFH request cancelled', res?.message || 'The request was cancelled.')
    cancelRecord.value = null
  } catch (error: unknown) {
    cancelError.value = wfhErrorMessage(error, 'Failed to cancel WFH request.')
  } finally {
    cancelBusy.value = false
  }
}

const onUpdated = (record: WfhDocumentRecord, message?: string) => {
  const index = records.value.findIndex(r => r.id === record.id)
  if (index >= 0) records.value[index] = record
  if (message) toastSuccess('WFH request updated', message)
}

const exportCsv = () => {
  wfhDownloadCsv('wfh-document-review.csv', [
    ['Request No.', 'Employee No.', 'Employee', 'Department', 'From', 'To', 'Scheduled Days', 'Accepted', 'For Review', 'Returned', 'Attachments', 'Document Status'],
    ...filtered.value.map(d => [
      d.request_no, d.employee.emp_id, d.employee.name, d.employee.department, d.start_date, d.end_date,
      d.counts.expected, d.counts.accepted, d.counts.submitted, d.counts.returned, d.counts.attachments,
      STATUS_LABELS[d.document_status],
    ]),
  ])
}
</script>

<template>
  <section class="wfh-page">
    <PageHeader
      title="WFH Activity Log Review"
      description="Review daily WFH Activity Logs (APS.HRA.FL.079) through Supervisor verification and HR final attendance posting."
    >
      <button type="button" class="btn ghost" :disabled="loading" @click="load"><RefreshCw :size="15" /> Refresh</button>
      <button type="button" class="btn ghost" :disabled="!filtered.length" @click="exportCsv"><Download :size="15" /> Export</button>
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


    <WfhFilters
      v-model:search="search"
      v-model:department="department"
      v-model:status="status"
      :departments="departments"
      :status-options="statusOptions"
    />

    <BaseDataTable
      title="Activity Log Approvals"
      description="Review submitted WFH tasks, edit or add tasks before approval, monitor completed progress & proofs, and post verified days to attendance."
      :has-rows="pageRows.length > 0"
      :loading="loading"
      :empty-title="records.length ? 'No activity logs match your filters' : 'No approved WFH requests yet'"
      :empty-description="records.length ? 'Try adjusting your filters.' : 'Approve a WFH request first to start daily activity log review.'"
    >
      <template #headers>
        <th>Request / Employee</th>
        <th>Department</th>
        <th>WFH Period</th>
        <th>Activity Logs</th>
        <th>Approval Stage</th>
        <th class="text-right">Actions</th>
      </template>

      <template #rows>
        <tr v-for="d in pageRows" :key="d.id">
          <td>
            <span class="request-no">{{ d.request_no }}</span>
            <strong class="person">{{ d.employee.name }}</strong>
            <small class="emp-id">{{ d.employee.emp_id }}</small>
          </td>
          <td>{{ d.employee.department || '—' }}</td>
          <td>{{ wfhPeriodText(d.start_date, d.end_date) }}</td>
          <td>
            <button type="button" class="text-action" @click="open(d, 'days')">
              <ClipboardList :size="13" />
              {{ d.counts.accepted }} / {{ d.counts.expected }} verified
              <template v-if="(d.counts.entries ?? 0) > 0"> · {{ d.counts.entries }} task(s)</template>
            </button>
          </td>
          <td>
            <WfhStatusPill
              :status="approvalStageOf(d).status"
              :label="approvalStageOf(d).label"
            />
          </td>
          <td class="text-right">
            <div style="display:inline-flex;align-items:center;gap:0.4rem;">
              <button
                type="button"
                class="btn ghost"
                style="padding:0.32rem 0.65rem;font-size:0.76rem;"
                @click="open(d, 'days')"
              >
                <ClipboardList :size="13" /> Review
              </button>
              <WfhActionMenu
                :items="menuItems(d)"
                :label="`Actions for ${d.request_no}`"
                @select="key => open(d, key)"
              />
            </div>
          </td>
        </tr>
      </template>

      <template v-if="loadError" #empty>
        <strong>Unable to load WFH activity logs</strong>
        <span>{{ loadError }}</span>
        <button type="button" class="btn ghost" @click="load">Try again</button>
      </template>
    </BaseDataTable>

    <BaseTableFooter
      v-model="page"
      :showing-from="showingFrom"
      :showing-to="showingTo"
      :total-items="totalItems"
      :total-pages="totalPages"
      item-label="requests"
    />

    <WfhDocumentModal
      v-if="modalRecord"
      :key="`${modalRecord.id}-${modalMode}`"
      :record="modalRecord"
      :initial-mode="modalMode"
      @close="modalRecord = null"
      @updated="onUpdated"
      @cancel="d => { modalRecord = null; cancelRecord = d; }"
    />

    <WfhDeleteConfirmModal
      v-if="cancelRecord"
      :record="cancelRecord"
      :busy="cancelBusy"
      :error-message="cancelError"
      mode="cancel"
      @close="cancelRecord = null"
      @confirm="handleCancelConfirm"
    />
  </section>
</template>

<style scoped src="../../../assets/css/wfh-panel.css"></style>
