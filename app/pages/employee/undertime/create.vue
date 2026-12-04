<script setup lang="ts">
import UndertimeRequestForm from '~/components/employee/undertime/UndertimeRequestForm.vue'

definePageMeta({ layout: false, middleware: 'employee' })
useHead({ title: 'New Undertime Request | RWorkCentral' })
</script>

<template>
  <UndertimeRequestForm mode="create" />
</template>
