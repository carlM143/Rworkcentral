<script setup lang="ts">
import OvertimeRequestForm from '~/components/employee/overtime/OvertimeRequestForm.vue'

definePageMeta({ layout: false, middleware: 'employee' })
useHead({ title: 'New Overtime Request | RWorkCentral' })
</script>

<template>
  <OvertimeRequestForm mode="create" />
</template>
