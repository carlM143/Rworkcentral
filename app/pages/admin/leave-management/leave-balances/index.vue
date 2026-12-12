
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ArrowLeft, Download, SlidersHorizontal, RefreshCw } from 'lucide-vue-next'

import LeaveBalanceStats from '~/components/admin/leave/balances/LeaveBalanceStats.vue'
import LeaveBalanceFilters from '~/components/admin/leave/balances/LeaveBalanceFilters.vue'
import LeaveBalanceTable from '~/components/admin/leave/balances/LeaveBalanceTable.vue'
import LeaveCreditAdjustModal from '~/components/admin/leave/balances/LeaveCreditAdjustModal.vue'
import { useLeaveBalances } from '~/composables/admin/leave-balances/useLeaveBalances'

definePageMeta({ layout: 'admin' })

const router = useRouter()
const route = useRoute()
const toast = useToast() as Record<string, (title: string, message?: string) => void>

const {
  balances,
  employeeBalances,
  loading,
  loadError,
  search,
  department,
  status,
  currentPage,
  filteredBalances,
  paginatedBalances,
  totalPages,
  showingFrom,
  showingTo,
  stats,
  departmentOptions,
  statusOptions,
  loadBalances,
  resetFilters,
} = useLeaveBalances()

onMounted(() => {
  console.log('[LeaveBalancesPage] Mounted:', route.fullPath)
  void loadBalances()
})

const handleBack = () => {
  router.push('/admin/leave-management')
}

// EXPORT: CSV (opens in Excel), one row per employee and leave type, following the current filters
const csvCell = (value: unknown) => {
  const text = value === null || value === undefined ? '' : String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const STATUS_LABEL: Record<string, string> = { healthy: 'Healthy', low: 'Low Balance', none: 'No Credits' }

const handleExport = () => {
  if (!filteredBalances.value.length) {
    toast.warning?.('Nothing to export', 'No employee matches the current filters.')
    return
  }

  const header = [
    'Employee ID', 'Employee', 'Department', 'Position', 'Employment Type', 'Leave Type',
    'Allocated', 'Used', 'Adjustments', 'Carry Over', 'Expired', 'Available', 'Balance Status',
  ]

  const rows = filteredBalances.value.flatMap(emp =>
    emp.records.map(r => [
      emp.emp_id, emp.employee, emp.department, emp.position, emp.employmentType,
      r.leave_type || `Policy #${r.leave_policy_id}`,
      r.allocated, r.deductions, r.adjustments, r.carry_over, r.expired, r.available,
      STATUS_LABEL[emp.status] ?? emp.status,
    ]),
  )

  const csv = [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `leave-balances-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)

  toast.success?.('Export ready', `${filteredBalances.value.length} employee(s) exported.`)
}

// ADJUST CREDITS: add or deduct credits for one employee and leave type
const showAdjust = ref(false)

const handleAdjustCredits = () => {
  if (!employeeBalances.value.length) {
    toast.warning?.('No leave balances yet', 'Load the balances first, then try again.')
    return
  }
  showAdjust.value = true
}

const handleAdjusted = () => {
  void loadBalances()
}
</script>

<template>
  <section class="leave-balance-page">
    <button type="button" class="back-button" @click="handleBack">
      <ArrowLeft :size="15" />
      Back to Leave Management
    </button>

    <PageHeader
      title="Leave Balances"
      description="Monitor employee leave allocations, used credits and remaining leave balances."
    >
      <div class="header-actions">
        <AppButton
          variant="secondary"
          :icon="RefreshCw"
          :disabled="loading"
          @click="loadBalances"
        >
          {{ loading ? 'Refreshing...' : 'Refresh' }}
        </AppButton>

        <AppButton
          variant="secondary"
          :icon="Download"
          :disabled="loading"
          @click="handleExport"
        >
          Export
        </AppButton>

        <AppButton
          :icon="SlidersHorizontal"
          :disabled="loading"
          @click="handleAdjustCredits"
        >
          Adjust Credits
        </AppButton>
      </div>
    </PageHeader>

    <!-- STATISTICS -->
    <LeaveBalanceStats :stats="stats" />

    <!-- FILTERS -->
    <LeaveBalanceFilters
      v-model:search="search"
      v-model:department="department"
      v-model:status="status"
      :departments="departmentOptions"
      :statuses="statusOptions"
      @reset="resetFilters"
    />

    <!-- LOADING -->
    <div v-if="loading" class="directory-message">
      <RefreshCw :size="15" class="loading-icon" />
      Loading employee leave balances...
    </div>

    <!-- ERROR -->
    <div
      v-if="loadError"
      class="directory-message error-message"
      role="alert"
    >
      <div>
        <strong>Unable to Load Leave Balances</strong>
        <p>{{ loadError }}</p>
      </div>

      <AppButton
        variant="secondary"
        size="sm"
        :disabled="loading"
        @click="loadBalances"
      >
        Retry
      </AppButton>
    </div>

    <!-- ADJUST CREDITS MODAL -->
    <LeaveCreditAdjustModal
      :open="showAdjust"
      :employees="employeeBalances"
      @close="showAdjust = false"
      @saved="handleAdjusted"
    />

    <!-- TABLE -->
    <LeaveBalanceTable
      :balances="paginatedBalances"
    />

    <!-- EMPTY DATA NOTICE -->
    <div
      v-if="!loading && !loadError && !balances.length"
      class="empty-notice"
    >
      No leave credit transactions recorded yet.
      Eligible employee credits will appear after allocation.
    </div>

    <!-- PAGINATION -->
    <div class="table-footer">
      <p>
        Showing
        <strong>{{ showingFrom }}–{{ showingTo }}</strong>
        of
        <strong>{{ filteredBalances.length }}</strong>
        employee leave balances
      </p>

      <AppPagination
        v-model="currentPage"
        :total-pages="totalPages"
      />
    </div>
  </section>
</template>

<style scoped>
.leave-balance-page{width:100%;max-width:1660px;margin:0 auto}
.back-button{display:inline-flex;align-items:center;gap:6px;margin-bottom:10px;padding:0;border:0;background:transparent;color:var(--primary);font-size:10px;font-weight:600;cursor:pointer}
.back-button:hover{color:var(--primary-dark)}
.header-actions{display:flex;align-items:center;gap:8px}
.table-footer{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:13px 3px 0}
.table-footer p{margin:0;color:var(--text-muted);font-size:10px}
.table-footer strong{color:var(--text-primary);font-weight:650}
.directory-message{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;min-height:60px;padding:14px;border:1px solid var(--border);border-radius:9px;background:var(--bg-card);color:var(--text-secondary);font-size:11px}
.error-message{border-color:var(--red)}
.error-message strong{color:var(--red)}
.error-message p{margin:5px 0 0;color:var(--text-muted);font-size:10px}
.loading-icon{animation:spin 1s linear infinite}
.empty-notice{padding:12px 3px;color:var(--text-muted);font-size:11px}
@keyframes spin{to{transform:rotate(360deg)}}
@media(max-width:650px){
  .header-actions{width:100%;align-items:stretch;flex-direction:column}
  .table-footer{align-items:flex-start;flex-direction:column}
  .directory-message{align-items:flex-start;flex-direction:column}
}
</style>
