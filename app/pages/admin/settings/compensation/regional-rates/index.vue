<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { MapPinPlus, Plus, Save, TrendingUp } from 'lucide-vue-next'
import CompensationFlow from '~/components/admin/compensation/CompensationFlow.vue'
import {
  peso,
  useWageOrders,
  wageApiError,
  wageDate,
  type RegionalRates,
  type WageMeta,
} from '~/composables/admin/compensation/useWageOrders'

/**
 * Compensation › Regional Rates (step 1 of the flow):
 *   - the minimum wage in force per region and classification, each with
 *     "Update minimum" (opens New Minimum Wage for that region/classification)
 *   - region + classification pairs used by a location but with no minimum
 *     yet, with "Set minimum"
 *   - work locations: which region and classification each one follows
 */
definePageMeta({
  layout: 'admin',
})

const NEW_PAGE = '/admin/settings/compensation/wage-adjustments/new'
const LOCATIONS_PAGE = '/admin/settings/locations'

const router = useRouter()
const api = useWageOrders()
const { success, error: toastError } = useToast()

const data = ref<RegionalRates | null>(null)
const meta = ref<WageMeta | null>(null)
const loading = ref(true)
const loadError = ref('')

// Editable region/classification per location (id => values).
const edits = reactive<Record<number, { region_code: string, wage_classification: string }>>({})
const savingId = ref<number | null>(null)

const load = async () => {
  loading.value = true
  loadError.value = ''
  try {
    const [rates, m] = await Promise.all([api.regionalRates(), meta.value ? Promise.resolve({ data: meta.value }) : api.meta()])
    data.value = rates.data
    meta.value = m.data
    for (const l of rates.data.locations) {
      edits[l.id] = {
        region_code: l.region_code ?? m.data.default_region,
        wage_classification: l.wage_classification ?? 'non_agriculture',
      }
    }
  } catch (err) {
    loadError.value = wageApiError(err, 'Unable to load regional rates.').message
  } finally {
    loading.value = false
  }
}

onMounted(load)

/** Region + classification rows: those with a minimum, then those used by a location without one. */
const rateRows = computed(() => {
  if (!data.value) return []
  const employeesOf = (region: string, cls: string) => data.value!.locations
    .filter(l => l.active && l.region_code === region && (l.wage_classification ?? 'non_agriculture') === cls)
    .reduce((sum, l) => sum + l.employees, 0)

  const rows = data.value.rates.map(r => ({
    key: `${r.region_code}-${r.classification}`,
    region_code: r.region_code,
    region_name: r.region_name,
    classification: r.classification,
    classification_name: r.classification_name,
    current: r.current,
    next: r.next,
    employees: employeesOf(r.region_code, r.classification),
  }))

  for (const l of data.value.locations) {
    if (!l.active || !l.region_code) continue
    const cls = l.wage_classification ?? 'non_agriculture'
    const key = `${l.region_code}-${cls}`
    if (rows.some(r => r.key === key)) continue
    rows.push({
      key,
      region_code: l.region_code,
      region_name: l.region_name ?? l.region_code,
      classification: cls,
      classification_name: l.classification_name ?? cls,
      current: null,
      next: null,
      employees: employeesOf(l.region_code, cls),
    })
  }

  return rows.sort((a, b) => b.employees - a.employees || a.region_code.localeCompare(b.region_code))
})

const missing = computed(() => rateRows.value.filter(r => !r.current && !r.next && r.employees > 0))

const newMinimum = (region?: string, classification?: string) =>
  router.push({ path: NEW_PAGE, query: region ? { region, classification } : {} })

const changed = (l: RegionalRates['locations'][number]) =>
  edits[l.id] && (edits[l.id]!.region_code !== l.region_code || edits[l.id]!.wage_classification !== l.wage_classification)

const saveLocation = async (l: RegionalRates['locations'][number]) => {
  const values = edits[l.id]
  if (!values) return
  savingId.value = l.id
  try {
    await api.updateLocation(l.id, values)
    success('Location updated', `${l.name} now follows ${values.region_code}.`)
    await load()
  } catch (err) {
    toastError('Unable to update location', wageApiError(err, 'Please try again.').message)
  } finally {
    savingId.value = null
  }
}
</script>

<template>
  <section class="rates-page">
    <PageHeader
      title="Regional Rates"
      :description="data ? `The minimum daily wage per region, as of ${wageDate(data.as_of)}, and the region each work location follows.` : 'Minimum daily wage per region and classification.'"
    >
      <AppButton variant="secondary" :icon="MapPinPlus" @click="router.push(LOCATIONS_PAGE)">Add Location</AppButton>
      <AppButton :icon="Plus" @click="newMinimum()">New Minimum Wage</AppButton>
    </PageHeader>

    <CompensationFlow current="rates" />

    <p v-if="missing.length" class="notice" role="status">
      <strong>{{ missing.length }} region / classification {{ missing.length === 1 ? 'has' : 'have' }} employees but no minimum yet.</strong>
      Use <b>Set minimum</b> below so payroll and Wage Compliance can check their salaries.
    </p>

    <div v-if="loading && !data" class="state">Loading regional rates...</div>
    <div v-else-if="loadError" class="state">
      <strong>Unable to load regional rates</strong>
      <span>{{ loadError }}</span>
      <AppButton variant="secondary" @click="load">Retry</AppButton>
    </div>

    <template v-else-if="data">
      <!-- CURRENT RATES -->
      <section class="panel">
        <header class="panel-header">
          <h2>Minimum Wage per Region</h2>
          <p>In force today. To change one, click <b>Update minimum</b>: you then choose whose salaries it adjusts.</p>
        </header>

        <div v-if="!rateRows.length" class="empty">
          No region yet. Add a work location and set its region below, then set its minimum.
        </div>

        <div v-else class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Region</th>
                <th scope="col">Classification</th>
                <th scope="col">Minimum daily wage</th>
                <th scope="col">Since</th>
                <th scope="col">Wage order</th>
                <th scope="col">Upcoming</th>
                <th scope="col">Employees</th>
                <th scope="col"><span class="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in rateRows" :key="r.key" :class="{ missing: !r.current && !r.next }">
                <td><strong>{{ r.region_code }}</strong><small>{{ r.region_name }}</small></td>
                <td>{{ r.classification_name }}</td>
                <td>
                  <strong v-if="r.current" class="good">{{ peso(r.current.daily_rate) }}</strong>
                  <span v-else-if="r.next" class="muted">Not yet effective</span>
                  <span v-else class="warn-text">No minimum yet</span>
                </td>
                <td>{{ wageDate(r.current?.effective_date) }}</td>
                <td>
                  <button v-if="r.current" type="button" class="link" @click="router.push(`/admin/settings/compensation/wage-orders/${r.current.wage_order_id}`)">
                    {{ r.current.order_no }}
                  </button>
                  <span v-else>—</span>
                </td>
                <td>
                  <template v-if="r.next">
                    <strong>{{ peso(r.next.daily_rate) }}</strong>
                    <small>on {{ wageDate(r.next.effective_date) }} · {{ r.next.order_no }}</small>
                  </template>
                  <span v-else class="muted">None scheduled</span>
                </td>
                <td>{{ r.employees }}</td>
                <td class="action">
                  <AppButton
                    size="sm"
                    :variant="r.current || r.next ? 'secondary' : 'primary'"
                    :icon="r.current || r.next ? TrendingUp : Plus"
                    @click="newMinimum(r.region_code, r.classification)"
                  >
                    {{ r.current || r.next ? 'Update minimum' : 'Set minimum' }}
                  </AppButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- LOCATIONS -->
      <section class="panel">
        <header class="panel-header">
          <h2>Work Locations</h2>
          <p>Which region and classification each location follows. Employees use the minimum of their work location. A new location? Click <b>Add Location</b>, then set its region here.</p>
        </header>

        <div v-if="!data.locations.length" class="empty">
          No work locations yet.
          <AppButton size="sm" :icon="MapPinPlus" @click="router.push(LOCATIONS_PAGE)">Add Location</AppButton>
        </div>

        <div v-else class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Location</th>
                <th scope="col">Employees</th>
                <th scope="col">Region</th>
                <th scope="col">Classification</th>
                <th scope="col">Minimum now</th>
                <th scope="col"><span class="sr-only">Save</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="l in data.locations" :key="l.id">
                <td>
                  <strong>{{ l.name }}</strong>
                  <small>{{ [l.city, l.province].filter(Boolean).join(', ') }}<template v-if="!l.active"> · Inactive</template></small>
                </td>
                <td>{{ l.employees }}</td>
                <td>
                  <select v-if="edits[l.id] && meta" v-model="edits[l.id]!.region_code" :aria-label="`Region of ${l.name}`">
                    <option v-for="r in meta.regions" :key="r.code" :value="r.code">{{ r.name }}</option>
                  </select>
                </td>
                <td>
                  <select v-if="edits[l.id] && meta" v-model="edits[l.id]!.wage_classification" :aria-label="`Classification of ${l.name}`">
                    <option v-for="c in meta.classifications" :key="c.key" :value="c.key">{{ c.name }}</option>
                  </select>
                </td>
                <td>
                  <strong v-if="l.minimum_daily !== null" class="good">{{ peso(l.minimum_daily) }}</strong>
                  <span v-else class="muted">No rate yet</span>
                  <small v-if="l.minimum_order_no">{{ l.minimum_order_no }}</small>
                </td>
                <td>
                  <AppButton v-if="changed(l)" size="sm" :icon="Save" :disabled="savingId === l.id" @click="saveLocation(l)">
                    {{ savingId === l.id ? 'Saving...' : 'Save' }}
                  </AppButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </section>
</template>

<style scoped>
.rates-page { width: 100%; max-width: 1660px; margin: 0 auto; display: grid; gap: 14px; }
.back-link { display: inline-flex; width: fit-content; align-items: center; gap: 6px; padding: 0; border: 0; background: transparent; color: var(--primary); font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.back-link:focus-visible, .link:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }

.state { display: flex; min-height: 220px; flex-direction: column; align-items: center; justify-content: center; gap: 8px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); color: var(--text-muted); font-size: 13px; }
.state strong { color: var(--text-primary); font-size: 15px; }

.panel { overflow: hidden; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); }
.panel-header { padding: 16px 18px; border-bottom: 1px solid var(--border-soft); }
.panel-header h2 { margin: 0; font-size: 16px; }
.panel-header p { margin: 3px 0 0; color: var(--text-secondary); font-size: 12px; }
.empty { padding: 26px 18px; color: var(--text-muted); font-size: 13px; text-align: center; }

.table-wrap { overflow-x: auto; }
.table { width: 100%; min-width: 950px; border-collapse: collapse; font-size: 13px; }
.table th { padding: 10px 16px; color: var(--text-secondary); font-size: 11px; font-weight: 700; text-align: left; text-transform: uppercase; letter-spacing: 0.05em; }
.table td { padding: 12px 16px; border-top: 1px solid var(--border-soft); color: var(--text-secondary); vertical-align: middle; }
.table td strong { color: var(--text-primary); }
.table td small { display: block; margin-top: 3px; color: var(--text-muted); font-size: 11px; }
.good { color: var(--green) !important; }
.muted { color: var(--text-muted); }

.link { padding: 0; border: 0; background: transparent; color: var(--primary); font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }

.table select { min-width: 200px; height: 36px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); color: var(--text-primary); font-family: inherit; font-size: 12px; }
.table select:focus-visible { border-color: var(--primary); outline: none; }

.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

.notice { margin: 0; padding: 11px 14px; border: 1px solid color-mix(in srgb, var(--orange, #f59e0b) 45%, var(--border)); border-radius: 10px; background: color-mix(in srgb, var(--orange, #f59e0b) 9%, var(--bg-card)); color: var(--text-secondary); font-size: 13px; }
.notice strong { color: var(--text-primary); }
.warn-text { color: var(--orange, #f59e0b); font-weight: 700; }
tr.missing td { background: color-mix(in srgb, var(--orange, #f59e0b) 5%, transparent); }
td.action { text-align: right; white-space: nowrap; }
</style>
