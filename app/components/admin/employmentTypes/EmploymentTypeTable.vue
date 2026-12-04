<script setup lang="ts">
import { BriefcaseBusiness, Pencil, Trash2 } from 'lucide-vue-next'
import BaseDataTable from '~/components/shared-table/BaseDataTable.vue'
import TableActionMenu from '~/components/shared-table/TableActionMenu.vue'
import type { EmploymentTypeRecord } from '~/composables/admin/employmentTypes/useEmploymentTypeApi'

defineProps<{
  employmentTypes: EmploymentTypeRecord[]
}>()

const emit = defineEmits<{
  edit: [item: EmploymentTypeRecord]
  delete: [item: EmploymentTypeRecord]
}>()

const isStatusActive = (status: string | boolean | number) =>
  status === 'active' || status === 'Active' || status === '1' || status === true || status === 1

// Three-dots menu, same as the other modules
const rowActions = [
  { key: 'edit', label: 'Edit', icon: Pencil },
  { key: 'delete', label: 'Delete', icon: Trash2, danger: true, dividerBefore: true },
]

const handleAction = (key: string, item: EmploymentTypeRecord) => {
  if (key === 'edit') emit('edit', item)
  if (key === 'delete') emit('delete', item)
}
</script>

<template>
  <BaseDataTable
    class="employment-type-directory"
    title="Employment Types"
    description="Employee classifications, categories and appointment statuses."
    :has-rows="employmentTypes.length > 0"
    min-width="820px"
    empty-title="No employment types found"
    empty-description="Click &quot;Add Employment Type&quot; to create one."
  >
    <template #headers>
      <th>Employment Type</th>
      <th>Description</th>
      <th>Assigned Employees</th>
      <th>Status</th>
      <th class="action-column">Actions</th>
    </template>

    <template #rows>
      <tr
        v-for="item in employmentTypes"
        :key="item.id"
      >
        <!-- EMPLOYMENT TYPE -->
        <td>
          <span class="type-name">{{ item.name }}</span>
        </td>

        <!-- DESCRIPTION -->
        <td>
          <p class="description">
            {{ item.description || 'No description provided' }}
          </p>
        </td>

        <!-- ASSIGNED EMPLOYEES -->
        <td>
          <span class="count-badge">
            {{ item.employments_count ?? 0 }}
            {{ (item.employments_count ?? 0) === 1 ? 'employee' : 'employees' }}
          </span>
        </td>

        <!-- STATUS -->
        <td>
          <span
            class="status-badge"
            :class="isStatusActive(item.status) ? 'active' : 'inactive'"
          >
            <span class="status-dot" />
            {{ isStatusActive(item.status) ? 'Active' : 'Inactive' }}
          </span>
        </td>

        <!-- ACTIONS -->
        <td class="action-column">
          <TableActionMenu
            :items="rowActions"
            :label="`Actions for ${item.name}`"
            @select="handleAction($event, item)"
          />
        </td>
      </tr>
    </template>

    <template #empty>
      <div class="type-empty">
        <BriefcaseBusiness :size="34" />
        <strong>No employment types found</strong>
        <span>Click "Add Employment Type" to create one.</span>
      </div>
    </template>
  </BaseDataTable>
</template>

<style scoped>
.type-name {
  color: var(--text-primary);
  font-size: 11px;
  font-weight: 650;
}

.description {
  margin: 0;
  max-width: 360px;
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.45;
}

.count-badge {
  display: inline-flex;
  align-items: center;
  padding: 5px 10px;
  border-radius: 20px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 9px;
  font-weight: 700;
  white-space: nowrap;
}

/* STATUS: same pill as Positions, Departments and Employee Lifecycle */
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 20px;
  font-size: 9px;
  font-weight: 700;
  white-space: nowrap;
}

.status-dot {
  width: 5px;
  height: 5px;
  flex-shrink: 0;
  border-radius: 50%;
  background: currentColor;
}

.status-badge.active {
  background: var(--green-soft);
  color: var(--green);
}

.status-badge.inactive {
  background: var(--red-soft, rgba(239, 68, 68, 0.12));
  color: var(--red, #ef4444);
}

/* ACTIONS */
.action-column {
  width: 1%;
  text-align: right;
  white-space: nowrap;
}

.type-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 36px 16px;
  color: var(--text-muted);
  font-size: 11px;
}

.type-empty strong {
  color: var(--text-primary);
  font-size: 13px;
}
</style>