<script setup lang="ts">
import UndertimeRequestForm from '~/components/employee/undertime/UndertimeRequestForm.vue'

// /employee/undertime/edit?id=123 — pending requests only
definePageMeta({ layout: false, middleware: 'employee' })
useHead({ title: 'Edit Undertime Request | RWorkCentral' })
</script>

<template>
  <UndertimeRequestForm mode="edit" />
</template>
