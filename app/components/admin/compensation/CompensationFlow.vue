<script setup lang="ts">
import { CheckCircle2, History, MapPinned, PlusCircle } from 'lucide-vue-next'

/**
 * The Compensation flow, shown at the top of its pages so HR always knows
 * where they are and what comes next:
 *
 *   1 Regional Rates     locations, their region and the current minimum
 *   2 New Minimum Wage   record a new minimum and choose whose salary changes
 *   3 Wage Adjustments   approve, then apply the salary changes
 *   History              Wage Order History (read only)
 */
const props = defineProps<{
  current: 'rates' | 'new' | 'adjustments' | 'history'
}>()

const STEPS = [
  { key: 'rates', no: '1', title: 'Regional Rates', text: 'Locations and the current minimum per region', to: '/admin/settings/compensation/regional-rates', icon: MapPinned },
  { key: 'new', no: '2', title: 'New Minimum Wage', text: 'Record a new minimum and pick the employees', to: '/admin/settings/compensation/wage-adjustments/new', icon: PlusCircle },
  { key: 'adjustments', no: '3', title: 'Wage Adjustments', text: 'Approve, then apply the new salaries', to: '/admin/settings/compensation/wage-adjustments', icon: CheckCircle2 },
] as const
</script>

<template>
  <nav class="flow" aria-label="Compensation steps">
    <ol>
      <li v-for="s in STEPS" :key="s.key">
        <NuxtLink :to="s.to" class="step" :class="{ on: props.current === s.key }" :aria-current="props.current === s.key ? 'step' : undefined">
          <span class="no">{{ s.no }}</span>
          <span class="text">
            <strong><component :is="s.icon" :size="14" /> {{ s.title }}</strong>
            <small>{{ s.text }}</small>
          </span>
        </NuxtLink>
      </li>
    </ol>
    <!-- <NuxtLink to="/admin/settings/compensation/wage-orders" class="history" :class="{ on: props.current === 'history' }">
      <History :size="14" /> Wage Order History
    </NuxtLink> -->
  </nav>
</template>

<style scoped>
.flow { display: flex; flex-wrap: wrap; align-items: stretch; gap: 10px; margin-bottom: 14px; }
.flow ol { display: grid; flex: 1 1 640px; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 0; padding: 0; list-style: none; counter-reset: none; }
.step { position: relative; display: flex; height: 100%; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 11px; background: var(--bg-card); color: inherit; text-decoration: none; }
.step:hover, .step:focus-visible { border-color: var(--primary); outline: none; }
.step.on { border-color: var(--primary); background: var(--primary-soft); }
.no { display: grid; width: 26px; height: 26px; flex-shrink: 0; place-items: center; border: 1px solid var(--border); border-radius: 50%; color: var(--text-secondary); font-size: 12px; font-weight: 700; }
.step.on .no { border-color: var(--primary); background: var(--primary); color: #fff; }
.text { display: grid; gap: 2px; min-width: 0; }
.text strong { display: inline-flex; align-items: center; gap: 5px; color: var(--text-primary); font-size: 13px; }
.text small { overflow: hidden; color: var(--text-muted); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.history { display: inline-flex; align-items: center; gap: 6px; padding: 0 14px; border: 1px dashed var(--border); border-radius: 11px; color: var(--text-secondary); font-size: 12px; font-weight: 600; text-decoration: none; }
.history:hover, .history.on { border-color: var(--primary); color: var(--primary); }
@media (max-width: 760px) {
  .flow ol { grid-template-columns: 1fr; }
  .history { padding: 10px 14px; }
}
</style>
