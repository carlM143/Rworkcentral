<script setup lang="ts">
import { computed } from 'vue'
import { Check, Clock3, Hourglass, MinusCircle, X } from 'lucide-vue-next'
import type { TripApproval, TripApprovalStep } from '~/composables/admin/drivers/useTripTicketApi'

const props = defineProps<{ approval: TripApproval | null | undefined }>()

const STEP_LABELS: Record<TripApprovalStep['status'], string> = {
  pending: 'Pending',
  waiting: 'Waiting',
  approved: 'Approved',
  rejected: 'Rejected',
  skipped: 'Skipped',
  overridden: 'Overridden',
}

// Group department steps by level; HR is its own group
const groups = computed(() => {
  const steps = props.approval?.steps ?? []
  const map = new Map<string, { title: string, rule: string | null, steps: TripApprovalStep[] }>()
  for (const step of steps) {
    const key = step.level === null ? 'hr' : `l${step.level}`
    if (!map.has(key)) {
      map.set(key, {
        title: step.level === null ? 'HR final approval' : `Level ${step.level}`,
        rule: step.level === null ? null : step.rule === 'all' ? 'All must approve' : 'Any one approves',
        steps: [],
      })
    }
    map.get(key)!.steps.push(step)
  }
  return [...map.values()]
})

const when = (v: string | null) =>
  v ? new Date(v.replace(' ', 'T')).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''
</script>

<template>
  <div class="tas">
    <p v-if="!groups.length" class="tas-empty">
      {{ approval?.status === 'approved' ? 'Approved (no approval steps recorded).' : 'No approval steps.' }}
    </p>

    <div v-for="group in groups" :key="group.title" class="tas-group">
      <div class="tas-head">
        <strong>{{ group.title }}</strong>
        <span v-if="group.rule">{{ group.rule }}</span>
      </div>
      <ul>
        <li v-for="(step, i) in group.steps" :key="`${group.title}-${i}`" :class="`tas-${step.status}`">
          <span class="tas-icon">
            <Check v-if="step.status === 'approved'" :size="13" />
            <X v-else-if="step.status === 'rejected'" :size="13" />
            <Clock3 v-else-if="step.status === 'pending'" :size="13" />
            <Hourglass v-else-if="step.status === 'waiting'" :size="13" />
            <MinusCircle v-else :size="13" />
          </span>
          <div class="tas-who">
            <strong>{{ step.name }}</strong>
            <small>{{ step.position || '—' }}<template v-if="step.acted_at"> · {{ when(step.acted_at) }}</template></small>
            <em v-if="step.remarks">“{{ step.remarks }}”</em>
          </div>
          <span class="tas-status">{{ STEP_LABELS[step.status] ?? step.status }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.tas { display: grid; gap: 10px; }
.tas-empty { margin: 0; color: var(--text-muted); font-size: 12px; }
.tas-group { border: 1px solid var(--border); border-radius: 10px; background: var(--bg-card-soft); }
.tas-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--border); font-size: 12px; }
.tas-head span { color: var(--text-muted); font-size: 11px; }
.tas ul { margin: 0; padding: 4px; list-style: none; }
.tas li { display: flex; align-items: flex-start; gap: 10px; padding: 8px; border-radius: 8px; }
.tas-icon { display: grid; flex-shrink: 0; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--bg-card); color: var(--text-muted); }
.tas-who { display: flex; flex: 1; flex-direction: column; min-width: 0; gap: 2px; font-size: 12px; }
.tas-who small { color: var(--text-muted); font-size: 11px; }
.tas-who em { color: var(--text-secondary); font-size: 11px; font-style: normal; }
.tas-status { flex-shrink: 0; color: var(--text-muted); font-size: 11px; font-weight: 650; }
.tas-approved .tas-icon { background: rgba(34, 197, 94, 0.15); color: #16a663; }
.tas-approved .tas-status { color: #16a663; }
.tas-rejected .tas-icon { background: rgba(239, 68, 68, 0.14); color: #ef4444; }
.tas-rejected .tas-status { color: #ef4444; }
.tas-pending .tas-icon { background: rgba(245, 158, 11, 0.15); color: #f59e0b; }
.tas-pending .tas-status { color: #f59e0b; }
.tas-overridden .tas-status, .tas-skipped .tas-status { color: var(--text-muted); }
</style>
