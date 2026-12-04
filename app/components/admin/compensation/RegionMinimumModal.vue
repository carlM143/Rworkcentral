<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { MapPin, Save, X } from 'lucide-vue-next'
import {
  peso,
  useWageOrders,
  wageApiError,
  type RegionalRates,
  type WageMeta,
} from '~/composables/admin/compensation/useWageOrders'

/**
 * Regional Rates › New Minimum Wage (modal): records the minimum daily wage
 * of a region and classification. Salaries are NOT changed here; that is
 * done with New Minimum Wage in Wage Adjustments.
 *
 *   Region (combo box) → its work locations appear; locations without a
 *   region can be added to it → classification → minimum → effective date.
 */
const props = defineProps<{
  meta: WageMeta
  regional: RegionalRates
  initialRegion?: string
  initialClassification?: string
}>()
const emit = defineEmits<{ close: [], saved: [message: string, region: string, classification: string] }>()

const api = useWageOrders()
const today = new Date().toISOString().slice(0, 10)

const form = reactive({
  region_code: props.initialRegion ?? '',
  classification: props.initialClassification ?? 'non_agriculture',
  daily_rate: '' as number | '',   // the NEW daily minimum (whole amount)
  increase: '' as number | '',     // daily_rate − current minimum
  effective_date: today,
  order_no: '',
  add_location_ids: [] as number[],
})
const busy = ref(false)
const error = ref('')

const region = computed(() => props.meta.regions.find(r => r.code === form.region_code) ?? null)

/** Work locations already in the selected region */
const regionLocations = computed(() =>
  props.regional.locations.filter(l => l.region_code && l.region_code === form.region_code),
)

/** Locations without a region yet (can be added to the selected region) */
const unassigned = computed(() => props.regional.locations.filter(l => !l.region_code))

const current = computed(() => {
  const rate = props.regional.rates.find(r => r.region_code === form.region_code && r.classification === form.classification)
  return rate?.current ?? null
})

const classificationName = computed(() =>
  props.meta.classifications.find(c => c.key === form.classification)?.name ?? form.classification,
)

watch(() => form.region_code, () => {
  form.add_location_ids = []
  error.value = ''
  // Start with the classification the region's locations use
  const used = regionLocations.value[0]?.wage_classification
  if (used && !props.initialClassification) form.classification = used
})

const round2 = (v: number) => Math.round(v * 100) / 100

/** Typed the increase: new minimum = current + increase */
const onIncrease = (raw: string) => {
  const v = raw === '' ? '' : Number(raw)
  form.increase = v
  form.daily_rate = v === '' || !current.value ? '' : round2(current.value.daily_rate + v)
}

/** Typed the new minimum: increase = new − current */
const onRate = (raw: string) => {
  const v = raw === '' ? '' : Number(raw)
  form.daily_rate = v
  form.increase = v === '' || !current.value ? '' : round2(v - current.value.daily_rate)
}

// Another region / classification: start over
watch(() => [form.region_code, form.classification], () => {
  form.daily_rate = ''
  form.increase = ''
})

const toggleLocation = (id: number) => {
  form.add_location_ids = form.add_location_ids.includes(id)
    ? form.add_location_ids.filter(x => x !== id)
    : [...form.add_location_ids, id]
}

const defaultOrderNo = computed(() => form.region_code ? `${form.region_code}-${form.effective_date.replace(/-/g, '')}` : '')

const save = async () => {
  error.value = ''
  const rate = Number(form.daily_rate)
  if (!form.region_code) return void (error.value = 'Choose a region.')
  if (!rate || rate <= 0) return void (error.value = current.value ? 'Enter the increase or the new daily minimum.' : 'Enter the new daily minimum.')
  if (!regionLocations.value.length && !form.add_location_ids.length
    && !window.confirm('No work location follows this region, so no employee uses this minimum yet. Save it anyway?')) return
  if (!form.effective_date) return void (error.value = 'Choose the effective date.')
  if (current.value && rate <= current.value.daily_rate
    && !window.confirm(`${peso(rate)} is not higher than the current ${peso(current.value.daily_rate)}. Save it anyway?`)) return

  busy.value = true
  try {
    // 1) Locations added to this region follow it from now on
    for (const id of form.add_location_ids) {
      await api.updateLocation(id, { region_code: form.region_code, wage_classification: form.classification })
    }

    // 2) The minimum: a published wage order (a free number when left blank)
    const typed = form.order_no.trim()
    let created = null
    for (let n = 1; n <= 20 && !created; n++) {
      const orderNo = typed || (n === 1 ? defaultOrderNo.value : `${defaultOrderNo.value}-${n}`)
      try {
        created = await api.store({
          region_code: form.region_code,
          order_no: orderNo,
          title: `Minimum wage — ${region.value?.name ?? form.region_code} (${classificationName.value})`,
          effective_date: form.effective_date,
          issued_date: null,
          published_date: null,
          source: 'Regional Rates',
          remarks: 'Set in Regional Rates. Salaries were not changed.',
          rates: [{
            classification: form.classification,
            daily_rate: rate,
            cola: 0,
            previous_rate: current.value?.daily_rate ?? null,
            notes: null,
          }],
        })
      } catch (err) {
        const duplicate = !!wageApiError(err, '').errors.order_no
        if (!duplicate || typed) throw err
      }
    }
    if (!created) throw new Error('No free wage order number.')
    await api.publish(created.data.id)

    emit('saved',
      `${region.value?.name ?? form.region_code} · ${classificationName.value}: ${peso(rate)}/day from ${form.effective_date}.`,
      form.region_code, form.classification)
  } catch (err) {
    const e = wageApiError(err, 'Unable to save the minimum wage.')
    error.value = e.errors.order_no
      ? 'This wage order number is already used. Type a different one, or leave it blank.'
      : e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <section class="modal" role="dialog" aria-modal="true" aria-labelledby="rm-title">
      <header class="head">
        <div>
          <h2 id="rm-title">New Minimum Wage</h2>
          <p>Record a region’s minimum daily wage. Salaries are not changed here.</p>
        </div>
        <button type="button" class="icon-btn" aria-label="Close" @click="emit('close')"><X :size="18" /></button>
      </header>

      <div class="body">
        <p v-if="error" class="error" role="alert">{{ error }}</p>

        <label class="field">
          <span>Region</span>
          <select v-model="form.region_code">
            <option value="" disabled>Select region</option>
            <option v-for="r in meta.regions" :key="r.code" :value="r.code">{{ r.name }}</option>
          </select>
        </label>

        <template v-if="form.region_code">
          <div class="field">
            <span>Work locations that follow this region</span>
            <div v-if="regionLocations.length || unassigned.length" class="loc-list">
              <!-- already in this region -->
              <label v-for="l in regionLocations" :key="l.id" class="loc on locked">
                <input type="checkbox" checked disabled>
                <MapPin :size="14" />
                <span><strong>{{ l.name }}</strong><small>{{ l.employees }} employee(s) · already in this region</small></span>
              </label>
              <!-- no region yet: check to add -->
              <label v-for="l in unassigned" :key="l.id" class="loc" :class="{ on: form.add_location_ids.includes(l.id) }">
                <input type="checkbox" :checked="form.add_location_ids.includes(l.id)" @change="toggleLocation(l.id)">
                <MapPin :size="14" />
                <span><strong>{{ l.name }}</strong><small>{{ l.employees }} employee(s) · no region yet</small></span>
              </label>
            </div>
            <p v-else class="hint">No work location is available for this region.</p>
            <small v-if="unassigned.length" class="sub">Check the locations whose employees use this region’s minimum. They then appear in Work Locations.</small>
          </div>

          <div class="grid2">
            <label class="field">
              <span>Classification</span>
              <select v-model="form.classification">
                <option v-for="c in meta.classifications" :key="c.key" :value="c.key">{{ c.name }}</option>
              </select>
            </label>
            <div class="field">
              <span>Current minimum</span>
              <strong class="current">{{ current ? `${peso(current.daily_rate)}/day` : 'None yet' }}</strong>
            </div>
          </div>

          <!-- With a current minimum: type the increase OR the new minimum -->
          <div v-if="current" class="grid2">
            <label class="field">
              <span>Increase per day</span>
              <div class="money">
                <b>+₱</b>
                <input :value="form.increase" type="number" min="0.01" step="0.01" placeholder="0.00" @input="onIncrease(($event.target as HTMLInputElement).value)">
              </div>
            </label>
            <label class="field">
              <span>New daily minimum</span>
              <div class="money">
                <b>₱</b>
                <input :value="form.daily_rate" type="number" min="1" step="0.01" placeholder="0.00" @input="onRate(($event.target as HTMLInputElement).value)">
              </div>
            </label>
          </div>
          <label v-else class="field">
            <span>New daily minimum (whole amount, not the increase)</span>
            <div class="money">
              <b>₱</b>
              <input :value="form.daily_rate" type="number" min="1" step="0.01" placeholder="e.g. 540.00" @input="onRate(($event.target as HTMLInputElement).value)">
            </div>
          </label>

          <p v-if="current && form.daily_rate !== ''" class="result">
            {{ peso(current.daily_rate) }} → <b>{{ peso(Number(form.daily_rate)) }}</b> a day
          </p>

          <label class="field">
            <span>Effective date</span>
            <input v-model="form.effective_date" type="date">
          </label>

          <label class="field">
            <span>Wage order no. (optional)</span>
            <input v-model="form.order_no" maxlength="50" :placeholder="defaultOrderNo">
          </label>
        </template>
      </div>

      <footer class="foot">
        <button type="button" class="btn" :disabled="busy" @click="emit('close')">Cancel</button>
        <button type="button" class="btn primary" :disabled="busy || !form.region_code" @click="save">
          <Save :size="15" /> {{ busy ? 'Saving...' : 'Save minimum' }}
        </button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.backdrop { position: fixed; inset: 0; z-index: 300; display: grid; place-items: center; padding: 16px; background: rgba(5, 15, 30, 0.6); }
.modal { display: flex; width: 100%; max-width: 620px; max-height: 92vh; flex-direction: column; overflow: hidden; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-card); }
.head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 20px 22px 14px; border-bottom: 1px solid var(--border-soft); }
.head h2 { margin: 0; color: var(--text-primary); font-size: 18px; }
.head p { margin: 4px 0 0; color: var(--text-secondary); font-size: 12px; }
.icon-btn { display: grid; width: 34px; height: 34px; flex-shrink: 0; place-items: center; border: 1px solid var(--border); border-radius: 8px; background: transparent; color: var(--text-secondary); cursor: pointer; }
.body { display: grid; gap: 14px; overflow-y: auto; padding: 18px 22px; }
.field { display: grid; gap: 6px; text-transform: none; letter-spacing: normal; }
.field > span { color: var(--text-muted); font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
.field select, .field input { min-height: 40px; padding: 0 12px; border: 1px solid var(--border); border-radius: 9px; background: var(--bg-card-soft); color: var(--text-primary); font-family: inherit; font-size: 13px; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.current { display: flex; min-height: 40px; align-items: center; color: var(--green); font-size: 15px; }
.money { display: flex; align-items: center; gap: 8px; }
.money b { color: var(--text-muted); }
.money input { flex: 1; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.loc-list { display: grid; gap: 6px; }
.loc { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-card-soft); color: var(--text-secondary); cursor: pointer; text-transform: none; letter-spacing: normal; }
.loc input { width: 16px; height: 16px; accent-color: var(--primary); }
.loc span { display: grid; gap: 1px; }
.loc strong { color: var(--text-primary); font-size: 13px; }
.loc small { color: var(--text-muted); font-size: 11px; }
.loc.on { border-color: var(--primary); background: var(--primary-soft); }
.loc.locked { cursor: default; opacity: .85; }
.result { margin: -4px 0 0; color: var(--green); font-size: 13px; }
.result b { font-size: 15px; }
.chip { display: inline-flex; align-items: center; gap: 5px; padding: 5px 11px; border: 1px solid var(--border); border-radius: 999px; background: var(--bg-card-soft); color: var(--text-primary); font-family: inherit; font-size: 12px; font-weight: 600; }
.chip small { color: var(--text-muted); font-weight: 500; }
.chip.add { border-style: dashed; color: var(--text-secondary); cursor: pointer; }
.chip.add.on { border-style: solid; border-color: var(--primary); background: var(--primary-soft); color: var(--text-primary); }
.sub { margin-top: 4px; color: var(--text-muted); font-size: 12px; }
.hint { margin: 0; color: var(--text-muted); font-size: 12px; }
.error { margin: 0; padding: 10px 12px; border-radius: 9px; background: var(--red-soft); color: var(--red); font-size: 13px; }
.foot { display: flex; justify-content: flex-end; gap: 8px; padding: 14px 22px; border-top: 1px solid var(--border-soft); }
.btn { display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 16px; border: 1px solid var(--border); border-radius: 9px; background: transparent; color: var(--text-primary); font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
.btn.primary { border-color: var(--primary); background: var(--primary); color: #fff; }
.btn:disabled { cursor: not-allowed; opacity: .6; }
@media (max-width: 560px) { .grid2 { grid-template-columns: 1fr; } }
</style>
