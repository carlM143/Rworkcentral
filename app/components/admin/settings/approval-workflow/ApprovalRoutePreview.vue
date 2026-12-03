<!-- Where a request filed by an employee of the department goes, step by step. -->
<script setup lang="ts">
import { CheckCircle2, ShieldCheck, UserRound, Users } from 'lucide-vue-next'
import type {
  ApprovalDepartmentOption,
  ApprovalPositionOption,
  ApprovalRequestFlow,
  ApprovalRequestTypeMeta,
} from '~/types/settings/approvalWorkflow'

const props = defineProps<{
  flow: ApprovalRequestFlow
  meta: ApprovalRequestTypeMeta
  companyName: string
  departmentName: string
  departments: ApprovalDepartmentOption[]
  positions: Record<number, ApprovalPositionOption[] | undefined>
}>()

const deptName = (id: number | null) => props.departments.find(d => d.id === id)?.department_name ?? '—'

const positionNames = (departmentId: number | null, ids: number[]) => {
  const list = departmentId ? props.positions[departmentId] ?? [] : []
  return ids.map(id => list.find(p => p.id === id)?.position ?? `Position #${id}`)
}

const steps = computed(() =>
  props.flow.levels
    .filter(level => level.position_ids.length)
    .map((level, index) => {
      const names = positionNames(level.department_id, level.position_ids)
      return {
        title: `Level ${index + 1}`,
        who: names.join(', '),
        where: deptName(level.department_id),
        rule: names.length > 1
          ? (level.rule === 'all' ? 'All of them must approve' : 'Any one of them approves')
          : 'Approves',
      }
    }),
)
</script>

<template>
  <ol class="route">
    <li class="node start">
      <span class="node-icon"><UserRound :size="15" /></span>
      <div>
        <strong>Employee files {{ meta.label.toLowerCase() }}</strong>
        <span>{{ departmentName }} · {{ companyName }}</span>
      </div>
    </li>

    <template v-if="!flow.requires_approval">
      <li class="node done">
        <span class="node-icon"><CheckCircle2 :size="15" /></span>
        <div>
          <strong>Approved automatically</strong>
          <span>No approval needed for this request type.</span>
        </div>
      </li>
    </template>

    <template v-else>
      <li v-for="step in steps" :key="step.title" class="node">
        <span class="node-icon"><Users :size="15" /></span>
        <div>
          <strong>{{ step.title }}: {{ step.who }}</strong>
          <span>{{ step.where }} · {{ step.rule }}</span>
        </div>
      </li>

      <li v-if="!steps.length && !flow.hr_final" class="node warn">
        <span class="node-icon"><Users :size="15" /></span>
        <div>
          <strong>No approver set</strong>
          <span>Add a level or turn on HR final approval.</span>
        </div>
      </li>

      <li v-if="flow.hr_final" class="node hr">
        <span class="node-icon"><ShieldCheck :size="15" /></span>
        <div>
          <strong>HR final approval</strong>
          <span>Users with the Approve permission for {{ meta.label }}</span>
        </div>
      </li>

      <li class="node done">
        <span class="node-icon"><CheckCircle2 :size="15" /></span>
        <div>
          <strong>Approved</strong>
          <span>Any rejection along the way rejects the request.</span>
        </div>
      </li>
    </template>
  </ol>
</template>

<style scoped>
.route { position: relative; display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.node { position: relative; display: flex; gap: 10px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 9px; background: var(--bg-card-soft); }
.node:not(:last-child)::after { content: ''; position: absolute; bottom: -11px; left: 25px; width: 2px; height: 10px; background: var(--border); }
.node-icon { display: grid; width: 28px; height: 28px; flex-shrink: 0; place-items: center; border-radius: 8px; background: var(--primary-soft); color: var(--primary); }
.node strong { display: block; color: var(--text-primary); font-size: 12px; }
.node span { display: block; margin-top: 2px; color: var(--text-secondary); font-size: 11px; line-height: 1.4; }
.node.start .node-icon { background: var(--bg-card); color: var(--text-secondary); }
.node.hr .node-icon { background: var(--orange-soft); color: var(--orange); }
.node.done .node-icon { background: var(--green-soft); color: var(--green); }
.node.warn { border-color: var(--red); }
.node.warn .node-icon { background: var(--red-soft); color: var(--red); }
</style>
