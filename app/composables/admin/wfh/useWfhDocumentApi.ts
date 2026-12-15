export interface WfhFile {
  id?: number
  path: string
  url: string
  public_url?: string
  name: string
  mime: 'application/pdf' | 'image'
}

export type WfhDayStatus =
  | 'not_submitted'
  | 'draft'
  | 'submitted'
  | 'accepted'
  | 'returned'
  | 'voided'

export interface WfhActivityLogEntry {
  id?: number
  start_time: string
  end_time: string
  task_description: string
  remarks_output: string | null
  progress_updated_at?: string | null
  progress_proof?: WfhFile | null
  duration_minutes: number
  sort_order?: number
}

export type WfhDocumentStatus =
  | 'cancelled'
  | 'for_review'
  | 'returned'
  | 'completed'
  | 'incomplete'

export interface WfhDay {
  date: string
  schedule_time?: string | null
  shift_start?: string | null
  shift_end?: string | null
  tracker_id: number | null
  status: WfhDayStatus
  remarks: string | null
  end_of_day_summary?: string | null
  employee_certified?: boolean
  certified_at?: string | null
  supervisor_status?: 'pending' | 'approved' | 'returned' | string
  supervisor_approved_by?: string | null
  supervisor_reviewed_at?: string | null
  supervisor_remarks?: string | null
  total_worked_minutes?: number
  entries_edited_by?: string | null
  entries_edited_at?: string | null
  entries?: WfhActivityLogEntry[]
  submitted_at: string | null
  reviewed_at: string | null
  reviewed_by: string | null
  document: WfhFile | null
  images: WfhFile[]
}

export interface WfhDocumentRecord {
  id: number
  request_no: string
  employee: {
    id: number | null
    emp_id: string | number | null
    name: string
    department: string | null
    position: string | null
    work_schedule: string | null
  }
  start_date: string
  end_date: string
  number_of_days: number
  reason: string
  supervisor_name: string
  request_date: string | null
  remarks: string | null
  status: string
  approved_by: string | null
  approved_at: string | null
  has_schedule: boolean
  has_department_approvers?: boolean
  is_assigned_supervisor?: boolean
  has_data?: boolean
  document_status: WfhDocumentStatus
  counts: {
    expected: number
    not_submitted: number
    submitted: number
    awaiting_supervisor?: number
    awaiting_hr?: number
    accepted: number
    returned: number
    voided?: number
    attachments: number
    entries?: number
    time_logs?: number
  }
  days?: WfhDay[]
}

export interface WfhProgressRecord {
  wfh_id: number
  request_no: string
  supervisor_name: string
  employee: {
    id: number | null
    emp_id: string | number | null
    name: string
    department: string | null
    position: string | null
    work_schedule: string | null
  }
  date: string
  schedule_time: string | null
  tracker_id: number | null
  status: WfhDayStatus
  supervisor_status: string
  supervisor_approved_by: string | null
  supervisor_reviewed_at: string | null
  supervisor_remarks: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  remarks: string | null
  entries_edited_by: string | null
  entries_edited_at: string | null
  progress_verified_by?: string | null
  progress_verified_at?: string | null
  end_of_day_summary: string | null
  employee_certified: boolean
  certified_at: string | null
  submitted_at: string | null
  total_worked_minutes: number
  tasks_total: number
  tasks_with_progress: number
  tasks_with_proof: number
  last_progress_at: string | null
  has_department_approvers?: boolean
  is_assigned_supervisor?: boolean
  entries: WfhActivityLogEntry[]
}

interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
}

export const useWfhDocumentApi = () => {
  const { $api } = useNuxtApp()
  const { token } = useAuth()

  const headers = (): Record<string, string> =>
    token.value ? { Authorization: `Bearer ${token.value}` } : {}

  const list = () =>
    $api<ApiResponse<WfhDocumentRecord[]>>('/admin/wfh-documents', {
      method: 'GET',
      headers: headers(),
    })

  const progress = () =>
    $api<ApiResponse<WfhProgressRecord[]>>('/admin/wfh-progress', {
      method: 'GET',
      headers: headers(),
    })

  const show = (id: number) =>
    $api<ApiResponse<WfhDocumentRecord>>(`/admin/wfh-documents/${id}`, {
      method: 'GET',
      headers: headers(),
    })

  const attach = (
    id: number,
    payload: { date: string, images: File[], document?: File | null },
  ) => {
    const form = new FormData()
    form.append('date_attendance', payload.date)
    payload.images.forEach(file => form.append('images[]', file))
    if (payload.document) form.append('document', payload.document)

    return $api<ApiResponse<WfhDocumentRecord>>(`/admin/wfh-documents/${id}/days`, {
      method: 'POST',
      body: form,
      headers: headers(),
    })
  }

  const updateEntries = (
    trackerId: number,
    entries: Array<{ id?: number, start_time: string, end_time: string, task_description: string }>,
  ) =>
    $api<ApiResponse<WfhDocumentRecord>>(`/admin/wfh-trackers/${trackerId}/entries`, {
      method: 'PUT',
      body: { entries },
      headers: headers(),
    })

  const supervisorApprove = (trackerId: number, remarks?: string) =>
    $api<ApiResponse<WfhDocumentRecord>>(`/admin/wfh-trackers/${trackerId}/supervisor-approve`, {
      method: 'PATCH',
      body: { remarks: remarks || null },
      headers: headers(),
    })

  const supervisorReturn = (trackerId: number, remarks: string) =>
    $api<ApiResponse<WfhDocumentRecord>>(`/admin/wfh-trackers/${trackerId}/supervisor-return`, {
      method: 'PATCH',
      body: { remarks },
      headers: headers(),
    })

  const accept = (trackerId: number, remarks?: string, overrideSupervisor = false) =>
    $api<ApiResponse<WfhDocumentRecord>>(`/admin/wfh-trackers/${trackerId}/accept`, {
      method: 'PATCH',
      body: { remarks: remarks || null, override_supervisor: overrideSupervisor },
      headers: headers(),
    })

  const returnDay = (trackerId: number, remarks: string) =>
    $api<ApiResponse<WfhDocumentRecord>>(`/admin/wfh-trackers/${trackerId}/return`, {
      method: 'PATCH',
      body: { remarks },
      headers: headers(),
    })

  const verifyProgress = (trackerId: number, remarks?: string) =>
    $api<ApiResponse<WfhDocumentRecord>>(`/admin/wfh-trackers/${trackerId}/verify-progress`, {
      method: 'PATCH',
      body: { remarks: remarks || null },
      headers: headers(),
    })

  const declineProgress = (trackerId: number, remarks: string) =>
    $api<ApiResponse<WfhDocumentRecord>>(`/admin/wfh-trackers/${trackerId}/decline-progress`, {
      method: 'PATCH',
      body: { remarks },
      headers: headers(),
    })

  const cancel = (id: number, reason?: string) =>
    $api<ApiResponse<WfhDocumentRecord>>(`/admin/wfh-documents/${id}/cancel`, {
      method: 'PATCH',
      body: { reason: reason || null },
      headers: headers(),
    })

  const remove = (id: number) =>
    $api<ApiResponse<{ message: string }>>(`/admin/wfh-documents/${id}`, {
      method: 'DELETE',
      headers: headers(),
    })

  return {
    list,
    progress,
    show,
    attach,
    updateEntries,
    supervisorApprove,
    supervisorReturn,
    accept,
    returnDay,
    verifyProgress,
    declineProgress,
    cancel,
    remove,
  }
}

/** Readable message from a Laravel error response. */
export const wfhErrorMessage = (error: unknown, fallback: string): string => {
  const data = (error as { data?: { message?: string, errors?: Record<string, string[]> } })?.data
  const firstFieldError = data?.errors ? Object.values(data.errors)[0]?.[0] : undefined

  return firstFieldError || data?.message || fallback
}
