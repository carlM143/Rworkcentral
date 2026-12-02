<script setup lang="ts">
import { ArrowLeft, Plus, RefreshCw } from 'lucide-vue-next'

import LocationStats from '~/components/admin/settings/location/LocationStats.vue'
import LocationFilters from '~/components/admin/settings/location/LocationFilters.vue'
import LocationTable from '~/components/admin/settings/location/LocationTable.vue'
import LocationFormModal from '~/components/admin/settings/location/LocationFormModal.vue'
import LocationDeleteDialog from '~/components/admin/settings/location/LocationDeleteDialog.vue'
import { getLocationErrorMessage, useLocations } from '~/composables/admin/settings/useLocations'
import type { LocationActionFailure, LocationFormData, LocationGroup } from '~/types/settings/location'

definePageMeta({ layout: 'admin' })

const router = useRouter()
const { success, error: toastError, warning } = useToast()

const {
  loading,
  errorMessage,
  search,
  status,
  currentPage,
  filteredGroups,
  paginatedGroups,
  totalPages,
  showingFrom,
  showingTo,
  stats,
  loadLocations,
  loadCompanies,
  resetFilters,
  createLocation,
  updateLocation,
  toggleLocationStatus,
  deleteLocation,
} = useLocations()

onMounted(() => {
  loadLocations()
  loadCompanies()
})

const failureText = (failures: LocationActionFailure[]) =>
  failures.map(({ record, message }) => `${record.company?.company_name ?? 'Company'}: ${message}`).join(' ')

// =====================================================
// ADD / EDIT
// =====================================================

const modalOpen = ref(false)
const editing = ref<LocationGroup | null>(null)
const saving = ref(false)
const formError = ref('')

const openAdd = () => {
  editing.value = null
  formError.value = ''
  modalOpen.value = true
}

const openEdit = (location: LocationGroup) => {
  editing.value = location
  formError.value = ''
  modalOpen.value = true
}

const closeModal = () => {
  modalOpen.value = false
  editing.value = null
}

const handleSubmit = async (form: LocationFormData) => {
  formError.value = ''
  saving.value = true

  try {
    if (editing.value) {
      const failures = await updateLocation(editing.value, form)
      if (failures.length) {
        warning('Location Partially Updated', failureText(failures), 8000)
      } else {
        success('Location Updated', `${form.location_name.trim()} was updated.`)
      }
    } else {
      await createLocation(form)
      success('Location Created', `${form.location_name.trim()} was added.`)
    }
    closeModal()
  } catch (problem) {
    formError.value = problem instanceof Error && !(problem as { data?: unknown }).data
      ? problem.message
      : getLocationErrorMessage(problem, 'Unable to save the location.')
    toastError('Save Failed', formError.value)
  } finally {
    saving.value = false
  }
}

// =====================================================
// STATUS / DELETE
// =====================================================

const handleToggle = async (location: LocationGroup) => {
  const { status: next, failures } = await toggleLocationStatus(location)

  if (failures.length) {
    toastError('Update Failed', failureText(failures))
  } else {
    success('Location Updated', `${location.location_name} is now ${next ? 'active' : 'inactive'}.`)
  }
}

const deleting = ref<LocationGroup | null>(null)
const deleteBusy = ref(false)

const handleDelete = async () => {
  if (!deleting.value) return
  const location = deleting.value
  deleteBusy.value = true

  try {
    const failures = await deleteLocation(location)

    if (!failures.length) {
      success('Location Deleted', `${location.location_name} was deleted.`)
    } else if (failures.length === location.records.length) {
      toastError('Delete Failed', failureText(failures))
    } else {
      warning('Location Partially Deleted', failureText(failures), 8000)
    }
    deleting.value = null
  } finally {
    deleteBusy.value = false
  }
}
</script>

<template>
  <section class="locations-page">
    <button type="button" class="back-button" @click="router.push('/admin/settings')">
      <ArrowLeft :size="15" />
      Back to Settings
    </button>

    <PageHeader
      title="Locations"
      description="Manage the work locations used by your companies. Assign them to a company in Company Information."
    >
      <AppButton variant="secondary" :icon="RefreshCw" :disabled="loading" @click="loadLocations">
        Refresh
      </AppButton>
      <AppButton :icon="Plus" @click="openAdd">
        Add Location
      </AppButton>
    </PageHeader>

    <div v-if="errorMessage" class="api-error" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" @click="loadLocations">Retry</button>
    </div>

    <LocationStats :stats="stats" />

    <LocationFilters
      v-model:search="search"
      v-model:status="status"
      @reset="resetFilters"
    />

    <LocationTable
      v-model:page="currentPage"
      :locations="paginatedGroups"
      :loading="loading"
      :showing-from="showingFrom"
      :showing-to="showingTo"
      :total-items="filteredGroups.length"
      :total-pages="totalPages"
      @edit="openEdit"
      @toggle="handleToggle"
      @delete="deleting = $event"
    />

    <LocationFormModal
      :open="modalOpen"
      :location="editing"
      :saving="saving"
      :error="formError"
      @close="closeModal"
      @submit="handleSubmit"
    />

    <LocationDeleteDialog
      :location="deleting"
      :busy="deleteBusy"
      @cancel="deleting = null"
      @confirm="handleDelete"
    />
  </section>
</template>

<style scoped>
.locations-page {
  width: 100%;
  max-width: 1660px;
  margin: 0 auto;
}

.back-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--primary);
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
}

.api-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
  padding: 12px 15px;
  border: 1px solid var(--red);
  border-radius: 9px;
  background: var(--red-soft);
  color: var(--red);
  font-size: 12px;
}

.api-error button {
  border: 0;
  background: transparent;
  color: inherit;
  font-weight: 700;
  cursor: pointer;
}
</style>
