// Company Information (GET/POST/PUT/DELETE /admin/companies).
import type { CompanyPayload, CompanyRecord } from '~/types/settings/company'

interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
}

export const useCompanyApi = () => {
  const { $api } = useNuxtApp()

  const getCompanies = (params?: { search?: string; status?: string }) => {
    const query = new URLSearchParams()
    if (params?.search) query.append('search', params.search)
    if (params?.status) query.append('status', params.status)
    const queryString = query.toString() ? `?${query.toString()}` : ''
    return $api<ApiResponse<CompanyRecord[]>>(`/admin/companies${queryString}`)
  }

  const getCurrentCompany = () =>
    $api<ApiResponse<CompanyRecord>>('/admin/company/current')

  const getCompany = (id: number) =>
    $api<ApiResponse<CompanyRecord>>(`/admin/companies/${id}`)

  const createCompany = (data: CompanyPayload) =>
    $api<ApiResponse<CompanyRecord>>('/admin/companies', {
      method: 'POST',
      body: data,
    })

  const updateCompany = (id: number, data: CompanyPayload) =>
    $api<ApiResponse<CompanyRecord>>(`/admin/companies/${id}`, {
      method: 'PUT',
      body: data,
    })

  const deleteCompany = (id: number) =>
    $api<{ success: boolean; message: string }>(`/admin/companies/${id}`, {
      method: 'DELETE',
    })

  return {
    getCompanies,
    getCurrentCompany,
    getCompany,
    createCompany,
    updateCompany,
    deleteCompany,
  }
}
