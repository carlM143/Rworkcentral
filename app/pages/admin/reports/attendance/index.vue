<script setup lang="ts">
import PerfectAttendanceReport from '~/components/admin/reports/attendance/PerfectAttendanceReport.vue'
</script>

<template>
  <section class="attendance-page">
    <PageHeader
      title="Attendance Reports"
      description="Employees with perfect attendance for a month: no late, undertime or absence."
    />
    <PerfectAttendanceReport />
  </section>
</template>

<style scoped>
.attendance-page { max-width: 1660px; margin: auto; display: grid; gap: 16px; }
</style>
