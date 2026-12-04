<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import NewMinimumWageWizard from '~/components/admin/compensation/NewMinimumWageWizard.vue'
import CompensationFlow from '~/components/admin/compensation/CompensationFlow.vue'

/**
 * Compensation › Wage Adjustments › Adjust Salaries.
 * Uses the minimum set in Regional Rates; no minimum is entered here.
 * Each step is its own page: ?step=1 (region & classification), 2 (employees), 3 (confirm).
 */
definePageMeta({ layout: 'admin' })
useHead({ title: 'Adjust Salaries | RWorkCentral' })

const route = useRoute()
const router = useRouter()
const toast = useToast()

const LIST = '/admin/settings/compensation/wage-adjustments'

// From Regional Rates › Update / Set minimum
const initialRegion = typeof route.query.region === 'string' ? route.query.region : undefined
const initialClassification = typeof route.query.classification === 'string' ? route.query.classification : undefined

// The first visit always starts at step 1 (a draft only exists after step 1)
const step = ref(1)
onMounted(() => {
  if (route.query.step !== '1') void router.replace({ query: { step: '1' } })
})

// Address bar ↔ wizard step
watch(step, (value) => {
  if (String(value) !== route.query.step) void router.push({ query: { step: String(value) } })
})
watch(() => route.query.step, (value) => {
  const n = Number(value) || 1
  if (n !== step.value) step.value = n
})

const onDone = (message: string) => {
  toast.success('Salary adjustments created', message)
  void router.replace(LIST)
}

const onClose = () => {
  void router.replace(LIST)
}
</script>

<template>
  <section class="nmw-page">
    <button type="button" class="back-link" @click="onClose">
      <ArrowLeft :size="14" /> Back to Wage Adjustments
    </button>

    <PageHeader
      title="Adjust Salaries"
      description="Choose a region: employees earning below its minimum (set in Regional Rates) get a salary adjustment, which waits for approval in Wage Adjustments."
    />

    <CompensationFlow current="new" />

    <NewMinimumWageWizard
      v-model:step="step"
      :initial-region="initialRegion"
      :initial-classification="initialClassification"
      @close="onClose"
      @done="onDone"
    />
  </section>
</template>

<style scoped>
.nmw-page { width: 100%; max-width: 1660px; margin: 0 auto; }
.back-link { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 10px; padding: 0; border: 0; background: transparent; color: var(--primary); font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
</style>
