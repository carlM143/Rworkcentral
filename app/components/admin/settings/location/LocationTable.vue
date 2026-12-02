<script setup lang="ts">
import { MapPin, Pencil, Power, Trash2 } from 'lucide-vue-next'
import BaseDataTable from '~/components/shared-table/BaseDataTable.vue'
import BaseTableFooter from '~/components/shared-table/BaseTableFooter.vue'
import TableActionMenu from '~/components/shared-table/TableActionMenu.vue'
import type { LocationGroup } from '~/types/settings/location'

defineProps<{
  locations: LocationGroup[]
  loading?: boolean
  showingFrom: number
  showingTo: number
  totalItems: number
  totalPages: number
}>()

const page = defineModel<number>('page', { default: 1 })

const emit = defineEmits<{
  edit: [location: LocationGroup]
  toggle: [location: LocationGroup]
  delete: [location: LocationGroup]
}>()

const menuItems = (location: LocationGroup) => [
  { key: 'edit', label: 'Edit Location', icon: Pencil },
  { key: 'toggle', label: location.status ? 'Set Inactive' : 'Set Active', icon: Power },
  { key: 'delete', label: 'Delete Location', icon: Trash2, danger: true, dividerBefore: true },
]

const onSelect = (key: string, location: LocationGroup) => {
  if (key === 'edit') emit('edit', location)
  else if (key === 'toggle') emit('toggle', location)
  else if (key === 'delete') emit('delete', location)
}
</script>

<template>
  <BaseDataTable
    title="Location Directory"
    description="Locations are assigned to employees, holidays and calendar events."
    :has-rows="locations.length > 0"
    :loading="loading"
    min-width="760px"
    empty-title="No locations found"
    empty-description="Add a location or change your filters."
  >
    <template #headers>
      <th>Location</th>
      <th>City / Province</th>
      <th class="text-right">Employees</th>
      <th>Status</th>
      <th />
    </template>

    <template #rows>
      <tr v-for="location in locations" :key="location.key">
        <td>
          <div class="name-cell">
            <span class="name-icon"><MapPin :size="15" /></span>
            <strong>{{ location.location_name }}</strong>
          </div>
        </td>
        <td>{{ location.city }}<template v-if="location.province">, {{ location.province }}</template></td>
        <td class="text-right">{{ location.employees }}</td>
        <td>
          <span class="status-pill" :class="location.status ? 'status-pill--active' : 'status-pill--inactive'">
            {{ location.status ? 'Active' : 'Inactive' }}
          </span>
        </td>
        <td class="text-right">
          <TableActionMenu
            :items="menuItems(location)"
            :label="`Actions for ${location.location_name}`"
            @select="onSelect($event, location)"
          />
        </td>
      </tr>
    </template>
  </BaseDataTable>

  <BaseTableFooter
    v-model="page"
    :showing-from="showingFrom"
    :showing-to="showingTo"
    :total-items="totalItems"
    :total-pages="totalPages"
    item-label="locations"
  />
</template>

<style scoped>
.name-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.name-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: rgba(36, 107, 253, 0.1);
  color: var(--primary);
}
</style>
