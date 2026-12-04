<script setup lang="ts">
import OvertimeRequestForm from '~/components/employee/overtime/OvertimeRequestForm.vue'

// /employee/overtime/edit?id=123 — pending requests only
definePageMeta({ layout: false, middleware: 'employee' })
useHead({ title: 'Edit Overtime Request | RWorkCentral' })
</script>

<template>
  <OvertimeRequestForm mode="edit" />
</template>
