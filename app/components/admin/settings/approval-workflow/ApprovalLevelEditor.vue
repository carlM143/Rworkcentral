<!--
  One approval level: choose the department, then tick the positions that approve,
  and whether any one of them or all of them must approve.
-->
<script setup lang="ts">
import { Check, Trash2 } from 'lucide-vue-next'
import type {
  ApprovalDepartmentOption,
  ApprovalLevel,
  ApprovalPositionOption,
} from '~/types/settings/approvalWorkflow'

const props = defineProps<{
  index: number
  departments: ApprovalDepartmentOption[]
  /** positions per department id (loaded on demand by the page) */
  positions: Record<number, ApprovalPositionOption[] | undefined>
  /** department being configured (marked "requester's department") */
  ownDepartmentId: number
  disabled?: boolean
}>()

const emit = defineEmits<{
  remove: []
  'need-positions': [departmentId: number]
}>()

const level = defineModel<ApprovalLevel>({ required: true })

const options = computed(() =>
  level.value.department_id ? props.positions[level.value.department_id] : undefined,
)

watch(() => level.value.department_id, (id) => {
  if (id && !props.positions[id]) emit('need-positions', id)
}, { immediate: true })

const changeDepartment = (event: Event) => {
  const id = Number((event.target as HTMLSelectElement).value) || null
  level.value = { ...level.value, department_id: id, position_ids: [] }
}

const togglePosition = (id: number) => {
  const ids = level.value.position_ids
  level.value = {
    ...level.value,
    position_ids: ids.includes(id) ? ids.filter(p => p !== id) : [...ids, id],
  }
}
</script>

<template>
  <li class="level" :class="{ empty: !level.position_ids.length }">
    <div class="level-head">
      <span class="level-no">{{ index + 1 }}</span>
      <strong>Level {{ index + 1 }}</strong>
      <button
        type="button"
        class="icon-btn"
        :disabled="disabled"
        :aria-label="`Remove level ${index + 1}`"
        @click="emit('remove')"
      >
        <Trash2 :size="14" />
      </button>
    </div>

    <div class="level-grid">
      <label class="field-label" :for="`lvl-dept-${level.id}`">Department</label>
      <select
        :id="`lvl-dept-${level.id}`"
        :value="level.department_id ?? ''"
        :disabled="disabled"
        @change="changeDepartment"
      >
        <option value="" disabled>Select department</option>
        <option v-for="d in departments" :key="d.id" :value="d.id">
          {{ d.department_name }}{{ d.id === ownDepartmentId ? ' (requester’s department)' : '' }}
        </option>
      </select>

      <span class="field-label">Approver positions</span>
      <div class="positions">
        <p v-if="!level.department_id" class="hint">Select a department first.</p>
        <p v-else-if="!options" class="hint">Loading positions…</p>
        <p v-else-if="!options.length" class="hint">This department has no positions.</p>
        <template v-else>
          <button
            v-for="p in options"
            :key="p.id"
            type="button"
            class="pos-chip"
            :class="{ on: level.position_ids.includes(p.id) }"
            :aria-pressed="level.position_ids.includes(p.id)"
            :disabled="disabled"
            @click="togglePosition(p.id)"
          >
            <Check v-if="level.position_ids.includes(p.id)" :size="12" />
            {{ p.position }}
          </button>
        </template>
      </div>

      <span class="field-label">Who must approve</span>
      <div class="rule" role="radiogroup" :aria-label="`Level ${index + 1} rule`">
        <label :class="{ on: level.rule === 'any' }">
          <input v-model="level.rule" type="radio" value="any" :disabled="disabled">
          Any one of them
        </label>
        <label :class="{ on: level.rule === 'all' }">
          <input v-model="level.rule" type="radio" value="all" :disabled="disabled">
          All of them
        </label>
      </div>
    </div>
  </li>
</template>

<style scoped>
.level { padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-card); }
.level.empty { border-style: dashed; }
.level-head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.level-head strong { flex: 1; color: var(--text-primary); font-size: 13px; }
.level-no { display: grid; width: 24px; height: 24px; place-items: center; border-radius: 50%; background: var(--primary); color: #fff; font-size: 12px; font-weight: 700; }
.level-grid { display: grid; grid-template-columns: 150px minmax(0, 1fr); align-items: center; gap: 10px 12px; }
.field-label { color: var(--text-muted); font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
select { min-height: 36px; padding: 0 10px; border: 1px solid var(--border); border-radius: 9px; background: var(--bg-card-soft); color: var(--text-primary); font-family: inherit; font-size: 13px; }
.positions { display: flex; flex-wrap: wrap; gap: 6px; }
.hint { margin: 0; color: var(--text-muted); font-size: 12px; }
.pos-chip { display: inline-flex; align-items: center; gap: 4px; padding: 5px 10px; border: 1px solid var(--border); border-radius: 999px; background: var(--bg-card-soft); color: var(--text-secondary); font-family: inherit; font-size: 12px; cursor: pointer; }
.pos-chip.on { border-color: var(--primary); background: var(--primary-soft); color: var(--text-primary); font-weight: 600; }
.pos-chip:focus-visible, .icon-btn:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.rule { display: flex; flex-wrap: wrap; gap: 6px; }
.rule label { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border: 1px solid var(--border); border-radius: 8px; color: var(--text-secondary); font-size: 12px; cursor: pointer; }
.rule label.on { border-color: var(--primary); color: var(--text-primary); }
.rule input { accent-color: var(--primary); }
.icon-btn { display: grid; width: 30px; height: 30px; place-items: center; border: 1px solid var(--border); border-radius: 8px; background: transparent; color: var(--text-muted); cursor: pointer; }
.icon-btn:hover:not(:disabled) { border-color: var(--red); color: var(--red); }

@media (max-width: 640px) {
  .level-grid { grid-template-columns: 1fr; }
}
</style>
