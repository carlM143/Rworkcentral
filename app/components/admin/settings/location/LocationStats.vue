<script setup lang="ts">
import { CheckCircle2 } from 'lucide-vue-next'
import type { LocationStats } from '~/types/settings/location'

defineProps<{ stats: LocationStats }>()
</script>

<template>
  <div class="location-stats">
    <div class="stat">
      <span>Total Locations</span>
      <strong>{{ stats.total }}</strong>
      <small>Work locations</small>
    </div>
    <div class="stat">
      <span>Active</span>
      <strong>{{ stats.active }}</strong>
      <small class="green"><CheckCircle2 :size="13" /> Available for assignment</small>
    </div>
    <div class="stat">
      <span>Inactive</span>
      <strong>{{ stats.inactive }}</strong>
      <small>Kept for history</small>
    </div>
    <div class="stat">
      <span>Assigned Employees</span>
      <strong>{{ stats.employees }}</strong>
      <small>Employment records per location</small>
    </div>
  </div>
</template>

<style scoped>
.location-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}

.stat {
  padding: 16px 18px;
  border: 1px solid var(--border);
  border-radius: 11px;
  background: var(--bg-card);
  box-shadow: var(--shadow);
}

.stat > span {
  color: var(--text-secondary);
  font-size: 11px;
}

.stat strong {
  display: block;
  margin: 6px 0 2px;
  color: var(--text-primary);
  font-size: 24px;
}

.stat small {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--text-muted);
  font-size: 10px;
}

.stat small.green {
  color: #16a34a;
}

@media (max-width: 900px) {
  .location-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
