<script setup lang="ts">
import WfhRequestsPanel from '~/components/admin/wfh/WfhRequestsPanel.vue'
import WfhDocumentsPanel from '~/components/admin/wfh/WfhDocumentsPanel.vue'
import WfhProgressPanel from '~/components/admin/wfh/WfhProgressPanel.vue'

// Entry point used by pages/admin/wfh/requests, documents, and progress.
defineProps<{ page: 'requests' | 'list' | 'documents' | 'progress' }>()
</script>

<template>
  <WfhProgressPanel v-if="page === 'progress'" />
  <WfhDocumentsPanel v-else-if="page === 'documents'" />
  <WfhRequestsPanel v-else />
</template>
