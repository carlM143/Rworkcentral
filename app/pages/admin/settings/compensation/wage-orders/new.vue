<script setup lang="ts">
/**
 * Old "Add Wage Order" link: a new minimum wage is recorded only with
 * New Minimum Wage in Wage Adjustments.
 */
definePageMeta({
  layout: 'admin',
  middleware: [
    () => navigateTo('/admin/settings/compensation/wage-adjustments/new', { replace: true }),
  ],
})
</script>

<template>
  <div />
</template>
