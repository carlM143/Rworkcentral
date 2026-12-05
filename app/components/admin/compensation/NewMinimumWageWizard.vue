<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronRight, MapPin } from 'lucide-vue-next'
import {
  peso,
  useWageOrders,
  wageApiError,
  type RegionalRates,
  type WageEmployee,
  type WageMeta,
} from '~/composables/admin/compensation/useWageOrders'

/**
 * "+ New Minimum Wage" (page: /admin/settings/compensation/wage-adjustments/new):
 * the only way to record a new regional minimum wage.
 *
 *   1. Region & rate  pick the region, then ONE wage classification (radio);
 *                     its current minimum is already filled in. Type either
 *                     the increase or the new daily minimum.
 *   2. Employees      employees below the new minimum only (grouped by department)
 *   3. Confirm        publishes the wage order and creates the wage adjustments
 *
 * A draft wage order is saved when leaving step 1 to list the employees; it is
 * deleted if HR goes back or cancels before confirming.
 */
const emit = defineEmits<{ close: [], done: [message: string] }>()

/** Opened from Regional Rates › Update / Set minimum: start with this region and classification. */
const props = defineProps<{ initialRegion?: string, initialClassification?: string }>()

/** Step shown in the address bar (?step=), so each step is its own page. */
const stepModel = defineModel<number>('step', { default: 1 })

const api = useWageOrders()

const step = ref<1 | 2 | 3>(1)
watch(step, v => { stepModel.value = v })
// Browser Back / Forward between steps
watch(stepModel, (v) => {
  if (v === step.value) return
  if (v < step.value) void goBackTo(v as 1 | 2)
  else stepModel.value = step.value // forward only with the buttons
})
const loading = ref(true)
const busy = ref(false)
const error = ref('')

const meta = ref<WageMeta | null>(null)
const regional = ref<RegionalRates | null>(null)

onMounted(async () => {
  try {
    const [m, r] = await Promise.all([api.meta(), api.regionalRates()])
    meta.value = m.data
    regional.value = r.data
    const start = regions.value.find(r => r.code === props.initialRegion)
    if (start) {
      pickRegion(start)
      if (props.initialClassification && start.classifications.some(c => c.key === props.initialClassification)) {
        classKey.value = props.initialClassification
      }
      // Opened from a minimum card (Wage Adjustments): go straight to the employees
      if (selectedClass.value?.orderId) {
        direct.value = true
        loading.value = false
        await createDraftAndList()
      }
    } else if (regions.value.length === 1) {
      // Only one region with employees: choose it right away.
      pickRegion(regions.value[0]!)
    }
  } catch (err) {
    error.value = wageApiError(err, 'Unable to load regions.').message
  } finally {
    loading.value = false
  }
})

// =====================================================
// STEP 1: REGION
// =====================================================

interface RegionOption {
  code: string
  name: string
  employees: number
  locations: string[]
  /** listed = has a minimum in this region (Regional Rates) or a location uses it */
  classifications: {
    key: string, name: string, current: number | null, employees: number, listed: boolean,
    orderId: number | null, orderNo: string | null, effective: string | null
  }[]
}

const regions = computed<RegionOption[]>(() => {
  if (!regional.value) return []
  const map = new Map<string, RegionOption>()

  for (const loc of regional.value.locations) {
    if (!loc.region_code || !loc.active) continue
    const entry = map.get(loc.region_code) ?? {
      code: loc.region_code,
      name: loc.region_name ?? loc.region_code,
      employees: 0,
      locations: [],
      classifications: [],
    }
    entry.employees += loc.employees
    entry.locations.push(loc.name)
    map.set(loc.region_code, entry)
  }

  // Every wage classification (Compensation › wage order classifications),
  // with the region's current minimum and how many employees it covers.
  const all = meta.value?.classifications ?? []
  for (const entry of map.values()) {
    entry.classifications = all.map(c => {
      const rate = regional.value!.rates.find(r => r.region_code === entry.code && r.classification === c.key)
      const employees = regional.value!.locations
        .filter(l => l.active && l.region_code === entry.code && (l.wage_classification ?? 'non_agriculture') === c.key)
        .reduce((sum, l) => sum + l.employees, 0)
      const hasRate = !!(rate?.current || rate?.next)
      return {
        key: c.key, name: c.name, current: rate?.current?.daily_rate ?? null, employees, listed: hasRate || employees > 0,
        orderId: rate?.current?.wage_order_id ?? null, orderNo: rate?.current?.order_no ?? null, effective: rate?.current?.effective_date ?? null,
      }
    })
  }

  return [...map.values()].sort((a, b) => b.employees - a.employees)
})

const region = ref<RegionOption | null>(null)

// =====================================================
// STEP 2: NEW RATES
// =====================================================

const today = new Date().toISOString().slice(0, 10)
const form = reactive({
  effective_date: today,
  order_no: '',
  showOrderNo: false,
  rates: {} as Record<string, number | ''>,     // new daily minimum
  increases: {} as Record<string, number | ''>, // amount added to the current minimum
})

const round2 = (v: number) => Math.round(v * 100) / 100

/** The one classification this wage order changes (radio). */
const classKey = ref<string | null>(null)

/** Classifications of the region in Regional Rates; the others only after "Add classification". */
const showOtherClasses = ref(false)
const listedClasses = computed(() => (region.value?.classifications ?? []).filter(c => c.current !== null))
const otherClasses = computed(() => (region.value?.classifications ?? []).filter(c => !c.listed && c.key !== classKey.value))

const pickRegion = (r: RegionOption) => {
  if (region.value?.code === r.code) return
  region.value = r
  form.rates = Object.fromEntries(r.classifications.map(c => [c.key, '']))
  form.increases = Object.fromEntries(r.classifications.map(c => [c.key, '']))
  form.order_no = ''
  error.value = ''
  showOtherClasses.value = false
  // Start with the region's classification that covers the most employees
  // Classifications with a minimum (Regional Rates); the one covering the most employees first
  const withMinimum = r.classifications.filter(c => c.current !== null)
  classKey.value = [...withMinimum].sort((a, b) => b.employees - a.employees)[0]?.key ?? null
}

const pickClass = (key: string) => {
  classKey.value = key
  error.value = ''
}

const addClass = (key: string) => {
  pickClass(key)
  showOtherClasses.value = false
}

const rateRows = computed(() => (region.value?.classifications ?? []).filter(c => c.key === classKey.value))

/** Typed the increase: new minimum = current + increase. */
const onIncrease = (key: string, current: number | null, raw: string) => {
  const v = raw === '' ? '' : Number(raw)
  form.increases[key] = v
  form.rates[key] = v === '' || current === null ? '' : round2(current + v)
}

/** Typed the new minimum: increase = new − current. */
const onRate = (key: string, current: number | null, raw: string) => {
  const v = raw === '' ? '' : Number(raw)
  form.rates[key] = v
  form.increases[key] = v === '' || current === null ? '' : round2(v - current)
}

const rateProblem = (c: { key: string, current: number | null }) => {
  const v = Number(form.rates[c.key])
  if (form.rates[c.key] === '' || !v || v <= 0) return 'Enter the increase or the new daily minimum.'
  if (c.current !== null && v <= c.current) return 'The new minimum must be higher than the current one.'
  return ''
}

const rateErrors = computed(() => rateRows.value.filter(c => rateProblem(c)).map(c => c.key))

const canContinue = computed(() => !!region.value && !!selectedClass.value?.orderId)

const defaultOrderNo = computed(() =>
  region.value ? `${region.value.code}-${form.effective_date.replace(/-/g, '')}` : '',
)

const draftId = ref<number | null>(null)
const people = ref<WageEmployee[]>([])
const chosen = reactive(new Map<number, number>()) // employee_id → new salary

const createDraftAndList = async () => {
  const cls = selectedClass.value
  if (!region.value || !cls?.orderId) {
    error.value = 'Choose a region and a classification with a minimum.'
    return
  }
  busy.value = true
  error.value = ''
  try {
    const list = await api.employees(cls.orderId)
    people.value = list.data
    chosen.clear()
    // Below the minimum: pre-selected
    list.data
      .filter(e => e.status === 'below' && !e.blocked_reason && e.suggested_salary)
      .forEach(e => chosen.set(e.employee_id, e.suggested_salary!))
    step.value = 2
  } catch (err) {
    const e = wageApiError(err, 'Unable to prepare the wage order.')
    error.value = e.errors.order_no
      ? 'This wage order number is already used. Type a different one, or leave it blank to number it automatically.'
      : e.message
  } finally {
    busy.value = false
  }
}

/**
 * Save the draft wage order. With the number left blank, a free one is
 * chosen: XI-20261203, then XI-20261203-2, -3 ... if it is already used.
 */
const storeDraft = async () => {
  const typed = form.order_no.trim()
  const base = typed || defaultOrderNo.value

  for (let n = 1; n <= 20; n++) {
    const orderNo = typed || n === 1 ? base : `${base}-${n}`
    try {
      return await saveDraft(orderNo)
    } catch (err) {
      const duplicate = !!wageApiError(err, '').errors.order_no
      if (!duplicate || typed) throw err
    }
  }
  throw new Error('No free wage order number.')
}

const saveDraft = (orderNo: string) => {
  if (!region.value) throw new Error('Choose a region first.')
  return api.store({
      region_code: region.value.code,
      order_no: orderNo,
      title: `Minimum wage increase — ${region.value.name} (${rateRows.value[0]?.name ?? ''})`,
      effective_date: form.effective_date,
      issued_date: null,
      published_date: null,
      source: null,
      remarks: 'Created with New Minimum Wage.',
      rates: rateRows.value.map(c => ({
        classification: c.key,
        daily_rate: Number(form.rates[c.key]),
        cola: 0,
        previous_rate: c.current,
        notes: null,
      })),
    })
}

// =====================================================
// STEP 3: EMPLOYEES
// =====================================================

const below = computed(() => people.value.filter(e => e.status === 'below' && !e.blocked_reason))
const above = computed(() => people.value.filter(e => (e.status === 'at' || e.status === 'above') && !e.blocked_reason && (e.suggested_salary ?? 0) > (e.current_salary ?? 0)))
const blocked = computed(() => people.value.filter(e => !!e.blocked_reason))

const toggle = (e: WageEmployee) => {
  if (chosen.has(e.employee_id)) chosen.delete(e.employee_id)
  else if (e.suggested_salary) chosen.set(e.employee_id, e.suggested_salary)
}

const skippedBelow = computed(() => below.value.filter(e => !chosen.has(e.employee_id)).length)

// Employees grouped by department: one check selects the whole department.
interface DepartmentGroup {
  key: string
  name: string
  people: WageEmployee[]
  belowCount: number
}

const departmentGroups = computed<DepartmentGroup[]>(() => {
  const map = new Map<string, DepartmentGroup>()
  // Only employees below the new minimum
  for (const e of below.value) {
    const key = String(e.department_id ?? 'none')
    const group = map.get(key) ?? { key, name: e.department ?? 'No department', people: [], belowCount: 0 }
    group.people.push(e)
    if (e.status === 'below') group.belowCount++
    map.set(key, group)
  }
  // Departments with employees below the minimum first, then by name.
  return [...map.values()]
    .map(g => ({ ...g, people: g.people.sort((a, b) => (a.status === 'below' ? 0 : 1) - (b.status === 'below' ? 0 : 1) || a.name.localeCompare(b.name)) }))
    .sort((a, b) => (b.belowCount > 0 ? 1 : 0) - (a.belowCount > 0 ? 1 : 0) || a.name.localeCompare(b.name))
})

const chosenIn = (g: DepartmentGroup) => g.people.filter(e => chosen.has(e.employee_id)).length
const groupState = (g: DepartmentGroup): 'all' | 'some' | 'none' => {
  const n = chosenIn(g)
  return n === 0 ? 'none' : n === g.people.length ? 'all' : 'some'
}

const toggleGroup = (g: DepartmentGroup) => {
  if (groupState(g) === 'all') {
    g.people.forEach(e => chosen.delete(e.employee_id))
  } else {
    g.people.forEach(e => {
      if (!chosen.has(e.employee_id) && e.suggested_salary) chosen.set(e.employee_id, e.suggested_salary)
    })
  }
}

const allEligible = computed(() => below.value)
const selectAll = () => allEligible.value.forEach(e => {
  if (!chosen.has(e.employee_id) && e.suggested_salary) chosen.set(e.employee_id, e.suggested_salary)
})
const selectRequiredOnly = () => {
  chosen.clear()
  below.value.forEach(e => { if (e.suggested_salary) chosen.set(e.employee_id, e.suggested_salary) })
}

const collapsed = reactive(new Set<string>())
const toggleCollapse = (key: string) => (collapsed.has(key) ? collapsed.delete(key) : collapsed.add(key))

const selected = computed(() => people.value.filter(e => chosen.has(e.employee_id)))
const dailyIncrease = computed(() => selected.value.reduce((sum, e) => {
  const daily = (e.current_daily ?? 0)
  const minimum = e.new_minimum ?? 0
  return sum + Math.max(0, (e.status === 'below' ? minimum - daily : 0))
}, 0))

const salaryInvalid = (e: WageEmployee) => {
  const v = chosen.get(e.employee_id)
  return v !== undefined && (!v || v <= (e.current_salary ?? 0))
}

const anyInvalid = computed(() => selected.value.some(salaryInvalid))

// =====================================================
// STEP 4: CONFIRM
// =====================================================

const confirm = async () => {
  const orderId = selectedClass.value?.orderId
  if (!orderId || anyInvalid.value) return
  if (!selected.value.length) {
    emit('done', `No salary was changed for ${region.value?.name}.`)
    return
  }
  busy.value = true
  error.value = ''
  try {
    let created = 0
    {
      const result = await api.apply(orderId, {
        items: selected.value.map(e => ({ employee_id: e.employee_id, new_basic_salary: Number(chosen.get(e.employee_id)) })),
      })
      created = (result.data as { created?: unknown[] })?.created?.length ?? selected.value.length
    }
    emit('done', `${created} salary adjustment(s) for ${region.value?.name} are waiting for approval.`)
  } catch (err) {
    error.value = wageApiError(err, 'Unable to create the salary adjustments.').message
  } finally {
    busy.value = false
  }
}

const close = () => emit('close')

const back = async () => {
  if (direct.value && step.value === 2) return close()
  return goBackTo((step.value - 1) as 1 | 2)
}

const goBackTo = async (target: 1 | 2) => {
  step.value = target
}

const STEPS = ['Region & minimum', 'Employees below the minimum', 'Confirm']

/** Opened from a minimum card: only the employees and confirm steps */
const direct = ref(false)
const shownSteps = computed(() => (direct.value ? STEPS.slice(1) : STEPS))
const shownStep = computed(() => (direct.value ? step.value - 1 : step.value))
const selectedClass = computed(() => rateRows.value[0] ?? null)
const date = (v: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${v}T00:00:00`))
</script>

<template>
  <div class="page-wrap">
    <section class="wizard" aria-labelledby="nmw-title">
      <header class="head">
        <div>
          <h2 id="nmw-title">{{ STEPS[step - 1] }}</h2>
          <p>
            Step {{ shownStep }} of {{ shownSteps.length }}
            <template v-if="region && selectedClass?.current"> · {{ region.name }} · {{ selectedClass.name }} · minimum {{ peso(selectedClass.current) }}/day</template>
          </p>
        </div>
      </header>

      <ol class="steps" aria-label="Steps">
        <li v-for="(s, i) in shownSteps" :key="s" :class="{ on: shownStep === i + 1, done: shownStep > i + 1 }">
          <span>{{ shownStep > i + 1 ? '✓' : i + 1 }}</span>{{ s }}
        </li>
      </ol>

      <div class="body">
        <p v-if="error" class="error" role="alert"><AlertTriangle :size="15" /> {{ error }}</p>

        <!-- STEP 1: REGION & NEW RATE -->
        <template v-if="step === 1">
          <div v-if="loading" class="state">Loading regions...</div>
          <div v-else-if="!regions.length" class="state">
            <strong>No work locations with a region yet</strong>
            <span>Set each location’s region in Compensation › Regional Rates.</span>
          </div>
          <template v-else>
            <div>
              <p class="step-label"><span>1</span> Which region?</p>
              <div class="region-chips" role="radiogroup" aria-label="Region">
                <button
                  v-for="r in regions"
                  :key="r.code"
                  type="button"
                  role="radio"
                  class="region-chip"
                  :class="{ on: region?.code === r.code }"
                  :aria-checked="region?.code === r.code"
                  @click="pickRegion(r)"
                >
                  <MapPin :size="15" />
                  <span>
                    <strong>{{ r.name }}</strong>
                    <small>{{ r.employees }} employee(s) · {{ r.locations.join(', ') }}</small>
                  </span>
                  <Check v-if="region?.code === r.code" :size="16" class="tick" />
                </button>
              </div>
            </div>

            <template v-if="region">
              <div>
                <p class="step-label"><span>2</span> Which classification?</p>
                <div class="class-list" role="radiogroup" aria-label="Wage classification">
                  <label
                    v-for="c in listedClasses"
                    :key="c.key"
                    class="class-option"
                    :class="{ on: classKey === c.key }"
                  >
                    <input
                      type="radio"
                      name="wage-classification"
                      :value="c.key"
                      :checked="classKey === c.key"
                      @change="pickClass(c.key)"
                    >
                    <span class="class-text">
                      <strong>{{ c.name }}</strong>
                      <small>
                        Current: {{ c.current ? `${peso(c.current)}/day` : 'none yet' }}
                        · {{ c.employees ? `${c.employees} employee(s)` : 'no employees' }}
                      </small>
                    </span>
                  </label>
                </div>

                <p v-if="!listedClasses.length" class="hint">This region has no minimum yet. Set it first with <b>New Minimum Wage</b> in Regional Rates.</p>

              </div>

              <div v-if="selectedClass" class="min-card">
                <p class="step-label"><span>3</span> The minimum to apply</p>
                <div class="min-row">
                  <div><small>Minimum daily wage</small><strong>{{ peso(selectedClass.current) }}/day</strong></div>
                  <div><small>Effective</small><strong>{{ date(selectedClass.effective) }}</strong></div>
                  <div><small>Wage order</small><strong>{{ selectedClass.orderNo }}</strong></div>
                  <div><small>Employees</small><strong>{{ selectedClass.employees }}</strong></div>
                </div>
                <p class="hint">
                  To change this minimum, use <b>New Minimum Wage</b> in Regional Rates. Here you only adjust the salaries of employees below it.
                </p>
              </div>
            </template>
          </template>
        </template>

        <!-- STEP 2: EMPLOYEES, GROUPED BY DEPARTMENT -->
        <template v-else-if="step === 2">
          <p class="lead">
            Minimum <strong>{{ peso(selectedClass?.current) }}/day</strong>, effective <strong>{{ date(selectedClass?.effective) }}</strong>.
            These employees earn below this minimum. Check a department to include all of them, or check them one by one. You can change the new salary.
          </p>

          <div v-if="departmentGroups.length" class="bulk">
            <span><strong>{{ selected.length }}</strong> of {{ allEligible.length }} employee(s) selected</span>
            <span class="spacer" />
            <button type="button" class="link-btn" @click="selectAll">Select all</button>
          </div>

          <div v-if="!departmentGroups.length" class="none-below">
            <strong>No employee is below this minimum.</strong>
            <span>Everyone already earns at least {{ selectedClass ? `the ${selectedClass.name} minimum` : 'the minimum' }}. Nothing to adjust.</span>
          </div>

          <section v-for="g in departmentGroups" :key="g.key" class="dept" :class="{ open: !collapsed.has(g.key) }">
            <header class="dept-head">
              <input
                type="checkbox"
                :checked="groupState(g) === 'all'"
                :indeterminate.prop="groupState(g) === 'some'"
                :aria-label="`Include all employees of ${g.name}`"
                @change="toggleGroup(g)"
              >
              <button type="button" class="dept-title" :aria-expanded="!collapsed.has(g.key)" @click="toggleCollapse(g.key)">
                <strong>{{ g.name }}</strong>
                <small>
                  {{ chosenIn(g) }}/{{ g.people.length }} selected
                  <template v-if="g.belowCount"> · <span class="req-text">{{ g.belowCount }} below minimum</span></template>
                </small>
              </button>
              <button type="button" class="icon-btn small" :aria-label="collapsed.has(g.key) ? 'Show employees' : 'Hide employees'" @click="toggleCollapse(g.key)">
                <ChevronRight :size="16" class="chev" />
              </button>
            </header>

            <div v-if="!collapsed.has(g.key)" class="dept-people">
              <label v-for="e in g.people" :key="e.employee_id" class="person" :class="{ off: !chosen.has(e.employee_id) }">
                <input type="checkbox" :checked="chosen.has(e.employee_id)" @change="toggle(e)">
                <span class="who">
                  <strong>{{ e.name }} <span v-if="e.status === 'below'" class="req">Required</span></strong>
                  <small>{{ e.emp_id }} · {{ e.position ?? '—' }} · {{ e.salary_type }}</small>
                </span>
                <span class="from">{{ peso(e.current_salary) }}</span>
                <span class="arrow">→</span>
                <input
                  v-if="chosen.has(e.employee_id)"
                  class="new"
                  :class="{ bad: salaryInvalid(e) }"
                  type="number"
                  step="0.01"
                  :value="chosen.get(e.employee_id)"
                  :aria-label="`New salary for ${e.name}`"
                  @input="chosen.set(e.employee_id, Number(($event.target as HTMLInputElement).value))"
                >
                <span v-else class="muted">{{ e.status === 'below' ? 'not included' : `suggested ${peso(e.suggested_salary)}` }}</span>
              </label>
            </div>
          </section>

          <p v-if="skippedBelow" class="warn"><AlertTriangle :size="14" /> {{ skippedBelow }} employee(s) below the minimum are not included. Paying below the minimum wage is a violation unless they are exempted.</p>

          <section v-if="blocked.length" class="group">
            <h3>Cannot be included now</h3>
            <div v-for="e in blocked" :key="e.employee_id" class="person blocked">
              <span class="who"><strong>{{ e.name }}</strong><small>{{ e.department ?? '—' }} · {{ e.blocked_reason }}</small></span>
            </div>
          </section>
        </template>

        <!-- STEP 3: CONFIRM -->
        <template v-else-if="step === 3 && region">
          <div class="summary">
            <div><small>Region</small><strong>{{ region.name }}</strong></div>
            <div><small>Classification</small><strong>{{ selectedClass?.name }}</strong></div>
            <div><small>Minimum</small><strong>{{ peso(selectedClass?.current) }}/day</strong></div>
            <div><small>Wage order</small><strong>{{ selectedClass?.orderNo }}</strong></div>
            <div><small>Salary adjustments</small><strong>{{ selected.length }} employee(s)</strong></div>
            <div v-for="g in departmentGroups.filter(d => chosenIn(d))" :key="`sum-${g.key}`"><small>{{ g.name }}</small><strong>{{ chosenIn(g) }} employee(s)</strong></div>
            <div v-if="dailyIncrease"><small>Added daily cost (below-minimum)</small><strong>{{ peso(dailyIncrease) }}</strong></div>
          </div>
          <p class="note">
            The adjustments are created as <strong>Pending</strong>. Approve them, then apply them on or after the effective date
            in Wage Adjustments, so payroll uses the new salary.
          </p>
          <p v-if="skippedBelow" class="warn"><AlertTriangle :size="14" /> {{ skippedBelow }} employee(s) below the minimum are not included.</p>
        </template>
      </div>

      <footer class="foot">
        <button v-if="step > 1" type="button" class="btn ghost" :disabled="busy" @click="back"><ArrowLeft :size="15" /> Back</button>
        <span class="spacer" />
        <button type="button" class="btn ghost" :disabled="busy" @click="close">Cancel</button>
        <button v-if="step === 1" type="button" class="btn primary" :disabled="busy || !canContinue" @click="createDraftAndList">
          {{ busy ? 'Checking employees...' : 'Next: employees' }} <ArrowRight :size="15" />
        </button>
        <button v-if="step === 2" type="button" class="btn primary" :disabled="busy || anyInvalid" @click="step = 3">
          Review ({{ selected.length }}) <ArrowRight :size="15" />
        </button>
        <button v-if="step === 3" type="button" class="btn primary" :disabled="busy" @click="confirm">
          <Check :size="15" /> {{ busy ? 'Saving...' : selected.length ? `Create ${selected.length} salary adjustment(s)` : 'Done' }}
        </button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.page-wrap { width: 100%; }
.wizard { display: flex; width: 100%; flex-direction: column; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-card); }
.wizard .body { overflow: visible; }
.foot { position: sticky; bottom: 0; border-radius: 0 0 14px 14px; background: var(--bg-card); }
.class-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 8px; }
.class-option { display: flex; align-items: center; gap: 10px; padding: 11px 13px; border: 1px solid var(--border); border-radius: 11px; background: var(--bg-card-soft); cursor: pointer; text-transform: none; letter-spacing: normal; }
.class-option input { width: 16px; height: 16px; flex-shrink: 0; accent-color: var(--primary); }
.class-option.on { border-color: var(--primary); background: var(--primary-soft); }
.class-text { display: grid; gap: 2px; min-width: 0; }
.class-text strong { color: var(--text-primary); font-size: 13px; }
.class-text small { color: var(--text-muted); font-size: 12px; }
.add-class { display: grid; gap: 8px; margin-top: 10px; }
.add-class small { color: var(--text-muted); font-size: 12px; }
.add-class .link-btn { width: fit-content; margin: 0; }
.add-class-list { display: flex; flex-wrap: wrap; gap: 6px; }
.add-chip { height: 32px; padding: 0 12px; border: 1px dashed var(--border); border-radius: 999px; background: transparent; color: var(--text-secondary); font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.add-chip:hover, .add-chip:focus-visible { border-color: var(--primary); color: var(--primary); outline: none; }
.hint { margin: 0 0 10px; padding: 9px 12px; border-radius: 9px; background: var(--bg-card-soft); color: var(--text-secondary); font-size: 12px; }
.head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 20px 22px 12px; }
.head h2 { margin: 0; font-size: 19px; }
.head p { margin: 4px 0 0; color: var(--text-secondary); font-size: 12px; }
.icon-btn { display: grid; width: 34px; height: 34px; flex-shrink: 0; place-items: center; border: 1px solid var(--border); border-radius: 8px; background: transparent; color: var(--text-secondary); cursor: pointer; }

.steps { display: flex; gap: 6px; margin: 0; padding: 0 22px 14px; border-bottom: 1px solid var(--border-soft); list-style: none; }
.steps li { display: flex; flex: 1; align-items: center; gap: 8px; color: var(--text-muted); font-size: 12px; font-weight: 600; }
.steps li span { display: grid; width: 24px; height: 24px; flex-shrink: 0; place-items: center; border: 1px solid var(--border); border-radius: 50%; font-size: 11px; }
.steps li.on { color: var(--text-primary); }
.steps li.on span { border-color: var(--primary); background: var(--primary); color: #fff; }
.steps li.done span { border-color: var(--green); background: var(--green-soft); color: var(--green); }

.body { display: grid; flex: 1 1 auto; min-height: 0; align-content: start; grid-auto-rows: max-content; gap: 14px; overflow-y: auto; padding: 18px 22px; }
.state { display: grid; min-height: 160px; place-items: center; align-content: center; gap: 6px; color: var(--text-muted); font-size: 13px; text-align: center; }
.state strong { color: var(--text-primary); }
.error { display: flex; align-items: center; gap: 8px; margin: 0; padding: 10px 12px; border-radius: 9px; background: var(--red-soft); color: var(--red); font-size: 13px; }
.lead { margin: 0; color: var(--text-secondary); font-size: 13px; }
.lead strong { color: var(--text-primary); }
.muted { color: var(--text-muted); font-size: 12px; }

.regions { display: grid; gap: 10px; }
.region { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card-soft); color: inherit; font-family: inherit; text-align: left; cursor: pointer; }
.region:hover, .region:focus-visible { border-color: var(--primary); outline: none; }
.pin { display: grid; width: 40px; height: 40px; flex-shrink: 0; place-items: center; border-radius: 10px; background: var(--primary-soft); color: var(--primary); }
.region-text { display: grid; flex: 1; gap: 2px; }
.region-text strong { color: var(--text-primary); font-size: 14px; }
.region-text small { color: var(--text-secondary); font-size: 12px; }
.region-text b { color: var(--text-primary); }
.go { color: var(--text-muted); }

label { display: block; margin-bottom: 6px; color: var(--text-secondary); font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
input[type='date'], input[type='number'], input:not([type]) { width: 100%; height: 40px; padding: 0 12px; border: 1px solid var(--border); border-radius: 9px; background: var(--bg-card-soft); color: var(--text-primary); font-family: inherit; font-size: 14px; box-sizing: border-box; }
input:focus-visible { border-color: var(--primary); outline: none; }
small { display: block; margin-top: 4px; color: var(--text-muted); font-size: 11px; }
.rates { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
.rate { padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card-soft); }
.money { display: flex; align-items: center; gap: 6px; margin-top: 8px; }
.money span { flex-shrink: 0; color: var(--text-muted); font-weight: 700; white-space: nowrap; }
.inc { color: var(--green); font-weight: 700; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }

.group { display: grid; gap: 8px; }
.group h3 { display: flex; align-items: center; gap: 8px; margin: 4px 0 2px; font-size: 13px; }
.req { padding: 2px 8px; border-radius: 999px; background: var(--red-soft); color: var(--red); font-size: 10px; }
.opt { padding: 2px 8px; border-radius: 999px; background: var(--bg-card-soft); color: var(--text-muted); font-size: 10px; }
.person { display: grid; grid-template-columns: 20px 1fr auto auto 150px; align-items: center; gap: 10px; margin: 0; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; color: var(--text-secondary); font-size: 13px; letter-spacing: 0; text-transform: none; cursor: pointer; }
.person.off { opacity: 0.65; }
.person.blocked { grid-template-columns: 1fr; cursor: default; }
.person input[type='checkbox'] { width: 16px; height: 16px; accent-color: var(--primary); }
.who strong { display: block; color: var(--text-primary); font-weight: 600; }
.who small { margin-top: 2px; }
.from { font-variant-numeric: tabular-nums; }
.arrow { color: var(--text-muted); }
.new { height: 34px !important; font-size: 13px !important; }
.new.bad { border-color: var(--red) !important; }
.warn { display: flex; align-items: center; gap: 6px; margin: 0; padding: 8px 10px; border-radius: 8px; background: var(--orange-soft); color: var(--orange); font-size: 12px; }

.summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
.summary div { padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-card-soft); }
.summary small { margin: 0 0 3px; }
.summary strong { color: var(--text-primary); font-size: 14px; }
.note { margin: 0; padding: 10px 12px; border-radius: 9px; background: var(--primary-soft); color: var(--text-secondary); font-size: 12px; line-height: 1.6; }

.foot { display: flex; align-items: center; gap: 10px; padding: 14px 22px; border-top: 1px solid var(--border-soft); }
.spacer { flex: 1; }
.btn { display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 16px; border-radius: 9px; font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
.btn.ghost { border: 1px solid var(--border); background: transparent; color: var(--text-primary); }
.btn.primary { border: 0; background: var(--primary); color: #fff; }
.btn:disabled { opacity: 0.6; cursor: not-allowed; }
.btn:focus-visible, .icon-btn:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }

/* STEP 1 */
.step-label { display: flex; align-items: center; gap: 8px; margin: 0 0 10px; color: var(--text-primary); font-size: 14px; font-weight: 700; }
.step-label span { display: grid; width: 22px; height: 22px; place-items: center; border-radius: 50%; background: var(--primary-soft); color: var(--primary); font-size: 11px; }
.region-chips { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 8px; }
.region-chip { display: flex; align-items: center; gap: 10px; padding: 11px 13px; border: 1px solid var(--border); border-radius: 11px; background: var(--bg-card-soft); color: var(--text-secondary); font-family: inherit; text-align: left; cursor: pointer; }
.region-chip span { display: grid; flex: 1; gap: 1px; min-width: 0; }
.region-chip strong { color: var(--text-primary); font-size: 13px; }
.region-chip small { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.region-chip:hover, .region-chip:focus-visible { border-color: var(--primary); outline: none; }
.region-chip.on { border-color: var(--primary); background: var(--primary-soft); color: var(--primary); }
.tick { color: var(--primary); }
.rate-cards { display: grid; gap: 10px; }
.rate-card { display: grid; gap: 12px; padding: 14px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card-soft); }
.rate-card.bad { border-color: color-mix(in srgb, var(--red) 55%, var(--border)); }
.rate-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; }
.rate-head strong { color: var(--text-primary); font-size: 14px; }
.current { color: var(--text-secondary); font-size: 13px; }
.current b { color: var(--text-primary); }
.quick { display: flex; flex-wrap: wrap; gap: 6px; }
.quick button { height: 30px; padding: 0 12px; border: 1px solid var(--border); border-radius: 999px; background: var(--bg-card); color: var(--text-secondary); font-family: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
.quick button:hover, .quick button.on { border-color: var(--green); background: var(--green-soft); color: var(--green); }
.linked { display: grid; grid-template-columns: 1fr auto 1fr; align-items: end; gap: 10px; }
.linked .money, .rate-card .money { margin-top: 0; }
.or { padding-bottom: 11px; color: var(--text-muted); font-size: 12px; font-weight: 600; }
.result { margin: 0; color: var(--green); font-size: 13px; }
.result b { font-size: 15px; }
.result.bad { color: var(--red); }
.link-btn { margin-top: 22px; padding: 0; border: 0; background: transparent; color: var(--primary); font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }

/* STEP 2: departments */
.bulk { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 10px 12px; border-radius: 10px; background: var(--bg-card-soft); color: var(--text-secondary); font-size: 13px; }
.bulk strong { color: var(--text-primary); }
.bulk .link-btn { margin: 0; }
.dept { flex-shrink: 0; border: 1px solid var(--border); border-radius: 12px; }
.dept-head { display: flex; align-items: center; gap: 12px; padding: 11px 14px; border-radius: 12px 12px 0 0; background: var(--bg-card-soft); }
.dept:not(.open) .dept-head { border-radius: 12px; }
.dept-head input[type='checkbox'] { width: 17px; height: 17px; flex-shrink: 0; accent-color: var(--primary); }
.dept-title { display: grid; flex: 1; gap: 1px; padding: 0; border: 0; background: transparent; color: inherit; font-family: inherit; text-align: left; cursor: pointer; }
.dept-title strong { color: var(--text-primary); font-size: 14px; }
.dept-title small { margin: 0; }
.req-text { color: var(--red); font-weight: 700; }
.icon-btn.small { width: 28px; height: 28px; }
.chev { transition: transform 0.15s ease; }
.dept.open .chev { transform: rotate(90deg); }
.dept-people { display: grid; gap: 6px; padding: 10px; }
.who .req { margin-left: 6px; vertical-align: middle; }

@media (max-width: 700px) {
  .grid2 { grid-template-columns: 1fr; }
  .linked { grid-template-columns: 1fr; }
  .or { padding: 0; }
  .link-btn { margin-top: 0; }
  .person { grid-template-columns: 20px 1fr; }
  .person .from, .person .arrow { display: none; }
  .person .new, .person .muted { grid-column: 2; }
  .steps li { font-size: 0; }
}
.none-below { display: grid; gap: 4px; padding: 16px; border: 1px dashed var(--border); border-radius: 12px; color: var(--text-secondary); font-size: 13px; text-align: center; }
.none-below strong { color: var(--text-primary); font-size: 14px; }
.min-card .min-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; padding: 14px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card-soft); }
.min-row div { display: grid; gap: 3px; }
.min-row small { color: var(--text-muted); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; }
.min-row strong { color: var(--text-primary); font-size: 15px; }
.min-row div:first-child strong { color: var(--green); }
.min-card .hint { margin: 10px 0 0; }
</style>
