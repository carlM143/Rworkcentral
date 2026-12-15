<script setup lang="ts">
import { computed } from 'vue'
import type { TripApproval } from '~/composables/admin/drivers/useTripTicketApi'

const props = defineProps<{ approval: TripApproval | null | undefined }>()

const approval = computed<TripApproval>(() => props.approval ?? {
  status: 'approved',
  label: 'Approved',
  current_level: null,
  waiting_for: [],
  decided_by: null,
  decided_at: null,
  remarks: null,
  hr_final_required: false,
  steps: [],
  can_approve: false,
  can_reject: false,
  can_override: false,
})

const shortList = (names: string[]) =>
  names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} +${names.length - 2}`

const sub = computed(() => {
  const a = approval.value
  if (a.status === 'pending_department') return a.waiting_for.length ? `Waiting: ${shortList(a.waiting_for)}` : 'Waiting for approvers'
  if (a.status === 'pending_hr') return 'Waiting: HR final approval'
  if (a.status === 'approved') return a.decided_by ? `by ${a.decided_by}` : 'Approved'
  return a.decided_by ? `by ${a.decided_by}` : ''
})
</script>

<template>
  <div class="tab-cell">
    <span class="tab-badge" :class="`tab-${approval.status}`">
      <span class="tab-dot" />
      {{ approval.label }}
    </span>
    <small v-if="sub" class="tab-sub" :title="approval.remarks ?? undefined">{{ sub }}</small>
    <small v-if="approval.can_approve" class="tab-you">Your approval is needed</small>
  </div>
</template>

<style scoped>
.tab-cell { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.tab-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 650;
  white-space: nowrap;
}
.tab-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.tab-pending_department { background: rgba(245, 158, 11, 0.13); color: #f59e0b; }
.tab-pending_hr { background: rgba(124, 77, 255, 0.13); color: #8b5cf6; }
.tab-approved { background: rgba(34, 197, 94, 0.13); color: #16a663; }
.tab-rejected { background: rgba(239, 68, 68, 0.12); color: #ef4444; }
.tab-sub {
  max-width: 220px;
  overflow: hidden;
  color: var(--text-muted);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tab-you { color: var(--primary); font-size: 10.5px; font-weight: 650; }
</style>
