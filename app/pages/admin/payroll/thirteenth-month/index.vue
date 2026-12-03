<script setup lang="ts">
/**
 * Payroll › 13th Month Pay — step 1: calculation.
 * 13th month pay = basic salary earned in the year ÷ 12 (PD 851), from the year's payroll.
 * Nothing is saved yet.
 */
import { AlertTriangle, Banknote, CalendarClock, Calculator, CheckCircle2, ChevronDown, Info, Save, Search, Users, Wallet } from 'lucide-vue-next'
import { useThirteenthMonth } from '~/composables/admin/payroll/thirteenth-month/useThirteenthMonth'
import { useConfirm } from '~/composables/useConfirm'
import ThirteenthMonthBreakdownModal from '~/components/admin/payroll/thirteenth-month/ThirteenthMonthBreakdownModal.vue'
import type {
  ThirteenthMonthEmployee,
  ThirteenthMonthFilters,
  ThirteenthMonthOption,
  ThirteenthMonthPeriodState,
  ThirteenthMonthResult,
} from '~/types/payroll/thirteenth-month/thirteenthMonth'

definePageMeta({ layout: 'admin' })
useHead({ title: '13th Month Pay | RWorkCentral' })

const { getOptions, calculate, save } = useThirteenthMonth()
const { confirm } = useConfirm()
const { can } = useAuth()
const toast = useToast()

const money = (v: number | undefined) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(v ?? 0)
const longDate = (d: string | null) => d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'
const errorText = (e: unknown) => {
  const err = e as { data?: { message?: string, errors?: Record<string, string[]> } }
  return Object.values(err?.data?.errors ?? {}).flat()[0] || err?.data?.message || 'Something went wrong. Please try again.'
}

// ── Filters ──────────────────────────────────────────────
const filters = reactive<ThirteenthMonthFilters>({ year: new Date().getFullYear(), companyId: null, payrollGroupId: null, includeDraft: false })
const companies = ref<ThirteenthMonthOption[]>([])
const years = ref<number[]>([new Date().getFullYear()])
const groups = ref<ThirteenthMonthOption[]>([])
const loadingOptions = ref(true)

const loadOptions = async () => {
  loadingOptions.value = true
  try {
    const o = await getOptions(filters.companyId)
    companies.value = o.companies
    years.value = o.years
    groups.value = o.payroll_groups
    if (!filters.companyId && o.companies.length === 1) filters.companyId = o.companies[0]!.id
  } catch (e) {
    toast.error('Could not load the filters', errorText(e))
  } finally {
    loadingOptions.value = false
  }
}
onMounted(loadOptions)
// Years with pay periods depend on the company
watch(() => filters.companyId, (id) => { if (id) void loadOptions() })

// ── Calculate ────────────────────────────────────────────
const result = ref<ThirteenthMonthResult | null>(null)
const calculating = ref(false)
const error = ref('')
const calculatedFor = ref({ company: '', group: '' })
const calculatedScope = ref<Pick<ThirteenthMonthFilters, 'year' | 'companyId' | 'payrollGroupId'>>({ year: null, companyId: null, payrollGroupId: null })
const canCalculate = computed(() => !!filters.year && !!filters.companyId && !calculating.value)

const run = async () => {
  if (!canCalculate.value) return
  calculating.value = true
  error.value = ''
  try {
    result.value = await calculate({ ...filters })
    // Save uses what was calculated, even if the filters change afterwards
    calculatedScope.value = { year: filters.year, companyId: filters.companyId, payrollGroupId: filters.payrollGroupId }
    calculatedFor.value = {
      company: companies.value.find(c => c.id === filters.companyId)?.name ?? '',
      group: groups.value.find(g => g.id === filters.payrollGroupId)?.name ?? 'All payroll groups',
    }
    search.value = ''
    page.value = 1
  } catch (e) {
    error.value = errorText(e)
  } finally {
    calculating.value = false
  }
}

// ── Results ──────────────────────────────────────────────
const search = ref('')
const status = ref<'' | 'active' | 'separated'>('')
const page = ref(1)
const perPage = 20

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return (result.value?.data ?? []).filter(e =>
    (!status.value || e.active === (status.value === 'active'))
    && (!q || [e.employee, e.emp_id, e.department, e.position].some(v => v.toLowerCase().includes(q))))
})
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / perPage)))
const rows = computed(() => filtered.value.slice((page.value - 1) * perPage, page.value * perPage))
watch([search, status], () => { page.value = 1 })

const stats = computed(() => {
  const t = result.value?.totals
  return [
    { label: 'Employees', value: String(t?.employees ?? 0), note: `${t?.active ?? 0} active · ${t?.separated ?? 0} separated`, icon: Users, tone: 'blue' },
    { label: 'Basic Salary Earned', value: money(t?.earned_basic), note: `After ${money(t?.deductions)} deductions`, icon: Banknote, tone: 'violet' },
    { label: 'Total 13th Month Pay', value: money(t?.thirteenth_month), note: 'Basic earned ÷ 12', icon: Wallet, tone: 'green' },
    { label: 'Release Deadline', value: longDate(result.value?.deadline ?? null), note: 'On or before December 24', icon: CalendarClock, tone: 'amber' },
  ]
})

const showPeriods = ref(false)
const stateLabel: Record<ThirteenthMonthPeriodState, string> = { finalized: 'Finalized', draft: 'Draft payroll', not_generated: 'Not generated' }

const selected = ref<ThirteenthMonthEmployee | null>(null)

// ── Save (for Reports › 13th Month Pay) ──────────────────
const canSave = computed(() => can('payroll', 'thirteenth_month.create'))
const saving = ref(false)
const savedAt = (iso: string | null) => iso
  ? new Date(iso).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  : '—'

const saveBlocked = computed(() => {
  if (!result.value) return ''
  if (result.value.include_draft) return 'Turn off "Include draft payroll" and calculate again: only finalized payroll can be saved.'
  if (!result.value.data.length) return 'There is no finalized payroll to save.'
  return ''
})

const saveCalculation = async () => {
  const r = result.value
  if (!r || saveBlocked.value || saving.value) return
  const scope = calculatedScope.value
  const label = `${calculatedFor.value.company} · ${calculatedFor.value.group} · ${r.year}`

  saving.value = true
  try {
    await confirm({
      title: r.saved ? 'Replace the saved 13th month pay?' : 'Save 13th month pay?',
      message: r.saved
        ? `${label}: the calculation saved on ${savedAt(r.saved.saved_at)} by ${r.saved.saved_by ?? '—'} (${money(r.saved.thirteenth_month)}) will be replaced with ${money(r.totals.thirteenth_month)} for ${r.totals.employees} employee(s). The report will show the new amounts.`
        : `${label}: ${money(r.totals.thirteenth_month)} for ${r.totals.employees} employee(s), from finalized payroll. It will show in Reports › 13th Month Pay.`,
      confirmText: r.saved ? 'Replace' : 'Save',
      variant: r.saved ? 'warning' : 'primary',
      action: async () => {
        const saved = await save(scope)
        if (result.value === r) r.saved = saved
        toast.success('13th month pay saved', 'It now shows in Reports › 13th Month Pay.')
      },
    })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="thirteenth-page">
    <PageHeader
      title="13th Month Pay"
      description="Calculate each employee's 13th month pay: the basic salary earned in the year ÷ 12, from generated payroll."
    />

    <!-- Filters -->
    <form class="card filter-bar" @submit.prevent="run">
      <label class="field">
        <span>Year</span>
        <select v-model.number="filters.year" required>
          <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
        </select>
      </label>
      <label class="field">
        <span>Company</span>
        <select v-model="filters.companyId" :disabled="loadingOptions && !companies.length" required>
          <option :value="null" disabled>{{ loadingOptions && !companies.length ? 'Loading…' : 'Select company' }}</option>
          <option v-for="c in companies" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>
      <label class="field">
        <span>Payroll group</span>
        <select v-model="filters.payrollGroupId">
          <option :value="null">All payroll groups</option>
          <option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option>
        </select>
      </label>
      <label class="check">
        <input v-model="filters.includeDraft" type="checkbox">
        <span>Include draft payroll <small>(preview)</small></span>
      </label>
      <AppButton type="submit" :icon="Calculator" :disabled="!canCalculate">
        {{ calculating ? 'Calculating…' : 'Calculate' }}
      </AppButton>
    </form>

    <p v-if="error" class="alert" role="alert">{{ error }}</p>

    <div v-if="!result" class="card empty">
      <Calculator :size="34" />
      <strong>{{ calculating ? 'Calculating…' : 'Choose a year and company, then click Calculate' }}</strong>
      <span>Uses finalized payroll. Turn on "Include draft payroll" to preview amounts before finalizing.</span>
    </div>

    <template v-else>
      <!-- Coverage -->
      <section class="card coverage" :class="{ ok: result.coverage.year_complete, dim: calculating }">
        <div class="coverage-head">
          <Info :size="16" />
          <div>
            <strong v-if="result.coverage.year_complete">
              {{ result.include_draft ? 'Preview' : 'Complete' }}: every pay period of {{ result.year }} is counted.
            </strong>
            <strong v-else-if="result.coverage.covered_until">
              Payroll counted up to {{ longDate(result.coverage.covered_until) }}. The amounts will grow as the remaining periods are finalized.
            </strong>
            <strong v-else>No finalized payroll for {{ result.year }} yet.</strong>
            <span>
              {{ calculatedFor.company }} · {{ calculatedFor.group }} ·
              {{ result.coverage.finalized }} finalized · {{ result.coverage.draft }} draft · {{ result.coverage.not_generated }} not generated
              <template v-if="result.include_draft"> · draft payroll included</template>
            </span>
          </div>
          <button v-if="result.coverage.periods.length" type="button" class="link" @click="showPeriods = !showPeriods">
            {{ showPeriods ? 'Hide' : 'Show' }} pay periods <ChevronDown :size="14" :class="{ flip: showPeriods }" />
          </button>
        </div>
        <ul v-if="showPeriods" class="periods">
          <li v-for="p in result.coverage.periods" :key="p.id" :class="{ muted: !p.counted }">
            <span>{{ p.name }}</span>
            <small>{{ longDate(p.cutoff_start) }} – {{ longDate(p.cutoff_end) }}</small>
            <em :class="`state state--${p.state}`">{{ stateLabel[p.state] }}{{ p.counted ? '' : ' · not counted' }}</em>
          </li>
        </ul>
      </section>

      <!-- Save for the report -->
      <section class="card save-bar" :class="{ outdated: result.saved?.outdated, dim: calculating }">
        <div class="save-info">
          <template v-if="result.saved">
            <component :is="result.saved.outdated ? AlertTriangle : CheckCircle2" :size="18" class="save-icon" />
            <div>
              <strong>
                Saved {{ savedAt(result.saved.saved_at) }} by {{ result.saved.saved_by ?? '—' }}:
                {{ money(result.saved.thirteenth_month) }} for {{ result.saved.employees }} employee{{ result.saved.employees === 1 ? '' : 's' }}
              </strong>
              <span v-if="result.saved.outdated">Finalized payroll changed since then. The report still shows the saved amounts: save again to update it.</span>
              <span v-else>This is what Reports › 13th Month Pay shows.</span>
            </div>
          </template>
          <template v-else>
            <Save :size="18" class="save-icon" />
            <div>
              <strong>Not saved yet</strong>
              <span>Reports › 13th Month Pay shows saved calculations only.</span>
            </div>
          </template>
        </div>
        <div v-if="canSave" class="save-action">
          <AppButton :icon="Save" :disabled="!!saveBlocked || saving" @click="saveCalculation">
            {{ saving ? 'Saving…' : result.saved ? 'Save again' : 'Save' }}
          </AppButton>
          <small v-if="saveBlocked">{{ saveBlocked }}</small>
        </div>
      </section>

      <!-- Totals -->
      <div class="stats" :class="{ dim: calculating }">
        <div v-for="s in stats" :key="s.label" class="stat">
          <span class="stat-icon" :class="`stat-icon--${s.tone}`"><component :is="s.icon" :size="18" /></span>
          <div><small>{{ s.label }}</small><strong>{{ s.value }}</strong><em>{{ s.note }}</em></div>
        </div>
      </div>

      <!-- Employees -->
      <section class="card list">
        <header class="list-head">
          <label class="search">
            <Search :size="14" />
            <input v-model="search" type="search" placeholder="Search employee, ID, department">
          </label>
          <select v-model="status" class="table-filter" aria-label="Employee status">
            <option value="">All employees</option>
            <option value="active">Active</option>
            <option value="separated">Separated</option>
          </select>
        </header>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th><th>Department / Position</th><th class="num">Months</th>
                <th class="num">Basic pay</th><th class="num">Deductions</th><th class="num">Basic earned</th>
                <th class="num">13th month pay</th><th class="action-col"><span class="sr-only">Breakdown</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="e in rows" :key="e.employee_id">
                <td>
                  <strong>{{ e.employee }}</strong>
                  <small>
                    {{ e.emp_id }}
                    <span v-if="!e.active" class="tag tag--grey">Separated</span>
                    <span v-if="e.draft_payrolls" class="tag tag--amber">{{ e.draft_payrolls }} draft</span>
                  </small>
                </td>
                <td>{{ e.department }}<small>{{ e.position }}</small></td>
                <td class="num">{{ e.months }}</td>
                <td class="num">{{ money(e.basic_pay) }}</td>
                <td class="num">{{ e.deductions ? `− ${money(e.deductions)}` : '—' }}</td>
                <td class="num">{{ money(e.earned_basic) }}</td>
                <td class="num amount">
                  {{ money(e.thirteenth_month) }}
                  <small v-if="e.taxable_excess > 0" class="warn">{{ money(e.taxable_excess) }} taxable</small>
                </td>
                <td class="num action-col"><AppButton variant="secondary" size="sm" @click="selected = e">Breakdown</AppButton></td>
              </tr>
              <tr v-if="!rows.length">
                <td colspan="8" class="none">
                  {{ result.data.length ? 'No employees match your search.' : 'No payroll found for this year and company.' }}
                </td>
              </tr>
            </tbody>
            <tfoot v-if="filtered.length">
              <tr>
                <td colspan="5">Total ({{ filtered.length }} employee{{ filtered.length === 1 ? '' : 's' }})</td>
                <td class="num">{{ money(filtered.reduce((s, e) => s + e.earned_basic, 0)) }}</td>
                <td class="num amount">{{ money(filtered.reduce((s, e) => s + e.thirteenth_month, 0)) }}</td>
                <td class="action-col" />
              </tr>
            </tfoot>
          </table>
        </div>

        <footer v-if="pages > 1" class="pager">
          <span>{{ (page - 1) * perPage + 1 }}–{{ Math.min(page * perPage, filtered.length) }} of {{ filtered.length }}</span>
          <AppButton variant="secondary" size="sm" :disabled="page === 1" @click="page--">Previous</AppButton>
          <span>{{ page }} / {{ pages }}</span>
          <AppButton variant="secondary" size="sm" :disabled="page >= pages" @click="page++">Next</AppButton>
        </footer>
      </section>
    </template>

    <ThirteenthMonthBreakdownModal :employee="selected" :year="result?.year ?? filters.year ?? 0" @close="selected = null" />
  </section>
</template>

<style scoped>
.thirteenth-page { width: 100%; min-width: 0; display: grid; gap: 16px; color: var(--text-primary); }
.card { border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); padding: 16px; min-width: 0; }
.dim { opacity: .5; transition: opacity .2s; }

.filter-bar { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto auto; gap: 12px; align-items: end; }
.field { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: var(--text-secondary); min-width: 0; }
.field select, .table-filter { font: inherit; font-size: 13px; font-weight: 400; color: var(--text-primary); background: var(--bg-card-soft); border: 1px solid var(--border); border-radius: 8px; padding: 0 10px; min-height: 40px; width: 100%; }
.check { display: flex; align-items: center; gap: 8px; min-height: 40px; font-size: 12px; color: var(--text-secondary); cursor: pointer; white-space: nowrap; }
.check input { width: 16px; height: 16px; accent-color: var(--primary); }
.check small { color: var(--text-muted); }

.alert { margin: 0; padding: 11px 14px; border-radius: 8px; background: rgb(248 113 113 / 10%); color: #f87171; font-size: 12px; }

.empty { display: grid; justify-items: center; gap: 6px; padding: 48px 16px; text-align: center; font-size: 13px; color: var(--text-muted); }
.empty svg { color: var(--primary); opacity: .7; }
.empty strong { color: var(--text-primary); font-size: 14px; }

.coverage { border-color: rgb(245 158 11 / 40%); background: rgb(245 158 11 / 6%); }
.coverage.ok { border-color: rgb(34 197 94 / 40%); background: rgb(34 197 94 / 6%); }
.coverage-head { display: flex; gap: 10px; align-items: flex-start; }
.coverage-head > svg { flex: none; margin-top: 2px; color: #fbbf24; }
.coverage.ok .coverage-head > svg { color: #4ade80; }
.coverage-head > div { flex: 1; display: grid; gap: 4px; font-size: 13px; }
.coverage-head span { font-size: 12px; color: var(--text-muted); }
.link { display: inline-flex; align-items: center; gap: 4px; border: 0; background: none; color: var(--primary); font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; }
.flip { transform: rotate(180deg); }
.periods { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 4px; max-height: 260px; overflow: auto; }
.periods li { display: grid; grid-template-columns: 1fr auto auto; gap: 12px; align-items: center; padding: 7px 10px; border-radius: 8px; background: var(--bg-card); font-size: 12px; }
.periods li.muted { opacity: .65; }
.periods small { color: var(--text-muted); }
.state { font-style: normal; font-size: 11px; padding: 2px 8px; border-radius: 10px; }
.state--finalized { color: #4ade80; background: rgb(34 197 94 / 12%); }
.state--draft { color: #fbbf24; background: rgb(245 158 11 / 12%); }
.state--not_generated { color: var(--text-muted); background: var(--bg-card-soft); }

.save-bar { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
.save-info { display: flex; gap: 10px; align-items: flex-start; min-width: 0; flex: 1 1 380px; }
.save-info > div { display: grid; gap: 3px; font-size: 13px; }
.save-info span { font-size: 12px; color: var(--text-muted); }
.save-icon { flex: none; margin-top: 1px; color: #4ade80; }
.save-bar.outdated { border-color: rgb(245 158 11 / 40%); }
.save-bar.outdated .save-icon { color: #fbbf24; }
.save-action { display: grid; justify-items: end; gap: 4px; max-width: 360px; }
.save-action small { font-size: 11px; color: #fbbf24; text-align: right; }
.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.stat { display: flex; align-items: center; gap: 14px; padding: 18px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); min-width: 0; }
.stat small { display: block; color: var(--text-secondary); font-size: 11px; }
.stat strong { display: block; margin-top: 4px; font-size: 20px; }
.stat em { display: block; margin-top: 3px; color: var(--text-muted); font-size: 11px; font-style: normal; }
.stat-icon { display: grid; flex-shrink: 0; width: 40px; height: 40px; place-items: center; border-radius: 10px; }
.stat-icon--blue { background: rgb(59 130 246 / 12%); color: #60a5fa; }
.stat-icon--violet { background: rgb(139 92 246 / 12%); color: #a78bfa; }
.stat-icon--amber { background: rgb(245 158 11 / 12%); color: #fbbf24; }
.stat-icon--green { background: rgb(34 197 94 / 12%); color: #4ade80; }

.list { padding: 0; overflow: hidden; }
.list-head { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding: 12px 14px; border-bottom: 1px solid var(--border); }
.list-head .table-filter { width: auto; min-height: 36px; }
.search { display: flex; align-items: center; gap: 6px; flex: 1 1 240px; max-width: 340px; border: 1px solid var(--border); border-radius: 8px; padding: 0 10px; background: var(--bg-card-soft); color: var(--text-muted); }
.search input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--text-primary); font: inherit; font-size: 12px; padding: 9px 0; }
.table-wrap { overflow: auto; }
table { width: 100%; border-collapse: collapse; font-size: 12px; }
th, td { padding: 11px 14px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
th { background: var(--bg-card-soft); color: var(--text-secondary); font-weight: 600; white-space: nowrap; }
td small { display: block; margin-top: 3px; color: var(--text-muted); }
.num { text-align: right; white-space: nowrap; }
.amount { font-weight: 700; color: #4ade80; }
.warn { color: #fbbf24 !important; font-weight: 400; }
tfoot td { font-weight: 700; background: var(--bg-card-soft); border-bottom: 0; }
.none { text-align: center; color: var(--text-muted); padding: 28px; }
.tag { display: inline-block; margin-left: 6px; padding: 1px 6px; border-radius: 8px; font-size: 10px; }
.tag--grey { color: var(--text-secondary); background: var(--bg-card-soft); border: 1px solid var(--border); }
.tag--amber { color: #fbbf24; background: rgb(245 158 11 / 14%); }
/* Breakdown stays visible on the right when the table scrolls sideways */
.action-col { position: sticky; right: 0; z-index: 1; background: var(--bg-card); box-shadow: -8px 0 8px -8px rgb(0 0 0 / 35%); }
th.action-col, tfoot .action-col { background: var(--bg-card-soft); z-index: 2; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.pager { display: flex; justify-content: flex-end; align-items: center; gap: 10px; padding: 12px 14px; font-size: 12px; color: var(--text-muted); }

@media (max-width: 1100px) {
  .filter-bar { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .filter-bar, .stats { grid-template-columns: 1fr; }
  .periods li { grid-template-columns: 1fr; gap: 2px; }
}
</style>
