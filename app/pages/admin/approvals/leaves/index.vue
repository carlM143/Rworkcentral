<script setup lang="ts">
import { Check, Download, Plus, RefreshCw, UserCheck, X } from 'lucide-vue-next'
import LeaveApprovalStats from '~/components/admin/approvals/leaves/LeaveApprovalStats.vue'
import LeaveApprovalFilters from '~/components/admin/approvals/leaves/LeaveApprovalFilters.vue'
import LeaveApprovalTable from '~/components/admin/approvals/leaves/LeaveApprovalTable.vue'
import { useLeaveApprovals } from '~/composables/admin/approvals/useLeaveApprovals'
import { useLeaveApprovalApi } from '~/composables/admin/approvals/useLeaveApprovalApi'
import type { LeaveApproval } from '~/types/leaveApproval'

definePageMeta({ layout: 'admin' })

const router = useRouter()
const { can } = useAuth()
const {
  requests, search, statusFilter, department, dateFrom, dateTo,
  currentPage, stats, paginatedRequests, filteredRequests,
  totalPages, showingFrom, showingTo,
  loading, loadError, departmentOptions,
  exportRecords, loadRequests, resetFilters, approving, handleRevert,
} = useLeaveApprovals()

// =====================================================
// DEPARTMENT APPROVAL (Settings › Approval Workflow)
// Requests where it is the signed-in user's turn to approve.
// =====================================================

interface MyApproval { level: number, rule: 'any' | 'all', status: string, can_act: boolean }
type WithMyApproval = LeaveApproval & { my_approval?: MyApproval | null }

const leaveApi = useLeaveApprovalApi()
const toast = useToast()
const deptBusy = ref<number | null>(null)

const myQueue = computed(() =>
  (requests.value as WithMyApproval[]).filter(r => r.my_approval?.can_act),
)

const apiMessage = (err: unknown, fallback: string) => {
  const e = err as { data?: { message?: string, errors?: Record<string, string[]> } }
  return Object.values(e?.data?.errors ?? {})[0]?.[0] ?? e?.data?.message ?? fallback
}

const dates = (r: LeaveApproval) => {
  const list = ((r as unknown as { dates?: { leave_date: string }[] }).dates ?? []).map(d => d.leave_date).filter(Boolean).sort()
  if (!list.length) return '—'
  const fmt = (v: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${v}T00:00:00`))
  return list.length === 1 ? fmt(list[0]!) : `${fmt(list[0]!)} – ${fmt(list[list.length - 1]!)}`
}

const approveDept = async (r: WithMyApproval) => {
  if (!window.confirm(`Approve ${(r as any).employee?.name ?? 'this employee'}'s leave as Level ${r.my_approval?.level} approver?`)) return
  deptBusy.value = r.id
  try {
    const res = await leaveApi.approveAsDepartment(r.id)
    toast.success('Leave approved', res.message)
    await loadRequests()
  } catch (err) {
    toast.error('Unable to approve', apiMessage(err, 'Unable to approve this request.'))
  } finally {
    deptBusy.value = null
  }
}

const rejectDept = async (r: WithMyApproval) => {
  const reason = window.prompt('Reason for rejecting this leave request:')
  if (reason === null) return
  if (!reason.trim()) {
    toast.error('Reason required', 'Enter the reason for rejecting.')
    return
  }
  deptBusy.value = r.id
  try {
    const res = await leaveApi.rejectAsDepartment(r.id, reason.trim())
    toast.success('Leave rejected', res.message)
    await loadRequests()
  } catch (err) {
    toast.error('Unable to reject', apiMessage(err, 'Unable to reject this request.'))
  } finally {
    deptBusy.value = null
  }
}

const exportOpen = ref(false)
const handleFileRequest = () => {
  void router.push('/admin/approvals/leaves/create-leave')
}

const handleReview = (request: LeaveApproval) => {
  void router.push({
    path: '/admin/approvals/leaves/show',
    query: { id: String(request.id) },
  })
}

const handleUndo = async (item: LeaveApproval) => {
  if (!window.confirm('Undo this leave decision? Paid leave credits will be restored to the original credit cycle.')) return
  await handleRevert(item)
}

onMounted(() => { void loadRequests() })
</script>

<template>
  <section class="leave-approvals-page">
    <PageHeader
      title="Leave Approvals"
      description="Review employee leave applications, payment classifications and approval status."
    >
      <div class="header-actions">
        <AppButton v-if="can('approvals', 'leaves.approve')" :icon="Plus" @click="handleFileRequest">File Request</AppButton>
        <AppButton variant="secondary" :icon="Download" @click="exportOpen = true">Export</AppButton>
        <AppButton variant="secondary" :icon="RefreshCw" :disabled="loading" @click="loadRequests">
          {{ loading ? 'Refreshing...' : 'Refresh' }}
        </AppButton>
      </div>
    </PageHeader>

    <!-- DEPARTMENT APPROVER: requests waiting for the signed-in user -->
    <section v-if="myQueue.length" class="my-queue" aria-labelledby="my-queue-title">
      <header>
        <span class="mq-icon"><UserCheck :size="17" /></span>
        <div>
          <h2 id="my-queue-title">Waiting for your approval</h2>
          <p>You are a department approver for these requests. After your level, they go to the next level or to HR.</p>
        </div>
        <span class="mq-count">{{ myQueue.length }}</span>
      </header>
      <ul>
        <li v-for="r in myQueue" :key="r.id">
          <div class="mq-text">
            <strong>{{ (r as any).employee?.name }} · {{ (r as any).leave_type }}</strong>
            <small>{{ (r as any).request_no }} · {{ dates(r) }} · Level {{ r.my_approval?.level }}{{ r.my_approval?.rule === 'any' ? ' (any one approver)' : ' (all approvers)' }}</small>
            <small v-if="(r as any).reason" class="mq-reason">“{{ (r as any).reason }}”</small>
          </div>
          <div class="mq-actions">
            <AppButton variant="secondary" size="sm" :icon="X" :disabled="deptBusy === r.id" @click="rejectDept(r)">Reject</AppButton>
            <AppButton size="sm" :icon="Check" :disabled="deptBusy === r.id" @click="approveDept(r)">
              {{ deptBusy === r.id ? 'Saving...' : 'Approve' }}
            </AppButton>
          </div>
        </li>
      </ul>
    </section>

    <LeaveApprovalStats :stats="stats" />

    <LeaveApprovalFilters
      v-model:search="search"
      v-model:status="statusFilter"
      v-model:department="department"
      v-model:date-from="dateFrom"
      v-model:date-to="dateTo"
      :departments="departmentOptions"
      @reset="resetFilters"
    />

    <div v-if="loading" class="directory-message" role="status">
      <RefreshCw :size="15" class="loading-icon" />
      {{ requests.length ? 'Refreshing leave requests...' : 'Loading employee leave requests...' }}
    </div>

    <div v-if="loadError" class="directory-message error-message" role="alert">
      <div><strong>Leave Requests Could Not Be Loaded</strong><p>{{ loadError }}</p></div>
      <AppButton variant="secondary" size="sm" :disabled="loading" @click="loadRequests">Retry</AppButton>
    </div>

    <LeaveApprovalTable
      :requests="paginatedRequests"
      :status-filter="statusFilter"
      :approving="approving"
      @review="handleReview"
      @revert="handleUndo"
    />

    <div class="table-footer">
      <p>Showing <strong>{{ showingFrom }}–{{ showingTo }}</strong> of <strong>{{ filteredRequests.length }}</strong> requests</p>
      <AppPagination v-model="currentPage" :total-pages="totalPages" />
    </div>

    <!-- Preview is now a dedicated page: /admin/approvals/leaves/show?id=123 -->
    <PayrollExportDialog
      :open="exportOpen"
      title="Leave Approvals"
      :records="exportRecords"
      :sample="false"
      :date-from="dateFrom"
      :date-to="dateTo"
      :filters="{ Search: search, Status: statusFilter, Department: department }"
      @close="exportOpen = false"
    />

  </section>
</template>

<style scoped>
.leave-approvals-page { width: 100%; max-width: 1660px; margin: 0 auto; }
.header-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.table-footer { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 13px 3px 0; }
.table-footer p { margin: 0; color: var(--text-muted); font-size: 12px; }
.table-footer strong { color: var(--text-primary); font-weight: 650; }
.directory-message { display: flex; align-items: center; justify-content: center; gap: 9px; min-height: 65px; margin-bottom: 14px; padding: 15px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-card); color: var(--text-secondary); font-size: 12px; }
.loading-icon { color: var(--primary); animation: spin 1s linear infinite; }
.error-message { justify-content: space-between; border-color: var(--red); }
.error-message strong { color: var(--red); font-size: 12px; }
.error-message p { margin: 5px 0 0; color: var(--text-muted); font-size: 12px; }
@keyframes spin { to { transform: rotate(360deg); } }

/* Department approver queue */
.my-queue { margin-bottom: 14px; padding: 14px 16px; border: 1px solid color-mix(in srgb, var(--primary) 45%, var(--border)); border-radius: 12px; background: color-mix(in srgb, var(--primary) 7%, var(--bg-card)); }
.my-queue header { display: flex; align-items: flex-start; gap: 10px; }
.my-queue h2 { margin: 0; color: var(--text-primary); font-size: 15px; }
.my-queue header p { margin: 3px 0 0; color: var(--text-secondary); font-size: 12px; }
.my-queue header > div { flex: 1; }
.mq-icon { display: grid; width: 34px; height: 34px; flex-shrink: 0; place-items: center; border-radius: 9px; background: var(--primary-soft); color: var(--primary); }
.mq-count { display: grid; min-width: 28px; height: 28px; padding: 0 8px; place-items: center; border-radius: 999px; background: var(--primary); color: #fff; font-size: 12px; font-weight: 700; }
.my-queue ul { display: grid; gap: 8px; margin: 12px 0 0; padding: 0; list-style: none; }
.my-queue li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 13px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-card); }
.mq-text { display: grid; gap: 2px; min-width: 0; }
.mq-text strong { color: var(--text-primary); font-size: 13px; }
.mq-text small { color: var(--text-muted); font-size: 12px; }
.mq-reason { font-style: italic; }
.mq-actions { display: flex; gap: 8px; }
@media (max-width: 650px) { .table-footer, .error-message { align-items: flex-start; flex-direction: column; } }
@media (prefers-reduced-motion: reduce) { .loading-icon { animation: none; } }
</style>

