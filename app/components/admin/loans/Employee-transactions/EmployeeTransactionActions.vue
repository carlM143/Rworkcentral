<script setup lang="ts">
import { Eye } from 'lucide-vue-next'

import type { EmployeeLoanTransaction } from '~/types/loans/employee-loan-transactions/employeeLoan'

const props = defineProps<{ transaction: EmployeeLoanTransaction }>()

// The details page loads the loan's history to show balances, so it needs both ids.
const viewDetails = () => navigateTo({
  path: '/admin/loans/transactions/show',
  query: {
    id: String(props.transaction.id),
    ...(props.transaction.employeeLoanId ? { loan: String(props.transaction.employeeLoanId) } : {}),
  },
})
</script>

<template>
  <button
    type="button"
    class="table-action-button"
    aria-label="View transaction details"
    :disabled="!transaction.employeeLoanId"
    @click="viewDetails"
  >
    <Eye :size="16" />
  </button>
</template>
