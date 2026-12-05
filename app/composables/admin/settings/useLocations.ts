// Locations settings page state.
// The backend keeps one location record per company (e.g. Elrio for RWEB and Elrio
// for AIRPRO). Which company has which location is shown in Company Information,
// so here the same place (name + city) is listed once and actions apply to every copy.
import { useCompanyApi } from '~/composables/admin/settings/useCompanyApi'
import { useLocationApi } from '~/composables/admin/settings/useLocationApi'
import type { CompanyRecord } from '~/types/settings/company'
import type {
  LocationActionFailure,
  LocationFormData,
  LocationGroup,
  LocationRecord,
  LocationStats,
  LocationStatusFilter,
} from '~/types/settings/location'

export const getLocationErrorMessage = (problem: unknown, fallback: string): string => {
  const data = (problem as { data?: { message?: string; errors?: Record<string, string[]> } })?.data
  return Object.values(data?.errors ?? {}).flat()[0] || data?.message || fallback
}

const groupKey = (location: { location_name: string; city: string }) =>
  `${location.location_name.trim().toLowerCase()}|${location.city.trim().toLowerCase()}`

export const useLocations = () => {
  const locationApi = useLocationApi()
  const companyApi = useCompanyApi()

  const locations = ref<LocationRecord[]>([])
  const companies = ref<CompanyRecord[]>([])
  const loading = ref(false)
  const errorMessage = ref('')

  // FILTERS & PAGINATION
  const search = ref('')
  const status = ref<LocationStatusFilter>('')
  const currentPage = ref(1)
  const perPage = 8

  // =====================================================
  // FETCH
  // =====================================================

  const loadLocations = async () => {
    loading.value = true
    errorMessage.value = ''
    try {
      const res = await locationApi.getLocations()
      locations.value = res.data ?? []
    } catch (problem) {
      errorMessage.value = getLocationErrorMessage(problem, 'Unable to load locations.')
      locations.value = []
    } finally {
      loading.value = false
    }
  }

  const loadCompanies = async () => {
    try {
      const res = await companyApi.getCompanies()
      companies.value = res.data ?? []
    } catch {
      companies.value = []
    }
  }

  // =====================================================
  // GROUPING (one row per place)
  // =====================================================

  const groups = computed<LocationGroup[]>(() => {
    const map = new Map<string, LocationRecord[]>()
    for (const location of locations.value) {
      const key = groupKey(location)
      map.set(key, [...(map.get(key) ?? []), location])
    }

    return [...map.entries()]
      .map(([key, records]) => ({
        key,
        records,
        location_name: records[0]!.location_name,
        city: records[0]!.city,
        province: records.map(record => record.province).find(Boolean) ?? null,
        region_code: records.map(record => record.region_code).find(Boolean) ?? null,
        wage_classification: records.map(record => record.wage_classification).find(Boolean) ?? null,
        status: records.some(record => record.status),
        employees: records.reduce((sum, record) => sum + (record.employments_count ?? 0), 0),
      }))
      .sort((a, b) => a.location_name.localeCompare(b.location_name) || a.city.localeCompare(b.city))
  })

  // New locations are created under the main (first) company; other companies
  // get a copy when they pick it in Add Company.
  const mainCompanyId = computed(() =>
    [...companies.value].sort((a, b) => a.id - b.id)[0]?.id ?? null,
  )

  const filteredGroups = computed(() => {
    const keyword = search.value.trim().toLowerCase()

    return groups.value.filter((group) => {
      const matchesSearch = !keyword || [group.location_name, group.city, group.province ?? '']
        .some(value => value.toLowerCase().includes(keyword))
      const matchesStatus = !status.value || (status.value === 'active' ? group.status : !group.status)
      return matchesSearch && matchesStatus
    })
  })

  const totalPages = computed(() => Math.max(1, Math.ceil(filteredGroups.value.length / perPage)))
  const paginatedGroups = computed(() =>
    filteredGroups.value.slice((currentPage.value - 1) * perPage, currentPage.value * perPage),
  )
  const showingFrom = computed(() => (filteredGroups.value.length ? (currentPage.value - 1) * perPage + 1 : 0))
  const showingTo = computed(() => Math.min(currentPage.value * perPage, filteredGroups.value.length))

  watch([search, status], () => { currentPage.value = 1 })
  watch(totalPages, (pages) => { if (currentPage.value > pages) currentPage.value = pages })

  const resetFilters = () => {
    search.value = ''
    status.value = ''
  }

  const stats = computed<LocationStats>(() => ({
    total: groups.value.length,
    active: groups.value.filter(group => group.status).length,
    inactive: groups.value.filter(group => !group.status).length,
    employees: groups.value.reduce((sum, group) => sum + group.employees, 0),
  }))

  // =====================================================
  // ACTIONS
  // =====================================================

  // Runs one request per copy of a location and returns the ones that failed.
  const forEachRecord = async (
    group: LocationGroup,
    run: (record: LocationRecord) => Promise<unknown>,
    fallback: string,
  ): Promise<LocationActionFailure[]> => {
    const results = await Promise.allSettled(group.records.map(run))
    return results.flatMap((result, index) =>
      result.status === 'rejected'
        ? [{ record: group.records[index]!, message: getLocationErrorMessage(result.reason, fallback) }]
        : [],
    )
  }

  /** Throws with a readable message when validation or the request fails. */
  const createLocation = async (form: LocationFormData) => {
    const fields = toFields(form)

    if (groups.value.some(group => group.key === groupKey(fields))) {
      throw new Error(`${fields.location_name} (${fields.city}) already exists.`)
    }
    if (!mainCompanyId.value) {
      throw new Error('Add a company in Company Information first.')
    }

    await locationApi.createLocation({ ...fields, company_id: mainCompanyId.value })
    await loadLocations()
  }

  /** Updates every copy. Throws when all copies fail; returns partial failures. */
  const updateLocation = async (group: LocationGroup, form: LocationFormData) => {
    const fields = toFields(form)
    const failures = await forEachRecord(group, record => locationApi.updateLocation(record.id, fields), 'Unable to update.')

    if (failures.length === group.records.length) {
      throw new Error(failures[0]!.message)
    }
    await loadLocations()
    return failures
  }

  const toggleLocationStatus = async (group: LocationGroup) => {
    const next = !group.status
    const failures = await forEachRecord(group, record => locationApi.updateLocation(record.id, { status: next }), 'Unable to update.')
    await loadLocations()
    return { status: next, failures }
  }

  const deleteLocation = async (group: LocationGroup) => {
    const failures = await forEachRecord(group, record => locationApi.deleteLocation(record.id), 'Unable to delete.')
    await loadLocations()
    return failures
  }

  // The region (and classification) decide the minimum wage of the location's employees
  const toFields = (form: LocationFormData) => {
    const location_name = form.location_name.trim()
    const city = form.city.trim()

    if (!location_name) throw new Error('Location name is required.')
    if (!city) throw new Error('City is required.')
    if (!form.region_code) throw new Error('Region is required.')

    return {
      location_name,
      city,
      province: form.province.trim() || null,
      region_code: form.region_code,
      wage_classification: form.wage_classification || 'non_agriculture',
      status: form.status,
    }
  }

  return {
    // state
    loading,
    errorMessage,
    search,
    status,
    currentPage,
    // data
    groups,
    filteredGroups,
    paginatedGroups,
    totalPages,
    showingFrom,
    showingTo,
    stats,
    // actions
    loadLocations,
    loadCompanies,
    resetFilters,
    createLocation,
    updateLocation,
    toggleLocationStatus,
    deleteLocation,
  }
}
