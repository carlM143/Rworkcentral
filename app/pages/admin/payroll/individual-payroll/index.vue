<script setup lang="ts">
import {
  Banknote,
  CheckCircle,
  Clock3,
  FileText,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-vue-next'
import PayslipDocument from '~/components/admin/payroll/payslip/PayslipDocument.vue'
import IndividualPayrollTable from '~/components/admin/payroll/individual-payroll/IndividualPayrollTable.vue'
import type { Payslip } from '~/types/payroll/payslip/payslip'
import BaseTableFooter from '~/components/shared-table/BaseTableFooter.vue'
import type {
  IndividualPayrollPageMeta,
  IndividualPayrollRecord,
} from '~/types/payroll/individual-payroll/individualPayroll'
import { useIndividualPayroll } from '~/composables/admin/payroll/individual-payroll/useIndividualPayroll'
import { usePayslip } from '~/composables/admin/payroll/payslip/usePayslip'
import { usePayrollPeriod } from '~/composables/admin/payroll/payroll-periods/usePayrollPeriod'

const route = useRoute()
const router = useRouter()
const toast = useToast()
const { can } = useAuth()

// Roles & Permissions › Payroll › Individual Payroll
const canCreate = computed(() => can('payroll', 'individual_payroll.create'))
// Deleting drafts comes with Create (it undoes a generate); printing comes with View
const canDelete = canCreate
const canSend = computed(() => can('payroll', 'payslip_sending.send'))

const api = useIndividualPayroll()
const payslipApi = usePayslip()
const periodApi = usePayrollPeriod()

const { loading, deleting } = api
// Top-level ref so the template unwraps it (periodApi.periods stays a Ref inside an object)
const { periods } = periodApi

const result = ref<IndividualPayrollRecord[]>([])
const meta = ref<IndividualPayrollPageMeta | null>(null)
const selected = ref<Payslip | null>(null)
const errorMessage = ref('')

const periodId = ref<number | null>(route.query.period ? Number(route.query.period) : null)
const search = ref('')
const page = ref(1)
const perPage = 10

// Generating happens on its own page (generate.vue)
const openGenerate = () =>
  navigateTo({ path: '/admin/payroll/individual-payroll/generate', query: periodId.value ? { period: String(periodId.value) } : {} })

const money = (value: number | null | undefined) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(value ?? 0))

const shortDate = (value?: string | null) => {
  if (!value) return '—'
  const d = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(d.getTime())
    ? value
    : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d)
}

const load = async () => {
  errorMessage.value = ''

  if (!periodId.value) {
    result.value = []
    meta.value = null
    return
  }

  try {
    const response = await api.getIndividualPayrolls(periodId.value, {
      page: page.value,
      per_page: perPage,
      search: search.value.trim(),
    })
    // API: data = { rows, meta }
    result.value = response.data?.rows ?? []
    meta.value = response.data?.meta ?? null
  } catch (err) {
    errorMessage.value = payslipApi.getErrorMessage(err)
  }
}

const openPayslip = async (row: IndividualPayrollRecord) => {
  if (row.status !== 'finalized') return
  errorMessage.value = ''

  try {
    selected.value = await payslipApi.fetchPayslip(row.payroll_id)
  } catch (err) {
    errorMessage.value = payslipApi.getErrorMessage(err)
  }
}

// Turns on the print-only styles (html.printing-payslip); removed once the print dialog closes
const printPayslip = () => {
  const root = document.documentElement
  root.classList.add('printing-payslip')
  window.addEventListener('afterprint', () => root.classList.remove('printing-payslip'), { once: true })
  window.print()
}

const sendRow = (row: IndividualPayrollRecord) => {
  // Note: The existing sendPayslips in useEmployeePayroll might need to be adapted
  // For now we'll just emit and the parent can handle if needed
  toast.info('Feature', 'Sending individual payslips will be implemented with the main payroll send API')
}

const handleDelete = async (ids: number[]) => {
  if (!periodId.value || deleting.value || !ids.length) return

  try {
    const response = await api.deleteIndividualPayrolls(periodId.value, { employee_ids: ids })
    if (response.success) {
      toast.success('Records Deleted', response.message || `Deleted ${ids.length} draft record(s).`)
      await load()
    } else {
      toast.warning('Delete Failed', response.message || 'Unable to delete records.')
    }
  } catch (err) {
    toast.error('Unable to Delete Records', payslipApi.getErrorMessage(err))
  }
}

const resetFilters = () => {
  periodId.value = null
  search.value = ''
  page.value = 1
}

// Filters reset to page 1; search waits until typing stops
let searchTimer: ReturnType<typeof setTimeout> | undefined

watch([periodId], () => {
  router.replace({ query: { ...route.query, period: periodId.value ? String(periodId.value) : undefined } })
  if (page.value !== 1) page.value = 1
  else void load()
})

watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    if (page.value !== 1) page.value = 1
    else void load()
  }, 350)
})

watch(page, () => void load())

const onKey = (event: KeyboardEvent) => {
  if (event.key === 'Escape') selected.value = null
}

onMounted(() => {
  void periodApi.fetchPeriods()
  window.addEventListener('keydown', onKey)
  void load()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  clearTimeout(searchTimer)
})

// Stats
const stats = computed(() => {
  const records = result.value
  return {
    total: records.length,
    draft: records.filter(r => r.status === 'draft').length,
    finalized: records.filter(r => r.status === 'finalized').length,
    totalGross: records.reduce((sum, r) => sum + (r.gross_pay || 0), 0),
    totalDeductions: records.reduce((sum, r) => sum + (r.total_deductions || 0), 0),
    totalNet: records.reduce((sum, r) => sum + (r.net_pay || 0), 0),
  }
})
</script>

<template>
  <section class="ip-page">
    <PageHeader
      title="Individual Payroll"
      description="Generate and manage individual employee payroll records for a specific pay period."
    >
      <div class="header-actions">
        <AppButton
          v-if="canCreate"
          :icon="Plus"
          @click="openGenerate"
        >
          Generate Payroll
        </AppButton>

        <AppButton
          variant="secondary"
          :icon="RefreshCw"
          :disabled="loading"
          @click="load"
        >
          {{ loading ? 'Refreshing...' : 'Refresh' }}
        </AppButton>
      </div>
    </PageHeader>

    <div v-if="errorMessage" class="alert">{{ errorMessage }}</div>

    <!-- PERIOD SELECTOR -->
    <div class="period-selector-card">
      <label>Pay Period</label>
      <select v-model="periodId" class="period-select">
        <option :value="null">Select a pay period</option>
        <option
          v-for="p in periods"
          :key="p.id"
          :value="p.id"
        >
          {{ p.period_name }} ({{ shortDate(p.pay_period_start) }} – {{ shortDate(p.pay_period_end) }})
        </option>
      </select>
    </div>

    <!-- SUMMARY STATS -->
    <div class="ip-stats">
      <div class="ip-stat">
        <span class="ip-icon ip-icon--blue"><FileText :size="18" /></span>
        <div>
          <small>Total Records</small>
          <strong>{{ stats.total }}</strong>
        </div>
      </div>
      <div class="ip-stat">
        <span class="ip-icon ip-icon--amber"><Clock3 :size="18" /></span>
        <div>
          <small>Draft</small>
          <strong>{{ stats.draft }}</strong>
        </div>
      </div>
      <div class="ip-stat">
        <span class="ip-icon ip-icon--green"><CheckCircle :size="18" /></span>
        <div>
          <small>Finalized</small>
          <strong>{{ stats.finalized }}</strong>
        </div>
      </div>
      <div class="ip-stat">
        <span class="ip-icon ip-icon--violet"><Banknote :size="18" /></span>
        <div>
          <small>Total Gross Pay</small>
          <strong>{{ money(stats.totalGross) }}</strong>
        </div>
      </div>
      <div class="ip-stat">
        <span class="ip-icon ip-icon--amber"><ReceiptText :size="18" /></span>
        <div>
          <small>Total Deductions</small>
          <strong>{{ money(stats.totalDeductions) }}</strong>
        </div>
      </div>
      <div class="ip-stat">
        <span class="ip-icon ip-icon--green"><Wallet :size="18" /></span>
        <div>
          <small>Total Net Pay</small>
          <strong>{{ money(stats.totalNet) }}</strong>
        </div>
      </div>
    </div>

    <!-- TABLE -->
    <IndividualPayrollTable
      :rows="result"
      :loading="loading"
      :sending="false"
      :deleting="deleting"
      :can-delete="canDelete"
      :can-send="canSend"
      @view="openPayslip"
      @send="sendRow"
      @delete="handleDelete"
    />

    <BaseTableFooter
      v-if="meta && meta.total > 0"
      v-model="page"
      :showing-from="meta.from"
      :showing-to="meta.to"
      :total-items="meta.total"
      :total-pages="meta.last_page"
      item-label="payroll records"
    />


    <!-- PAYSLIP VIEWER -->
    <Teleport to="body">
      <div v-if="selected" class="ps-overlay" @click.self="selected = null">
        <div class="ps-dialog" role="dialog" aria-modal="true" aria-label="Payslip">
          <div class="ps-toolbar">
            <strong>{{ selected.employee.name }} · {{ selected.payslip_no }}</strong>
            <div class="ps-actions">
              <AppButton :icon="Printer" @click="printPayslip">Print</AppButton>
              <button type="button" class="ps-close" aria-label="Close" @click="selected = null">
                <X :size="17" />
              </button>
            </div>
          </div>

          <div class="ps-scroll">
            <div class="payslip-print">
              <PayslipDocument :payslip="selected" />
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>


<style scoped>
.ip-page { width: 100%; min-width: 0; }

.alert { margin-bottom: 12px; padding: 11px 14px; border-radius: 8px; background: rgb(248 113 113 / 10%); color: #f87171; font-size: 12px; }

.period-selector-card {
  margin-bottom: 16px;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-card);
}
.period-selector-card label {
  display: block;
  margin-bottom: 8px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}
.period-select {
  width: 100%;
  max-width: 400px;
  height: 40px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-card-soft);
  color: var(--text-primary);
  font-size: 11px;
  font-family: inherit;
}
.period-select:focus {
  border-color: var(--primary);
  outline: 0;
}

.ip-stats { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 14px; margin-bottom: 16px; }
.ip-stat { display: flex; align-items: center; gap: 14px; padding: 18px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); }
.ip-stat small { display: block; color: var(--text-secondary); font-size: 11px; }
.ip-stat strong { display: block; margin-top: 4px; color: var(--text-primary); font-size: 20px; }
.ip-icon { display: grid; width: 40px; height: 40px; flex-shrink: 0; place-items: center; border-radius: 10px; }
.ip-icon--blue { background: rgb(36 107 253 / 14%); color: #3b82f6; }
.ip-icon--violet { background: rgb(139 92 246 / 14%); color: #a78bfa; }
.ip-icon--amber { background: rgb(245 158 11 / 14%); color: #f59e0b; }
.ip-icon--green { background: rgb(34 197 94 / 14%); color: #22c55e; }

.header-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.num { text-align: right; white-space: nowrap; }
.minus { color: #f87171 !important; }
.net { color: #22c55e !important; }
.clickable { cursor: pointer; }
.mono { color: var(--primary, #3b82f6); font-weight: 600; white-space: nowrap; }
.sub { display: block; margin-top: 3px; color: var(--text-muted); font-size: 11px; }
.footer-wrap { padding: 0 16px 14px; }

.pill { display: inline-flex; padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 600; }
.pill--draft { background: rgb(251 146 60 / 12%); color: #fb923c; }
.pill--finalized { background: rgb(34 197 94 / 11%); color: #22c55e; }

.view-btn { display: inline-grid; width: 30px; height: 30px; place-items: center; border: 1px solid var(--border); border-radius: 7px; background: transparent; color: var(--text-secondary); cursor: pointer; }
.view-btn:hover:not(:disabled) { color: var(--primary); border-color: var(--primary); }
.view-btn:disabled { opacity: .35; cursor: not-allowed; }
.view-btn + .view-btn { margin-left: 6px; }
.view-btn.danger:hover:not(:disabled) { color: var(--red); border-color: var(--red); }
.sub.sent { color: #22c55e; }

@media (max-width: 1100px) {
  .ip-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

@media (max-width: 640px) {
  .ip-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .header-actions { width: 100%; }
}
</style>

<style>
.ps-overlay { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 20px; background: rgba(0, 0, 0, .65); backdrop-filter: blur(3px); }
.ps-dialog { display: flex; width: 100%; max-width: 860px; max-height: calc(100vh - 40px); flex-direction: column; overflow: hidden; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-card-soft, var(--bg-card)); }
.ps-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--border-soft); color: var(--text-primary); font-size: 13px; }
.ps-actions { display: flex; align-items: center; gap: 10px; }
.ps-close { display: grid; width: 34px; height: 34px; place-items: center; border: 1px solid var(--border); border-radius: 8px; background: transparent; color: var(--text-secondary); cursor: pointer; }
.ps-scroll { padding: 18px; overflow-y: auto; }

@media print {
  html.printing-payslip,
  html.printing-payslip body { height: auto !important; min-height: 0 !important; overflow: visible !important; background: #ffffff !important; }
  html.printing-payslip body > *:not(.ps-overlay) { display: none !important; }
  html.printing-payslip .ps-overlay { position: static; display: block; padding: 0; background: none; backdrop-filter: none; }
  html.printing-payslip .ps-dialog { display: block; max-width: none; max-height: none; overflow: visible; border: 0; border-radius: 0; background: none; }
  html.printing-payslip .ps-toolbar { display: none; }
  html.printing-payslip .ps-scroll { padding: 0; overflow: visible; }
}
</style>