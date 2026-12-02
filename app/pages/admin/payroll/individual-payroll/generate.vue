<!--
  /admin/payroll/individual-payroll/generate?period=2
  Generate individual payroll: pick a pay period, open it if it is still a draft,
  then select eligible employees. The list comes from
  GET /admin/payroll-periods/{id}/individual-payroll/eligible-employees (server-side search and paging).
-->
<script setup lang="ts">
import { AlertTriangle, ArrowLeft, Calculator, Check, PlayCircle, RefreshCw, Search, User } from 'lucide-vue-next'
import { individualPayrollApiError, useIndividualPayroll } from '~/composables/admin/payroll/individual-payroll/useIndividualPayroll'
import { usePayrollPeriod } from '~/composables/admin/payroll/payroll-periods/usePayrollPeriod'
import type { EligibleEmployee, EligiblePeriodInfo } from '~/types/payroll/individual-payroll/individualPayroll'

useHead({ title: 'Generate Individual Payroll | Admin — RWorkCentral' })

const LIST_ROUTE = '/admin/payroll/individual-payroll'

const route = useRoute()
const router = useRouter()
const { success, warning, error: showError } = useToast()
const { can } = useAuth()

// Roles & Permissions › Payroll › Payroll Processing
const canOpenPeriod = computed(() => can('payroll', 'processing.open'))
const canRunPayroll = computed(() => can('payroll', 'individual_payroll.create'))

const api = useIndividualPayroll()
const periodApi = usePayrollPeriod()
const readinessApi = usePayrollReadiness()

const { generating } = api
const loading = api.loadingEligible
const { periods } = periodApi

const periodId = ref<number | null>(route.query.period ? Number(route.query.period) : null)

/* =========================================================
   ELIGIBLE EMPLOYEES (server-side search, 50 per page)
========================================================= */

const PER_PAGE = 50

const search = ref('')
const rows = ref<EligibleEmployee[]>([])
const page = ref(1)
const lastPage = ref(1)
const total = ref(0)
const loadError = ref('')
const period = ref<EligiblePeriodInfo | null>(null)

// Selected employees by employee_id (kept while the search changes)
const selected = ref(new Map<number, EligibleEmployee>())
const selectedIds = computed(() => [...selected.value.keys()])

let requestSeq = 0

const fetchPage = async (nextPage: number) => {
  if (!periodId.value) return
  const seq = ++requestSeq
  loadError.value = ''
  try {
    const response = await api.getEligibleEmployees(periodId.value, {
      search: search.value.trim(),
      page: nextPage,
      per_page: PER_PAGE,
    })
    if (seq !== requestSeq) return // a newer search replaced this one
    const data = response.data
    period.value = data.period ?? null
    rows.value = nextPage === 1 ? data.rows : [...rows.value, ...data.rows]
    page.value = data.meta.current_page
    lastPage.value = data.meta.last_page
    total.value = data.meta.total
  } catch (cause) {
    if (seq === requestSeq) loadError.value = individualPayrollApiError(cause, 'Unable to load eligible employees.').message
  }
}

const hasMore = computed(() => page.value < lastPage.value)

// Search runs on the server; wait until typing stops
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void fetchPage(1), 300)
})

// New period: reset everything and keep it in the URL
watch(periodId, (id) => {
  router.replace({ query: { ...route.query, period: id ? String(id) : undefined } })
  clearTimeout(searchTimer)
  search.value = ''
  selected.value = new Map()
  rows.value = []
  period.value = null
  total.value = 0
  void fetchPage(1)
})

onMounted(() => {
  void periodApi.fetchPeriods()
  void fetchPage(1)
})
onBeforeUnmount(() => clearTimeout(searchTimer))

/* =========================================================
   PERIOD STATUS
   generate() needs an open or processing period. A draft period can be opened here
   (PATCH /admin/payroll-periods/{id}/status, the same call as Payroll Readiness).
========================================================= */

const openingPeriod = ref(false)
const periodStatus = computed(() => String(period.value?.status ?? '').toLowerCase())
const canGenerate = computed(() => period.value?.can_generate ?? false)

const openPeriod = async () => {
  if (!periodId.value || openingPeriod.value) return
  openingPeriod.value = true
  try {
    const res = await readinessApi.updatePeriodStatus(periodId.value, 'open')
    success('Payroll Period Opened', res.message || 'The payroll period is now open.')
    await Promise.all([periodApi.fetchPeriods(), fetchPage(1)])
  } catch (cause) {
    showError('Unable to Open Period', readinessApi.getErrorMessage(cause))
  } finally {
    openingPeriod.value = false
  }
}

/* =========================================================
   SELECTION
========================================================= */

const isSelected = (id: number) => selected.value.has(id)

const toggleEmployee = (employee: EligibleEmployee) => {
  if (!employee.can_generate) return
  const next = new Map(selected.value)
  if (next.has(employee.employee_id)) next.delete(employee.employee_id)
  else next.set(employee.employee_id, employee)
  selected.value = next
}

// "Select all" applies to the listed employees that can be generated
const selectableRows = computed(() => rows.value.filter(e => e.can_generate))
const allVisibleSelected = computed(() => selectableRows.value.length > 0 && selectableRows.value.every(e => selected.value.has(e.employee_id)))
const someVisibleSelected = computed(() => selectableRows.value.some(e => selected.value.has(e.employee_id)))

const toggleSelectAll = () => {
  const next = new Map(selected.value)
  if (allVisibleSelected.value) selectableRows.value.forEach(e => next.delete(e.employee_id))
  else selectableRows.value.forEach(e => next.set(e.employee_id, e))
  selected.value = next
}

/* =========================================================
   GENERATE
========================================================= */

const money = (value: number) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(value || 0)

const shortDate = (value?: string | null) => {
  if (!value) return '—'
  const d = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

const backToList = () => navigateTo({ path: LIST_ROUTE, query: periodId.value ? { period: String(periodId.value) } : {} })

const generate = async () => {
  if (!periodId.value || !canGenerate.value || !selectedIds.value.length || generating.value) return
  const count = selectedIds.value.length
  try {
    const response = await api.generateIndividualPayroll(periodId.value, { employee_ids: selectedIds.value })
    if (response.success) {
      success('Payroll Generated', response.message || `Generated payroll for ${count} employee(s).`)
      await backToList()
    } else {
      warning('Generation Failed', response.message || 'Unable to generate payroll.')
    }
  } catch (cause) {
    showError('Unable to Generate Payroll', individualPayrollApiError(cause, 'Unable to generate payroll.').message)
  }
}
</script>

<template>
  <section class="generate-page">
    <NuxtLink :to="{ path: LIST_ROUTE, query: periodId ? { period: String(periodId) } : {} }" class="back-link">
      <ArrowLeft :size="15" /> Back to Individual Payroll
    </NuxtLink>

    <PageHeader
      title="Generate Individual Payroll"
      description="Choose a pay period, then select the employees to generate payroll for."
    >
      <AppButton variant="secondary" :icon="RefreshCw" :disabled="loading || !periodId" @click="fetchPage(1)">
        Refresh
      </AppButton>
    </PageHeader>

    <!-- PAY PERIOD -->
    <article class="card">
      <div class="card-head">
        <h3>Pay Period</h3>
      </div>
      <div class="card-body">
        <div class="period-row">
          <select v-model="periodId" class="period-select" aria-label="Pay period">
            <option :value="null">Select a pay period</option>
            <option v-for="p in periods" :key="p.id" :value="p.id">
              {{ p.period_name || `Payroll Period #${p.id}` }} ({{ shortDate(p.cutoff_start) }} – {{ shortDate(p.cutoff_end) }})
            </option>
          </select>
          <StatusBadge v-if="period" :status="period.status" />
        </div>

        <p v-if="!periodId" class="hint">Select a pay period to see its eligible employees.</p>

        <!-- generate() needs an open/processing period -->
        <div v-else-if="period && !canGenerate" class="period-banner" role="status">
          <AlertTriangle :size="16" />
          <div>
            <template v-if="periodStatus === 'draft'">
              <strong>This payroll period is still a draft.</strong>
              <span>Open it to generate payroll. Opening only changes the period's status; it doesn't create any payroll.</span>
            </template>
            <template v-else-if="periodStatus === 'closed'">
              <strong>This payroll period is closed.</strong>
              <span>Payroll can't be generated in a closed period. Choose another pay period.</span>
            </template>
            <template v-else>
              <strong>Payroll can't be generated in this period ({{ period.status }}).</strong>
            </template>
          </div>
          <AppButton v-if="periodStatus === 'draft' && canOpenPeriod" :icon="PlayCircle" :disabled="openingPeriod" @click="openPeriod">
            {{ openingPeriod ? 'Opening…' : 'Open Period' }}
          </AppButton>
        </div>
      </div>
    </article>

    <!-- EMPLOYEES -->
    <article v-if="periodId" class="card">
      <div class="card-head">
        <div>
          <h3>Eligible Employees ({{ total }})</h3>
          <p>Active employees with no finalized payroll in this period. Employees with missing data are listed with what to fix.</p>
        </div>
      </div>

      <div class="card-body">
        <div class="input-with-icon">
          <Search :size="16" class="field-icon" />
          <input v-model="search" type="search" placeholder="Search by name or employee ID…" autocomplete="off" aria-label="Search employees">
        </div>

        <div class="employee-box">
          <div class="box-header">
            <label class="select-all-label">
              <input
                type="checkbox"
                :indeterminate="someVisibleSelected && !allVisibleSelected"
                :checked="allVisibleSelected"
                :disabled="!selectableRows.length"
                @change="toggleSelectAll"
              >
              <span>Select all ready ({{ selectableRows.length }}<template v-if="rows.length > selectableRows.length"> · {{ rows.length - selectableRows.length }} with issues</template><template v-if="total > rows.length"> · {{ total }} total</template>)</span>
            </label>
          </div>

          <p v-if="loadError" class="error-msg" role="alert">{{ loadError }}</p>

          <div v-if="rows.length" class="employee-list">
            <div
              v-for="emp in rows"
              :key="emp.employee_id"
              class="employee-item"
              :class="{ selected: isSelected(emp.employee_id), blocked: !emp.can_generate }"
              role="checkbox"
              :aria-checked="isSelected(emp.employee_id)"
              :aria-disabled="!emp.can_generate"
              :tabindex="emp.can_generate ? 0 : -1"
              @click="toggleEmployee(emp)"
              @keydown.space.prevent="toggleEmployee(emp)"
              @keydown.enter.prevent="toggleEmployee(emp)"
            >
              <input type="checkbox" :checked="isSelected(emp.employee_id)" :disabled="!emp.can_generate" tabindex="-1" @click.stop="toggleEmployee(emp)">
              <User :size="15" />
              <div>
                <strong>{{ emp.name }}</strong>
                <span>
                  {{ emp.emp_id ?? `#${emp.employee_id}` }} · {{ emp.department || 'No department' }}
                  · {{ emp.payroll_group || 'No payroll group' }}
                  <template v-if="emp.basic_salary"> · {{ emp.salary_type || 'Salary' }} {{ money(emp.basic_salary) }}</template>
                </span>
                <span v-if="emp.has_draft && emp.can_generate" class="draft-note">Has a draft payroll here — generating replaces it</span>
                <span v-for="issue in emp.issues" :key="issue" class="issue">{{ issue }}</span>
              </div>
            </div>

            <button v-if="hasMore" type="button" class="load-more" :disabled="loading" @click="fetchPage(page + 1)">
              {{ loading ? 'Loading…' : `Load more (${total - rows.length} left)` }}
            </button>
          </div>

          <div v-else-if="loading" class="empty">Loading eligible employees…</div>
          <div v-else-if="!loadError" class="empty">
            {{ search.trim() ? `No eligible employee matches "${search.trim()}".` : 'No eligible employees for this pay period.' }}
          </div>
        </div>
      </div>
    </article>

    <!-- ACTIONS -->
    <div class="actions-bar">
      <p v-if="selectedIds.length" class="selection-summary">
        <Check :size="14" /> {{ selectedIds.length }} employee{{ selectedIds.length === 1 ? '' : 's' }} selected
        <button type="button" class="clear-selection" @click="selected = new Map()">Clear</button>
      </p>
      <span v-else class="hint">No employees selected.</span>

      <div class="actions">
        <AppButton variant="secondary" :disabled="generating" @click="backToList">Cancel</AppButton>
        <AppButton
          :icon="Calculator"
          :disabled="generating || !canRunPayroll || !periodId || !canGenerate || !selectedIds.length"
          :title="!canRunPayroll ? 'You do not have permission to generate payroll' : period && !canGenerate ? 'Open the payroll period first' : undefined"
          @click="generate"
        >
          {{ generating ? 'Generating…' : `Generate Payroll (${selectedIds.length})` }}
        </AppButton>
      </div>
    </div>
  </section>
</template>

<style scoped>
.generate-page { width: 100%; max-width: 1100px; min-width: 0; margin: 0 auto; }
.back-link { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 14px; color: var(--primary); font-size: 12px; font-weight: 600; text-decoration: none; }

.card { margin-bottom: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); }
.card-head { padding: 15px 17px; border-bottom: 1px solid var(--border-soft); }
.card-head h3 { margin: 0; color: var(--text-primary); font-size: 15px; }
.card-head p { margin: 4px 0 0; color: var(--text-muted); font-size: 12px; }
.card-body { display: flex; flex-direction: column; gap: 12px; padding: 17px; }

.period-row { display: flex; align-items: center; gap: 12px; }
.period-select { flex: 1; min-width: 0; min-height: 42px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); color: var(--text-primary); font: inherit; font-size: 13px; }
.hint { margin: 0; color: var(--text-muted); font-size: 12px; }

.period-banner { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid rgb(251 146 60 / 35%); border-radius: 9px; background: rgb(251 146 60 / 10%); color: #fb923c; font-size: 12px; }
.period-banner > svg { flex-shrink: 0; }
.period-banner > div { flex: 1; min-width: 0; }
.period-banner strong, .period-banner span { display: block; }
.period-banner strong { color: var(--text-primary); }
.period-banner span { margin-top: 2px; color: var(--text-secondary); }

.input-with-icon { position: relative; }
.input-with-icon .field-icon { position: absolute; top: 50%; left: 12px; color: var(--text-muted); transform: translateY(-50%); pointer-events: none; }
.input-with-icon input { width: 100%; min-height: 42px; padding: 0 12px 0 36px; border: 1px solid var(--border); border-radius: 8px; outline: none; background: var(--bg-card-soft); color: var(--text-primary); font: inherit; font-size: 13px; }
.input-with-icon input:focus { border-color: var(--primary); }

.employee-box { overflow: hidden; border: 1px solid var(--border); border-radius: 10px; }
.box-header { padding: 10px 14px; border-bottom: 1px solid var(--border-soft); background: var(--bg-card-soft); }
.select-all-label { display: flex; align-items: center; gap: 8px; color: var(--text-secondary); font-size: 12px; font-weight: 600; cursor: pointer; }
.employee-list { max-height: 460px; overflow-y: auto; }
.employee-item { display: flex; align-items: flex-start; gap: 10px; padding: 11px 14px; border-bottom: 1px solid var(--border-soft); color: var(--text-secondary); cursor: pointer; }
.employee-item:hover { background: var(--bg-card-soft); }
.employee-item.selected { background: var(--primary-soft); }
.employee-item.blocked { cursor: not-allowed; opacity: .75; }
.employee-item:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
.employee-item > input { margin-top: 2px; }
.employee-item > svg { flex-shrink: 0; margin-top: 2px; color: var(--text-muted); }
.employee-item strong { display: block; color: var(--text-primary); font-size: 13px; }
.employee-item span { display: block; margin-top: 2px; font-size: 11px; }
.employee-item .issue { color: #f87171; }
.employee-item .draft-note { color: #fb923c; }
.load-more { width: 100%; padding: 11px; border: 0; background: transparent; color: var(--primary); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.load-more:disabled { opacity: .6; cursor: wait; }
.empty { padding: 28px 14px; color: var(--text-muted); font-size: 12px; text-align: center; }
.error-msg { margin: 0; padding: 10px 14px; color: #f87171; font-size: 12px; }

.actions-bar { position: sticky; bottom: 0; z-index: 5; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 14px 17px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); box-shadow: 0 -6px 18px rgb(0 0 0 / 8%); }
.selection-summary { display: inline-flex; align-items: center; gap: 6px; margin: 0; color: #22c55e; font-size: 12px; font-weight: 600; }
.clear-selection { margin-left: 6px; padding: 0; border: 0; background: transparent; color: var(--primary); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.actions { display: flex; gap: 10px; }

@media (max-width: 640px) {
  .period-row { flex-wrap: wrap; }
  .actions, .actions > * { width: 100%; }
}
</style>
