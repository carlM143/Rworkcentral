// Work locations of the system's companies (GET/POST/PUT/DELETE /admin/locations).
import type { LocationOption, LocationPayload, LocationRecord } from '~/types/settings/location'

interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
}

export const useLocationApi = () => {
  const { $api } = useNuxtApp()

  const getLocations = (params?: { company_id?: number; status?: boolean; search?: string }) => {
    const query: Record<string, string | number> = {}
    if (params?.company_id) query.company_id = params.company_id
    if (params?.status !== undefined) query.status = params.status ? 1 : 0
    if (params?.search) query.search = params.search

    return $api<ApiResponse<LocationRecord[]>>('/admin/locations', { method: 'GET', query })
  }

  const getLocation = (id: number) =>
    $api<ApiResponse<LocationRecord>>(`/admin/locations/${id}`, { method: 'GET' })

  const createLocation = (body: LocationPayload) =>
    $api<ApiResponse<LocationRecord>>('/admin/locations', { method: 'POST', body })

  const updateLocation = (id: number, body: Partial<LocationPayload>) =>
    $api<ApiResponse<LocationRecord>>(`/admin/locations/${id}`, { method: 'PUT', body })

  const deleteLocation = (id: number) =>
    $api<{ success: boolean; message: string }>(`/admin/locations/${id}`, { method: 'DELETE' })

  /** Dropdown for the Add Company form. */
  const getLocationOptions = () =>
    $api<ApiResponse<LocationOption[]>>('/admin/companies/location-options', { method: 'GET' })

  return {
    getLocations,
    getLocation,
    createLocation,
    updateLocation,
    deleteLocation,
    getLocationOptions,
  }
}
