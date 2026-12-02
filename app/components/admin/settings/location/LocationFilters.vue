<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'
import type { LocationStatusFilter } from '~/types/settings/location'

const search = defineModel<string>('search', { default: '' })
const status = defineModel<LocationStatusFilter>('status', { default: '' })

defineEmits<{ reset: [] }>()
</script>

<template>
  <div class="location-filters">
    <AppInput v-model="search" searchable clearable placeholder="Search location, city or province..." />

    <select v-model="status" class="filter-select" aria-label="Filter by status">
      <option value="">All Status</option>
      <option value="active">Active</option>
      <option value="inactive">Inactive</option>
    </select>

    <AppButton variant="secondary" :icon="RotateCcw" @click="$emit('reset')">Reset</AppButton>
  </div>
</template>

<style scoped>
.location-filters {
  display: grid;
  grid-template-columns: minmax(260px, 1fr) 170px auto;
  gap: 8px;
  margin-bottom: 14px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-card);
  box-shadow: var(--shadow);
}

.filter-select {
  height: 40px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  outline: 0;
  background: var(--bg-card);
  color: var(--text-primary);
  font-size: 12px;
  cursor: pointer;
}

@media (max-width: 900px) {
  .location-filters {
    grid-template-columns: 1fr;
  }
}
</style>
