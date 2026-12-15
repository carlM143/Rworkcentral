<script setup lang="ts">
// Coverage for every holiday of one type in a year at once (default: Regular Holiday),
// e.g. untick all Probationary employees and save once instead of holiday by holiday.
import { computed, onMounted, ref, watch } from 'vue'
import {
  BriefcaseBusiness, CalendarCheck2, CheckCircle2, ChevronLeft, ChevronRight,
  Filter, Info, MapPin, Search, Sparkles, UserMinus, UserPlus,
} from 'lucide-vue-next'
import { useConfirm } from '~/composables/useConfirm'
import { useHolidayCoverage } from '~/composables/admin/holiday-management/holiday-coverage/useHolidayCoverage'
import type {
  BulkCoverage,
  BulkCoverageEmployee,
} from '~/types/holiday-management/holiday-coverage/holidayCoverage'

const props = defineProps<{ initialYear: number }>()

const api = useHolidayCoverage()
const { saving } = api
const { success } = useToast()
const { confirm } = useConfirm()

const year = ref(props.initialYear)
/** null until the first load; the API then picks Regular Holiday */
const typeId = ref<number | null>(null)
const data = ref<BulkCoverage | null>(null)
const loading = ref(false)
const error = ref('')

/* Per employee: 'paid' | 'unpaid', or 'keep' for partly-paid employees not changed yet */
type Choice = 'paid' | 'unpaid' | 'keep'
const choices = ref<Record<number, Choice>>({})
const initialChoices = ref<Record<number, Choice>>({})
const holidayIds = ref<number[]>([])

const initialChoice = (emp: BulkCoverageEmployee): Choice =>
  emp.mixed ? 'keep' : emp.selected ? 'paid' : 'unpaid'

const apply = (next: BulkCoverage) => {
  data.value = next
  typeId.value = next.holiday_type_id
  const map: Record<number, Choice> = {}
  next.employees.forEach((emp) => { if (emp.in_location) map[emp.id] = initialChoice(emp) })
  choices.value = { ...map }
  initialChoices.value = map
  holidayIds.value = next.holidays.map(h => h.id)
}

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    apply((await api.fetchBulkCoverage(year.value, typeId.value)).data)
  } catch (problem) {
    data.value = null
    error.value = api.getErrorMessage(problem, 'Unable to load holidays.')
  } finally {
    loading.value = false
  }
}

onMounted(load)

// Changing the year or the type discards unsaved ticks, so ask first.
const changeFilter = async (next: { year?: number, typeId?: number }) => {
  if (changedCount.value > 0 && !(await confirm({
    title: 'Discard unsaved changes?',
    message: 'The employees you ticked or unticked have not been applied yet.',
    confirmText: 'Discard',
    variant: 'warning',
  }))) return
  if (next.year !== undefined) year.value = next.year
  if (next.typeId !== undefined) typeId.value = next.typeId
  void load()
}

/* ---------------- Holidays ---------------- */

const types = computed(() => data.value?.types ?? [])
const selectedType = computed(() => types.value.find(t => t.id === typeId.value) ?? null)
const typeLabel = computed(() => selectedType.value?.type_name ?? 'Holiday')
const holidays = computed(() => data.value?.holidays ?? [])
const todayKey = new Date().toLocaleDateString('en-CA')
const formatDate = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

const selectUpcomingOnly = () => {
  holidayIds.value = holidays.value.filter(h => h.date >= todayKey).map(h => h.id)
}
const selectAllHolidays = () => {
  holidayIds.value = holidays.value.map(h => h.id)
}

/* ---------------- Employees & filters ---------------- */

const employees = computed(() => data.value?.employees ?? [])
const search = ref('')
const filterDepartment = ref('all')
const filterType = ref('all')
const filterLocation = ref('all')

const options = (pick: (emp: BulkCoverageEmployee) => string | null | undefined) =>
  [...new Set(employees.value.map(pick).filter((v): v is string => Boolean(v?.trim())))].sort((a, b) => a.localeCompare(b))

const departmentOptions = computed(() => options(emp => emp.department))
const typeOptions = computed(() => options(emp => emp.employment_type))
const locationOptions = computed(() => options(emp => emp.location))

const filtered = computed(() => {
  const term = search.value.trim().toLowerCase()
  return employees.value.filter((emp) => {
    if (filterDepartment.value !== 'all' && emp.department !== filterDepartment.value) return false
    if (filterType.value !== 'all' && emp.employment_type !== filterType.value) return false
    if (filterLocation.value !== 'all' && emp.location !== filterLocation.value) return false
    if (!term) return true
    return `${emp.name} ${emp.emp_id} ${emp.department ?? ''} ${emp.location ?? ''}`.toLowerCase().includes(term)
  })
})
const selectable = computed(() => filtered.value.filter(emp => emp.in_location))

const page = ref(1)
const perPage = 10
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / perPage)))
const visible = computed(() => filtered.value.slice((page.value - 1) * perPage, page.value * perPage))
watch([search, filterDepartment, filterType, filterLocation, year, typeId], () => { page.value = 1 })

/* ---------------- Selection ---------------- */

const toggle = (emp: BulkCoverageEmployee) => {
  choices.value = { ...choices.value, [emp.id]: choices.value[emp.id] === 'paid' ? 'unpaid' : 'paid' }
}
const setChoice = (list: BulkCoverageEmployee[], choice: Choice) => {
  const next = { ...choices.value }
  list.forEach((emp) => { next[emp.id] = choice })
  choices.value = next
}
const setFiltered = (choice: Choice) => setChoice(selectable.value, choice)

// Every employee inside the holidays' locations, ignoring the filters
const allSelectable = computed(() => employees.value.filter(emp => emp.in_location))
const allPaid = computed(() => allSelectable.value.length > 0 && allSelectable.value.every(emp => choices.value[emp.id] === 'paid'))
const selectAllEmployees = () => setChoice(allSelectable.value, 'paid')

// Header checkbox: ticks / unticks every employee matching the filters (all pages)
const filteredPaidCount = computed(() => selectable.value.filter(emp => choices.value[emp.id] === 'paid').length)
const allFilteredPaid = computed(() => selectable.value.length > 0 && filteredPaidCount.value === selectable.value.length)
const someFilteredPaid = computed(() => filteredPaidCount.value > 0 && !allFilteredPaid.value)
const toggleAllFiltered = () => setFiltered(allFilteredPaid.value ? 'unpaid' : 'paid')

const countOf = (choice: Choice) => Object.values(choices.value).filter(c => c === choice).length
const paidCount = computed(() => countOf('paid'))
const unpaidCount = computed(() => countOf('unpaid'))
const keepCount = computed(() => countOf('keep'))
const changedCount = computed(() =>
  Object.keys(choices.value).filter(id => choices.value[Number(id)] !== initialChoices.value[Number(id)]).length,
)
const holidaysChanged = computed(() => holidayIds.value.length !== holidays.value.length)
const canSave = computed(() => !!typeId.value && !!holidayIds.value.length && !saving.value && !loading.value && (changedCount.value > 0 || holidaysChanged.value))

/* ---------------- Save ---------------- */

const save = () => {
  if (!canSave.value) return
  const count = holidayIds.value.length
  const ids = (choice: Choice) => Object.entries(choices.value).filter(([, c]) => c === choice).map(([id]) => Number(id))
  void confirm({
    title: `Apply to ${count} ${typeLabel.value}(s)?`,
    message: `The ticked employees will be paid on ${count} ${typeLabel.value}(s) in ${year.value} (only where the holiday applies to their location). ${unpaidCount.value} employee(s) will not be paid on any of them. This replaces the current coverage of those holidays.`,
    confirmText: `Apply to ${count} Holiday(s)`,
    variant: 'warning',
    // A failed save stays in the modal with its error message
    action: async () => {
      const res = await api.saveBulkCoverage({
        year: year.value,
        holiday_type_id: typeId.value!,
        holiday_ids: holidayIds.value,
        employee_ids: ids('paid'),
        keep_employee_ids: ids('keep'),
      })
      apply(res.data)
      success('Coverage Saved', res.message || `Coverage saved for ${count} holiday(s).`)
    },
  })
}
</script>

<template>
  <div class="bulk">
    <div v-if="error" class="cw-error-banner" role="alert">{{ error }}</div>

    <!-- Year + holidays -->
    <div class="cw-panel bulk-holidays">
      <div class="bulk-head">
        <div>
          <h2><CalendarCheck2 :size="17" /> {{ typeLabel }}s in {{ year }}</h2>
          <p>
            <template v-if="selectedType?.is_paid">This type is paid even when not worked. </template>
            The selection below is applied to every ticked holiday of this type at once.
          </p>
        </div>
        <div class="bulk-head-actions">
          <label class="year-field">
            <span>Holiday Type</span>
            <select
              :value="typeId ?? ''"
              :disabled="saving || loading || !types.length"
              @change="changeFilter({ typeId: Number(($event.target as HTMLSelectElement).value) })"
            >
              <option v-for="t in types" :key="t.id" :value="t.id">
                {{ t.type_name }}{{ t.is_paid ? ' (paid)' : '' }}
              </option>
            </select>
          </label>
          <label class="year-field">
            <span>Year</span>
            <input
              :value="year"
              type="number"
              min="2000"
              max="2100"
              :disabled="saving || loading"
              @change="changeFilter({ year: Number(($event.target as HTMLInputElement).value) || year })"
            >
          </label>
          <button type="button" class="cw-btn cw-primary" :disabled="!canSave" @click="save">
            <Sparkles :size="16" />
            <span>{{ saving ? 'Saving…' : `Apply to ${holidayIds.length} Holiday(s)` }}</span>
          </button>
        </div>
      </div>

      <p v-if="loading" class="bulk-muted">Loading holidays…</p>
      <p v-else-if="!holidays.length" class="bulk-muted">No active {{ typeLabel }}s in {{ year }}.</p>
      <template v-else>
        <div class="holiday-tools">
          <span>{{ holidayIds.length }} of {{ holidays.length }} selected</span>
          <button type="button" class="link-btn" @click="selectAllHolidays">Select all</button>
          <button type="button" class="link-btn" @click="selectUpcomingOnly">Upcoming only</button>
        </div>
        <div class="holiday-chips">
          <label v-for="h in holidays" :key="h.id" class="holiday-chip" :class="{ on: holidayIds.includes(h.id), past: h.date < todayKey }">
            <input v-model="holidayIds" type="checkbox" :value="h.id">
            <span>
              <strong>{{ h.holiday_name }}</strong>
              <small>{{ formatDate(h.date) }} · {{ h.type || '—' }} · {{ h.locations.length ? h.locations.join(', ') : 'All locations' }}</small>
            </span>
          </label>
        </div>
      </template>
    </div>

    <!-- Summary -->
    <div class="cw-stats">
      <div class="cw-stat"><span>Paid on all holidays</span><strong class="cw-green-text">{{ paidCount }}</strong><small>Ticked employees</small></div>
      <div class="cw-stat"><span>Not paid</span><strong>{{ unpaidCount }}</strong><small>Unticked — no pay on the selected holidays</small></div>
      <div class="cw-stat"><span>Partly paid (kept as is)</span><strong>{{ keepCount }}</strong><small>Paid on some holidays only; untouched</small></div>
    </div>

    <!-- Employees -->
    <div class="cw-panel">
      <div class="cw-panel-head">
        <div>
          <h2>Employees</h2>
          <p>Filter (e.g. Employment Type → Probationary), then use <strong>Unselect Filtered</strong> to remove them from holiday pay.</p>
        </div>
        <div class="cw-batch-actions">
          <button type="button" class="cw-btn-sm cw-outline" :disabled="!allSelectable.length || allPaid" @click="selectAllEmployees">
            <CheckCircle2 :size="13" /> Select All Employees ({{ allSelectable.length }})
          </button>
          <button type="button" class="cw-btn-sm cw-outline" :disabled="!selectable.length" @click="setFiltered('paid')">
            <UserPlus :size="13" /> Select Filtered ({{ selectable.length }})
          </button>
          <button type="button" class="cw-btn-sm cw-outline danger" :disabled="!selectable.length" @click="setFiltered('unpaid')">
            <UserMinus :size="13" /> Unselect Filtered ({{ selectable.length }})
          </button>
        </div>
      </div>

      <div class="cw-toolbar">
        <div class="cw-search">
          <Search :size="17" />
          <input v-model="search" type="text" placeholder="Search employee by name, ID, department..." aria-label="Search employees">
        </div>
        <div class="cw-filters-group">
          <div class="cw-filter">
            <Filter :size="15" />
            <select v-model="filterDepartment" aria-label="Filter by department">
              <option value="all">All Departments</option>
              <option v-for="o in departmentOptions" :key="o" :value="o">{{ o }}</option>
            </select>
          </div>
          <div class="cw-filter">
            <BriefcaseBusiness :size="15" />
            <select v-model="filterType" aria-label="Filter by employment type">
              <option value="all">All Employment Types</option>
              <option v-for="o in typeOptions" :key="o" :value="o">{{ o }}</option>
            </select>
          </div>
          <div class="cw-filter">
            <MapPin :size="15" />
            <select v-model="filterLocation" aria-label="Filter by work location">
              <option value="all">All Locations</option>
              <option v-for="o in locationOptions" :key="o" :value="o">{{ o }}</option>
            </select>
          </div>
        </div>
      </div>

      <div class="cw-overflow">
        <table class="cw-table">
          <thead>
            <tr>
              <th class="cw-check-col">
                <input
                  type="checkbox"
                  :checked="allFilteredPaid"
                  :indeterminate.prop="someFilteredPaid"
                  :disabled="!selectable.length"
                  :title="allFilteredPaid ? 'Unselect all listed employees' : 'Select all listed employees'"
                  :aria-label="allFilteredPaid ? 'Unselect all listed employees' : 'Select all listed employees'"
                  @change="toggleAllFiltered"
                >
              </th>
              <th>Employee Name</th>
              <th>Department</th>
              <th>Employment Type</th>
              <th>Work Location</th>
              <th>Holiday Pay</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="emp in visible" :key="emp.id" :class="{ 'cw-row-selected': choices[emp.id] === 'paid' }">
              <td class="cw-check-col">
                <input
                  type="checkbox"
                  :checked="choices[emp.id] === 'paid'"
                  :indeterminate.prop="choices[emp.id] === 'keep'"
                  :disabled="!emp.in_location"
                  :aria-label="`Include ${emp.name}`"
                  @change="toggle(emp)"
                >
              </td>
              <td><strong class="cw-emp-name">{{ emp.name }}</strong></td>
              <td>{{ emp.department || '—' }}</td>
              <td>{{ emp.employment_type || '—' }}</td>
              <td>
                <span class="cw-loc-tag" :class="{ 'is-outside': !emp.in_location }"><MapPin :size="12" /> {{ emp.location || 'No Location' }}</span>
              </td>
              <td>
                <span v-if="!emp.in_location" class="cw-coverage-badge is-out-loc" title="None of the holidays apply to this location">Outside Locations</span>
                <span v-else-if="choices[emp.id] === 'paid'" class="cw-coverage-badge is-covered"><CheckCircle2 :size="13" /> Paid</span>
                <span v-else-if="choices[emp.id] === 'keep'" class="cw-coverage-badge is-partial">Partly paid ({{ emp.paid_holidays }}/{{ emp.applicable_holidays }})</span>
                <span v-else class="cw-coverage-badge is-not-selected">Not Paid</span>
              </td>
            </tr>
            <tr v-if="!visible.length">
              <td colspan="6" class="cw-empty">
                <div class="cw-empty-box"><Info :size="20" /><p>{{ loading ? 'Loading employees…' : 'No employees match your filters.' }}</p></div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="cw-pagination">
      <div class="cw-pagination-info">
        Showing <strong>{{ filtered.length ? (page - 1) * perPage + 1 : 0 }}–{{ Math.min(page * perPage, filtered.length) }}</strong> of <strong>{{ filtered.length }}</strong> employees
      </div>
      <div class="cw-pagination-controls">
        <button type="button" class="cw-page-arrow" aria-label="Previous page" :disabled="page === 1" @click="page--"><ChevronLeft :size="16" /></button>
        <span class="cw-page-indicator">Page <strong>{{ page }}</strong> of <strong>{{ totalPages }}</strong></span>
        <button type="button" class="cw-page-arrow" aria-label="Next page" :disabled="page === totalPages" @click="page++"><ChevronRight :size="16" /></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Same look as the single-holiday view on the Holiday Coverage page */
.bulk { color: var(--text-primary, #f1f5f9); }
.bulk p { margin: 0; color: var(--text-secondary, #94a3b8); font-size: 13px; }
.cw-error-banner { padding: 12px 16px; margin-bottom: 16px; border: 1px solid rgba(239, 68, 68, .4); border-radius: 8px; background: rgba(239, 68, 68, .12); color: #ef4444; font-size: 12px; font-weight: 550; }
.cw-panel { margin-bottom: 20px; overflow: hidden; border: 1px solid var(--border, #1e293b); border-radius: 12px; background: var(--bg-card, #0f172a); }
.bulk-holidays { padding: 18px 20px; }
.bulk-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 14px; margin-bottom: 14px; }
.bulk-head h2 { display: flex; align-items: center; gap: 8px; margin: 0 0 4px; font-size: 16px; }
.bulk-head h2 svg { color: var(--primary, #246bfd); }
.bulk-head-actions { display: flex; align-items: flex-end; gap: 10px; }
.year-field { display: flex; flex-direction: column; gap: 6px; color: var(--text-secondary, #94a3b8); font-size: 11px; font-weight: 650; letter-spacing: .5px; text-transform: uppercase; }
.year-field select { min-width: 220px; padding: 9px 12px; border: 1px solid var(--border, #1e293b); border-radius: 8px; outline: none; background: var(--bg-card-soft, #1e293b); color: var(--text-primary, #f1f5f9); font: inherit; font-size: 13px; text-transform: none; letter-spacing: 0; cursor: pointer; color-scheme: light dark; }
.year-field input { width: 100px; padding: 9px 12px; border: 1px solid var(--border, #1e293b); border-radius: 8px; outline: none; background: var(--bg-card-soft, #1e293b); color: var(--text-primary, #f1f5f9); font: inherit; font-size: 13px; }
.bulk-muted { color: var(--text-muted, #94a3b8) !important; font-size: 12px !important; }
.holiday-tools { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; color: var(--text-secondary, #94a3b8); font-size: 12px; }
.link-btn { padding: 0; border: 0; background: none; color: var(--primary, #246bfd); font: inherit; font-size: 12px; font-weight: 650; cursor: pointer; }
.holiday-chips { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
.holiday-chip { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border: 1px solid var(--border, #1e293b); border-radius: 9px; background: var(--bg-card-soft, #1e293b); cursor: pointer; }
.holiday-chip.on { border-color: var(--primary, #246bfd); background: rgba(36, 107, 253, .08); }
.holiday-chip.past { opacity: .7; }
.holiday-chip input { margin-top: 2px; accent-color: var(--primary, #246bfd); }
.holiday-chip strong { display: block; font-size: 12px; }
.holiday-chip small { color: var(--text-secondary, #94a3b8); font-size: 11px; }

.cw-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 16px; border: 1px solid transparent; border-radius: 8px; font-size: 12px; font-weight: 650; white-space: nowrap; cursor: pointer; }
.cw-primary { background: var(--primary, #246bfd); color: #fff; }
.cw-primary:disabled { opacity: .55; cursor: not-allowed; }
.cw-outline { border: 1px solid var(--border, #1e293b); background: var(--bg-card, #0f172a); color: var(--text-primary, #f1f5f9); }
.cw-btn-sm { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer; }
.cw-btn-sm:disabled { opacity: .5; cursor: not-allowed; }
.cw-btn-sm.danger { border-color: rgba(239, 68, 68, .45); color: #f87171; }

.cw-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-bottom: 20px; }
.cw-stat { padding: 18px 20px; border: 1px solid var(--border, #1e293b); border-radius: 12px; background: var(--bg-card, #0f172a); }
.cw-stat > span { display: block; color: var(--text-secondary, #94a3b8); font-size: 12px; font-weight: 550; }
.cw-stat strong { display: block; margin: 8px 0 3px; font-size: 28px; font-weight: 750; line-height: 1.2; }
.cw-stat small { color: var(--text-secondary, #94a3b8); font-size: 11px; }
.cw-green-text { color: #34d399 !important; }

.cw-panel-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; padding: 18px 20px; border-bottom: 1px solid var(--border, #1e293b); }
.cw-panel-head h2 { margin: 0 0 4px; font-size: 16px; }
.cw-batch-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.cw-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 20px; border-bottom: 1px solid var(--border, #1e293b); }
.cw-search { position: relative; display: flex; flex: 1; align-items: center; min-width: 240px; }
.cw-search svg { position: absolute; left: 12px; color: var(--text-secondary, #94a3b8); }
.cw-search input { width: 100%; padding: 9px 12px 9px 36px; border: 1px solid var(--border, #1e293b); border-radius: 8px; outline: none; background: var(--bg-card-soft, #1e293b); color: var(--text-primary, #f1f5f9); font-size: 12px; }
.cw-filters-group { display: flex; flex-wrap: wrap; gap: 10px; }
.cw-filter { position: relative; display: flex; align-items: center; }
.cw-filter svg { position: absolute; left: 10px; color: var(--text-secondary, #94a3b8); pointer-events: none; }
.cw-filter select { padding: 8px 12px 8px 30px; border: 1px solid var(--border, #1e293b); border-radius: 8px; outline: none; background: var(--bg-card-soft, #1e293b); color: var(--text-primary, #f1f5f9); font-size: 12px; cursor: pointer; color-scheme: light dark; }

.cw-overflow { width: 100%; overflow-x: auto; }
.cw-table { width: 100%; border-collapse: collapse; font-size: 12px; text-align: left; }
.cw-table thead tr { border-bottom: 1px solid var(--border, #1e293b); background: var(--bg-card-soft, #1e293b); }
.cw-table th { padding: 12px 16px; color: var(--text-secondary, #94a3b8); font-size: 11px; font-weight: 700; letter-spacing: .5px; text-transform: uppercase; white-space: nowrap; }
.cw-table td { padding: 13px 16px; border-bottom: 1px solid var(--border, #1e293b); vertical-align: middle; }
.cw-check-col { width: 44px; text-align: center; }
.cw-check-col input { width: 16px; height: 16px; accent-color: var(--primary, #246bfd); cursor: pointer; }
.cw-check-col input:disabled { opacity: .35; cursor: not-allowed; }
.cw-emp-name { font-size: 13px; }
.cw-loc-tag { display: inline-flex; align-items: center; gap: 5px; color: var(--text-secondary, #cbd5e1); }
.cw-loc-tag.is-outside { opacity: .7; }
.cw-row-selected { background: rgba(36, 107, 253, .04); }
.cw-coverage-badge { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 650; white-space: nowrap; }
.cw-coverage-badge.is-covered { border: 1px solid rgba(16, 185, 129, .28); background: rgba(16, 185, 129, .14); color: #34d399; }
.cw-coverage-badge.is-partial { border: 1px solid rgba(245, 158, 11, .3); background: rgba(245, 158, 11, .12); color: #fbbf24; }
.cw-coverage-badge.is-out-loc { border: 1px solid rgba(239, 68, 68, .25); background: rgba(239, 68, 68, .12); color: #f87171; }
.cw-coverage-badge.is-not-selected { border: 1px solid rgba(148, 163, 184, .2); background: rgba(148, 163, 184, .1); color: #94a3b8; }
.cw-empty { padding: 40px !important; text-align: center; }
.cw-empty-box { display: flex; flex-direction: column; align-items: center; gap: 8px; color: var(--text-secondary, #94a3b8); }

.cw-pagination { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; padding: 14px 20px; border: 1px solid var(--border, #1e293b); border-radius: 12px; background: var(--bg-card, #0f172a); }
.cw-pagination-info, .cw-page-indicator { color: var(--text-secondary, #94a3b8); font-size: 12px; }
.cw-pagination-controls { display: flex; align-items: center; gap: 8px; }
.cw-page-arrow { display: flex; width: 32px; height: 32px; align-items: center; justify-content: center; border: 1px solid var(--border, #1e293b); border-radius: 7px; background: var(--bg-card-soft, #1e293b); color: var(--text-primary, #f1f5f9); cursor: pointer; }
.cw-page-arrow:disabled { opacity: .4; cursor: not-allowed; }
@media (max-width: 960px) { .cw-stats { grid-template-columns: 1fr; } }
</style>
