<script setup lang="ts">
/**
 * Old "Apply to Employees" page: salaries are adjusted only through
 * New Minimum Wage › Wage Adjustments.
 */
definePageMeta({
  layout: 'admin',
  middleware: [
    () => navigateTo('/admin/settings/compensation/wage-adjustments', { replace: true }),
  ],
})
</script>

<template>
  <div />
</template>
