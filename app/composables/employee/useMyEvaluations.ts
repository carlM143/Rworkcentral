import type { MyEvaluation } from '~/types/performance/evaluation'
import { saveBlob } from '~/composables/admin/performance/useEvaluationRequests'

interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
}

/** Sidebar badge: forms HR reminded about that are not submitted yet (shared). */
export const useEvaluationReminders = () => {
  const { $api } = useNuxtApp()
  const count = useState<number>('employee-evaluation-reminders', () => 0)

  const refresh = async () => {
    try {
      count.value = (await $api<ApiResponse<{ count: number }>>('/employee/evaluations/reminders')).data.count
    } catch {
      // badge only; keep the last number
    }
  }

  return { count, refresh }
}

/** Employee Portal › Evaluations: forms HR sent to fill up. */
export const useMyEvaluations = () => {
  const { $api } = useNuxtApp()

  const loading = ref(false)
  const submitting = ref(false)

  const list = async () => {
    loading.value = true
    try {
      const data = (await $api<ApiResponse<{ evaluations: MyEvaluation[], totals: { total: number, pending: number, submitted: number, reminded: number } }>>('/employee/evaluations')).data
      useState<number>('employee-evaluation-reminders').value = data.totals.reminded ?? 0
      return data
    } finally {
      loading.value = false
    }
  }

  const downloadForm = async (item: MyEvaluation) => {
    const blob = await $api<Blob>(`/employee/evaluations/${item.id}/form`, { responseType: 'blob' })
    saveBlob(blob, item.form_name || `${item.reference_no}.pdf`)
  }

  const downloadSubmission = async (item: MyEvaluation) => {
    const blob = await $api<Blob>(`/employee/evaluations/${item.id}/submission`, { responseType: 'blob' })
    saveBlob(blob, item.file?.name || `${item.reference_no}-filled`)
  }

  const submit = async (item: MyEvaluation, file: File, remarks: string) => {
    submitting.value = true
    try {
      const body = new FormData()
      body.append('document', file)
      if (remarks.trim()) body.append('remarks', remarks.trim())
      return await $api<ApiResponse<MyEvaluation>>(`/employee/evaluations/${item.id}/submit`, { method: 'POST', body })
    } finally {
      submitting.value = false
    }
  }

  return { loading, submitting, list, downloadForm, downloadSubmission, submit }
}
