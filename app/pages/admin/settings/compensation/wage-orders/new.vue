<script setup lang="ts">
/**
 * Old "Add Wage Order" page. A new minimum wage is now recorded only with
 * "+ New Minimum Wage" in Wage Adjustments, so this link opens it there.
 */
definePageMeta({
  layout: 'admin',
  middleware: [
    () => navigateTo('/admin/settings/compensation/wage-adjustments?new=1', { replace: true }),
  ],
})
</script>

<template>
  <div />
</template>
