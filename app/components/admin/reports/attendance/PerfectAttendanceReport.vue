<!--
  Perfect Attendance: Month → Company → Location → Generate.
  Lists active employees who were present on every scheduled working day of the month
  with no late, undertime, absence, leave or missing time-in/out.
-->
<script setup lang="ts">
import { Award, CalendarDays, Download, Info, Search, Sparkles, UserX } from 'lucide-vue-next'
import { usePerfectAttendance } from '~/composables/admin/reports/usePerfectAttendance'
import type {
  NotQualifiedEmployee,
  PerfectAttendanceEmployee,
  PerfectAttendanceFilters,
  PerfectAttendanceOption,
  PerfectAttendanceResult,
} from '~/types/reports/attendance/perfectAttendance'

const { getCompanies, getLocations, generate } = usePerfectAttendance()
const { can } = useAuth()
const toast = useToast()

const canExport = computed(() => can('reports', 'attendance.export'))

// ── Filters ──────────────────────────────────────────────
const monthValue = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const thisMonth = monthValue(new Date())
// Default: last month (already complete)
const lastMonth = monthValue(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1))

const filters = reactive<PerfectAttendanceFilters>({ month: lastMonth, companyId: null, locationId: null })

const companies = ref<PerfectAttendanceOption[]>([])
const locations = ref<PerfectAttendanceOption[]>([])
const loadingOptions = ref(false)
const loadingLocations = ref(false)

const errorText = (e: unknown) => {
  const err = e as { data?: { message?: string, errors?: Record<string, string[]> } }
  return Object.values(err?.data?.errors ?? {}).flat()[0] || err?.data?.message || 'Something went wrong. Please try again.'
}

onMounted(async () => {
  loadingOptions.value = true
  try {
    companies.value = await getCompanies()
    if (companies.value.length === 1) filters.companyId = companies.value[0]!.id
  } catch (e) {
    toast.error('Could not load companies', errorText(e))
  } finally {
    loadingOptions.value = false
  }
})

// Locations depend on the company
watch(() => filters.companyId, async (companyId) => {
  filters.locationId = null
  locations.value = []
  if (!companyId) return
  loadingLocations.value = true
  try {
    locations.value = await getLocations(companyId)
  } catch (e) {
    toast.error('Could not load locations', errorText(e))
  } finally {
    loadingLocations.value = false
  }
})

// ── Generate ─────────────────────────────────────────────
const result = ref<PerfectAttendanceResult | null>(null)
const generating = ref(false)
const error = ref('')
/** Names shown in the result header (the filters may change after generating) */
const generatedFor = ref({ company: '', location: '' })

const canGenerate = computed(() => !!filters.month && !!filters.companyId && !generating.value)

const run = async () => {
  if (!canGenerate.value) return
  generating.value = true
  error.value = ''
  try {
    result.value = await generate({ ...filters })
    generatedFor.value = {
      company: companies.value.find(c => c.id === filters.companyId)?.name ?? '',
      location: locations.value.find(l => l.id === filters.locationId)?.name ?? 'All locations',
    }
    tab.value = 'perfect'
    search.value = ''
  } catch (e) {
    error.value = errorText(e)
  } finally {
    generating.value = false
  }
}

// ── Results ──────────────────────────────────────────────
const tab = ref<'perfect' | 'notQualified'>('perfect')
const search = ref('')

const matches = (e: PerfectAttendanceEmployee) => {
  const q = search.value.trim().toLowerCase()
  return !q || [e.employeeName, e.employeeNumber, e.department, e.position].some(v => v.toLowerCase().includes(q))
}
const perfectRows = computed(() => (result.value?.perfect ?? []).filter(matches))
const notQualifiedRows = computed<NotQualifiedEmployee[]>(() => (result.value?.notQualified ?? []).filter(matches))

const hours = (minutes: number) => (minutes / 60).toLocaleString(undefined, { maximumFractionDigits: 1 })
const formatDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

const rate = computed(() => {
  const t = result.value?.totals
  return t?.employees ? Math.round((t.perfect / t.employees) * 100) : 0
})

// ── Export (Excel) ───────────────────────────────────────
const exporting = ref(false)
const exportList = async () => {
  if (!result.value || exporting.value) return
  exporting.value = true
  try {
    const r = result.value
    const ExcelJS = (await import('exceljs')).default
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Perfect attendance')
    sheet.addRows([
      ['Perfect Attendance', monthLabel(r.month)],
      ['Company', generatedFor.value.company],
      ['Location', generatedFor.value.location],
      ['Period checked', `${r.period.start} to ${r.period.end}${r.monthComplete ? '' : ' (month in progress)'}`],
      ['Result', `${r.totals.perfect} of ${r.totals.employees} active employees`],
      [],
    ])
    const header = sheet.addRow(['Employee ID', 'Employee', 'Department', 'Location', 'Position', 'Scheduled days', 'Days present', 'Hours worked'])
    header.font = { bold: true }
    r.perfect.forEach(e => sheet.addRow([e.employeeNumber, e.employeeName, e.department, e.location, e.position, e.scheduledDays, e.presentDays, Number((e.workedMinutes / 60).toFixed(2))]))
    sheet.columns.forEach((c, i) => { c.width = i === 1 ? 32 : 20 })

    const blob = new Blob([await workbook.xlsx.writeBuffer() as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `perfect-attendance-${r.month}.xlsx`
    link.click()
    URL.revokeObjectURL(url)
  } catch (e) {
    toast.error('Export failed', errorText(e))
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="perfect">
    <!-- Step filters -->
    <form class="card filter-bar" @submit.prevent="run">
      <label class="field">
        <span><b>1</b> Month</span>
        <input v-model="filters.month" type="month" :max="thisMonth" required>
      </label>

      <label class="field">
        <span><b>2</b> Company</span>
        <select v-model="filters.companyId" :disabled="loadingOptions" required>
          <option :value="null" disabled>{{ loadingOptions ? 'Loading…' : 'Select company' }}</option>
          <option v-for="c in companies" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>

      <label class="field">
        <span><b>3</b> Location</span>
        <select v-model="filters.locationId" :disabled="!filters.companyId || loadingLocations">
          <option :value="null">{{ loadingLocations ? 'Loading…' : 'All locations' }}</option>
          <option v-for="l in locations" :key="l.id" :value="l.id">{{ l.name }}</option>
        </select>
      </label>

      <AppButton type="submit" :icon="Sparkles" :disabled="!canGenerate">
        {{ generating ? 'Generating…' : 'Generate' }}
      </AppButton>
    </form>

    <p class="rule">
      <Info :size="14" />
      Perfect attendance = present on every scheduled working day of the month, with no late, undertime,
      absence, leave or missing time-in/out. Rest days and non-working holidays are not counted.
      Only active employees employed for the whole month qualify.
    </p>

    <p v-if="error" class="alert" role="alert">{{ error }}</p>

    <!-- Empty state -->
    <div v-if="!result && !generating" class="card empty">
      <Award :size="36" />
      <strong>Choose a month and company, then click Generate</strong>
      <span>Employees with complete attendance will be listed here.</span>
    </div>

    <div v-if="generating && !result" class="card empty">
      <span>Checking attendance records…</span>
    </div>

    <template v-if="result">
      <!-- Summary -->
      <section class="card summary" :class="{ dim: generating }">
        <div class="summary-main">
          <div class="badge"><Award :size="26" /></div>
          <div>
            <h2>{{ result.totals.perfect }} of {{ result.totals.employees }} employees have perfect attendance</h2>
            <p>
              <CalendarDays :size="13" />
              {{ monthLabel(result.month) }} · {{ generatedFor.company }} · {{ generatedFor.location }}
            </p>
          </div>
        </div>
        <div class="summary-stats">
          <div><strong>{{ rate }}%</strong><span>Perfect rate</span></div>
          <div><strong>{{ result.totals.notQualified }}</strong><span>Not qualified</span></div>
        </div>
      </section>

      <p v-if="!result.monthComplete" class="alert warn">
        This month is still in progress: attendance was checked from {{ formatDate(result.period.start) }}
        to {{ formatDate(result.period.end) }}. Generate again after the month ends for the final list.
      </p>

      <!-- List -->
      <section class="card list">
        <header class="list-head">
          <div class="tabs" role="tablist">
            <button type="button" role="tab" :aria-selected="tab === 'perfect'" :class="{ active: tab === 'perfect' }" @click="tab = 'perfect'">
              <Award :size="14" /> Perfect attendance <em>{{ result.totals.perfect }}</em>
            </button>
            <button type="button" role="tab" :aria-selected="tab === 'notQualified'" :class="{ active: tab === 'notQualified' }" @click="tab = 'notQualified'">
              <UserX :size="14" /> Not qualified <em>{{ result.totals.notQualified }}</em>
            </button>
          </div>
          <div class="list-tools">
            <label class="search">
              <Search :size="14" />
              <input v-model="search" type="search" placeholder="Search employee, ID, department">
            </label>
            <AppButton
              v-if="canExport && tab === 'perfect'"
              variant="secondary"
              size="sm"
              :icon="Download"
              :disabled="exporting || !result.perfect.length"
              @click="exportList"
            >
              {{ exporting ? 'Exporting…' : 'Export' }}
            </AppButton>
          </div>
        </header>

        <div class="table-wrap">
          <table v-if="tab === 'perfect'">
            <thead>
              <tr>
                <th>Employee</th><th>Department</th><th>Location</th><th>Position</th>
                <th class="num">Scheduled days</th><th class="num">Days present</th><th class="num">Hours worked</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="e in perfectRows" :key="e.id">
                <td><strong>{{ e.employeeName }}</strong><small>{{ e.employeeNumber }}</small></td>
                <td>{{ e.department }}</td>
                <td>{{ e.location }}</td>
                <td>{{ e.position }}</td>
                <td class="num">{{ e.scheduledDays }}</td>
                <td class="num">{{ e.presentDays }}</td>
                <td class="num">{{ hours(e.workedMinutes) }}</td>
              </tr>
              <tr v-if="!perfectRows.length">
                <td colspan="7" class="none">
                  {{ search ? 'No employees match your search.' : 'No employee has perfect attendance for this month.' }}
                </td>
              </tr>
            </tbody>
          </table>

          <table v-else>
            <thead>
              <tr><th>Employee</th><th>Department</th><th>Location</th><th>Reason</th></tr>
            </thead>
            <tbody>
              <tr v-for="e in notQualifiedRows" :key="e.id">
                <td><strong>{{ e.employeeName }}</strong><small>{{ e.employeeNumber }}</small></td>
                <td>{{ e.department }}</td>
                <td>{{ e.location }}</td>
                <td><span v-for="r in e.reasons" :key="r" class="chip">{{ r }}</span></td>
              </tr>
              <tr v-if="!notQualifiedRows.length">
                <td colspan="4" class="none">
                  {{ search ? 'No employees match your search.' : 'Everyone qualified.' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.perfect { display: grid; gap: 14px; color: var(--text-primary); }
.card { border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); padding: 16px; min-width: 0; }

.filter-bar { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto; gap: 12px; align-items: end; }
.field { display: grid; gap: 6px; font-size: 12px; color: var(--text-secondary); min-width: 0; }
.field span { display: flex; align-items: center; gap: 6px; font-weight: 600; }
.field b { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: var(--primary); color: #fff; font-size: 11px; }
.field input, .field select { font: inherit; font-size: 13px; color: var(--text-primary); background: var(--bg-card-soft); border: 1px solid var(--border); border-radius: 8px; padding: 9px 11px; min-height: 40px; width: 100%; box-sizing: border-box; }
.field select:disabled { opacity: .6; }

.rule { display: flex; gap: 8px; align-items: flex-start; margin: 0; font-size: 12px; line-height: 1.5; color: var(--text-muted); }
.rule svg { flex: none; margin-top: 2px; }

.alert { margin: 0; padding: 10px 14px; border-radius: 10px; font-size: 13px; color: var(--red, #ef4444); background: color-mix(in srgb, var(--red, #ef4444) 10%, transparent); }
.alert.warn { color: var(--orange, #d97706); background: color-mix(in srgb, var(--orange, #d97706) 10%, transparent); }

.empty { display: grid; justify-items: center; gap: 6px; padding: 48px 16px; text-align: center; color: var(--text-muted); font-size: 13px; }
.empty svg { color: var(--primary); opacity: .7; }
.empty strong { color: var(--text-primary); font-size: 14px; }

.summary { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; transition: opacity .2s; }
.summary.dim { opacity: .5; }
.summary-main { display: flex; gap: 14px; align-items: center; min-width: 0; }
.badge { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 12px; flex: none; color: #16a34a; background: color-mix(in srgb, #16a34a 14%, transparent); }
.summary h2 { margin: 0 0 4px; font-size: 16px; }
.summary p { margin: 0; display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-muted); }
.summary-stats { display: flex; gap: 24px; }
.summary-stats div { display: grid; text-align: right; }
.summary-stats strong { font-size: 20px; }
.summary-stats span { font-size: 11px; color: var(--text-muted); }

.list { padding: 0; overflow: hidden; }
.list-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 12px 14px; border-bottom: 1px solid var(--border); }
.tabs { display: flex; gap: 4px; background: var(--bg-card-soft); border-radius: 9px; padding: 3px; }
.tabs button { display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; color: var(--text-secondary); font: inherit; font-size: 12px; font-weight: 600; padding: 7px 12px; border-radius: 7px; cursor: pointer; }
.tabs button.active { background: var(--bg-card); color: var(--text-primary); box-shadow: 0 1px 2px #0002; }
.tabs em { font-style: normal; font-size: 11px; padding: 1px 7px; border-radius: 10px; background: var(--border); }
.list-tools { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.search { display: flex; align-items: center; gap: 6px; border: 1px solid var(--border); border-radius: 8px; padding: 0 10px; background: var(--bg-card-soft); color: var(--text-muted); }
.search input { border: 0; outline: 0; background: none; color: var(--text-primary); font: inherit; font-size: 12px; padding: 8px 0; width: 230px; max-width: 50vw; }

.table-wrap { overflow: auto; max-height: 62vh; }
table { width: 100%; border-collapse: collapse; font-size: 12px; }
th, td { text-align: left; padding: 11px 14px; border-bottom: 1px solid var(--border); vertical-align: top; }
th { position: sticky; top: 0; background: var(--bg-card-soft); white-space: nowrap; font-weight: 600; color: var(--text-secondary); z-index: 1; }
td small { display: block; margin-top: 3px; color: var(--text-muted); }
.num { text-align: right; }
.none { text-align: center; color: var(--text-muted); padding: 28px; }
.chip { display: inline-block; margin: 0 6px 4px 0; padding: 2px 8px; border-radius: 10px; font-size: 11px; color: var(--orange, #d97706); background: color-mix(in srgb, var(--orange, #d97706) 12%, transparent); }

@media (max-width: 900px) {
  .filter-bar { grid-template-columns: 1fr 1fr; }
  .summary-stats div { text-align: left; }
}
@media (max-width: 560px) {
  .filter-bar { grid-template-columns: 1fr; }
}
</style>
