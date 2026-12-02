import type {
  EligibleEmployeesParams,
  EligibleEmployeesResponse,
  IndividualPayrollResponse,
  GenerateIndividualPayrollPayload,
  GenerateIndividualPayrollResponse,
  DeleteIndividualPayrollPayload,
  DeleteIndividualPayrollResponse,
} from '~/types/payroll/individual-payroll/individualPayroll'

export interface IndividualPayrollApiError {
  message: string
  errors?: Record<string, string[]>
}

export const individualPayrollApiError = (error: unknown, fallback: string): IndividualPayrollApiError => {
  const e = error as { data?: { message?: string, errors?: Record<string, string[]> }, response?: { _data?: { message?: string, errors?: Record<string, string[]> } } }
  const body = e?.data ?? e?.response?._data
  const errors = body?.errors ?? {}
  const first = Object.values(errors)[0]?.[0]
  return { message: first ?? body?.message ?? fallback, errors }
}

export const useIndividualPayroll = () => {
  const { $api } = useNuxtApp()
  const loading = ref(false)
  const generating = ref(false)
  const deleting = ref(false)

  // Separate flag: the shared `loading` drives the page's table
  const loadingEligible = ref(false)

  /** Server-side search and paging (20 per page by default, max 100). */
  const getEligibleEmployees = async (payrollPeriodId: number, params: EligibleEmployeesParams = {}) => {
    loadingEligible.value = true
    // Laravel's boolean rule rejects "true"/"false" strings: send 1, and drop false flags
    const query = Object.fromEntries(
      Object.entries(params)
        .filter(([, value]) => value !== null && value !== undefined && value !== '' && value !== false)
        .map(([key, value]) => [key, value === true ? 1 : value]),
    )
    try {
      return await $api<EligibleEmployeesResponse>(`/admin/payroll-periods/${payrollPeriodId}/individual-payroll/eligible-employees`, {
        method: 'GET',
        query,
      })
    } finally {
      loadingEligible.value = false
    }
  }

  const generateIndividualPayroll = async (payrollPeriodId: number, payload: GenerateIndividualPayrollPayload) => {
    generating.value = true
    try {
      return await $api<GenerateIndividualPayrollResponse>(`/admin/payroll-periods/${payrollPeriodId}/individual-payroll/generate`, {
        method: 'POST',
        body: payload,
      })
    } finally {
      generating.value = false
    }
  }

  const getIndividualPayrolls = async (payrollPeriodId: number, params?: {
    page?: number
    per_page?: number
    search?: string
    status?: string
  }) => {
    loading.value = true
    const query: Record<string, string | number> = {}
    if (params?.page) query.page = params.page
    if (params?.per_page) query.per_page = params.per_page
    if (params?.search) query.search = params.search
    if (params?.status) query.status = params.status

    try {
      return await $api<IndividualPayrollResponse>(`/admin/payroll-periods/${payrollPeriodId}/individual-payroll`, {
        method: 'GET',
        query,
      })
    } finally {
      loading.value = false
    }
  }

  const deleteIndividualPayrolls = async (payrollPeriodId: number, payload: DeleteIndividualPayrollPayload) => {
    deleting.value = true
    try {
      return await $api<DeleteIndividualPayrollResponse>(`/admin/payroll-periods/${payrollPeriodId}/individual-payroll`, {
        method: 'DELETE',
        body: payload,
      })
    } finally {
      deleting.value = false
    }
  }

  return {
    loading,
    loadingEligible,
    generating,
    deleting,
    getEligibleEmployees,
    generateIndividualPayroll,
    getIndividualPayrolls,
    deleteIndividualPayrolls,
  }
}