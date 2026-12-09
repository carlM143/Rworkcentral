import type {
  EvaluationDetail,
  EvaluationListResponse,
  EvaluationListStatus,
  EvaluationOptions,
  SendEvaluationPayload,
} from '~/types/performance/evaluation'

interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
}

/** Admin › Evaluations: send forms to evaluators and track their uploads. */
export const useEvaluationRequests = () => {
  const { $api } = useNuxtApp()

  const loading = ref(false)
  const saving = ref(false)

  const list = async (filters: { search?: string, status?: EvaluationListStatus, page?: number, per_page?: number }) => {
    loading.value = true
    try {
      const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '' && v !== null && v !== undefined))
      return (await $api<ApiResponse<EvaluationListResponse>>('/admin/evaluation-requests', { query })).data
    } finally {
      loading.value = false
    }
  }

  const options = async () => (await $api<ApiResponse<EvaluationOptions>>('/admin/evaluation-requests/options')).data

  const show = async (id: number) => (await $api<ApiResponse<EvaluationDetail>>(`/admin/evaluation-requests/${id}`)).data

  const send = async (payload: SendEvaluationPayload) => {
    saving.value = true
    try {
      return await $api<ApiResponse<EvaluationDetail>>('/admin/evaluation-requests', { method: 'POST', body: payload })
    } finally {
      saving.value = false
    }
  }

  const action = async (id: number, kind: 'remind' | 'close' | 'reopen' | 'delete') => {
    saving.value = true
    try {
      const url = `/admin/evaluation-requests/${id}${kind === 'delete' ? '' : `/${kind}`}`
      const method = kind === 'remind' ? 'POST' : kind === 'delete' ? 'DELETE' : 'PATCH'
      return await $api<ApiResponse<EvaluationDetail | null>>(url, { method })
    } finally {
      saving.value = false
    }
  }

  const downloadSubmission = async (evaluatorId: number, fileName: string) => {
    const blob = await $api<Blob>(`/admin/evaluation-requests/evaluators/${evaluatorId}/download`, { responseType: 'blob' })
    saveBlob(blob, fileName)
  }

  return { loading, saving, list, options, show, send, action, downloadSubmission }
}

export const saveBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** "Please try again." or the API's validation message. */
export const evaluationError = (err: unknown, fallback = 'Please try again.') => {
  const e = err as { data?: { message?: string, errors?: Record<string, string[]> } }
  return (e?.data?.errors ? Object.values(e.data.errors).flat()[0] : undefined) ?? e?.data?.message ?? fallback
}
