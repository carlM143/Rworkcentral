/**
 * Employee work-from-home requests.
 * API: /employee/wfh-requests (see composables/employee/work-from-home/useWorkFromHome.ts)
 */

export type WfhRequestStatus = 'pending' | 'approved' | 'rejected' | string

export type WfhDayStatus = 'not_submitted' | 'draft' | 'submitted' | 'accepted' | 'returned' | 'voided'

export interface WfhActivityLogEntry {
  id?: number
  start_time: string
  end_time: string
  label?: string
  task_description: string
  remarks_output: string | null
  progress_updated_at?: string | null
  progress_proof?: WfhFileItem | null
  duration_minutes: number
  sort_order?: number
}

export interface WfhActivityCutoff {
  cutoff_time: string
  cutoff_at: string
  timezone: string
  is_future: boolean
  is_past_cutoff: boolean
  is_returned: boolean
  is_locked: boolean
  is_voided: boolean
  can_edit: boolean
  can_submit: boolean
}

/** One calendar day in the requested range. */
export interface DateBreakdownItem {
  date: string
  day_name: string
  is_working_day: boolean
  schedule_time?: string | null
}

/** Proof-of-work attachment (image or PDF document). */
export interface WfhFileItem {
  id?: number
  path: string
  url: string
  name: string
  mime: 'image' | 'application/pdf'
}

/** Daily Activity Log & Proof-of-work tracking for one approved WFH working day. */
export interface WfhDayTracker {
  date: string
  schedule_time?: string | null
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
  document: WfhFileItem | null
  images: WfhFileItem[]
}

export interface WfhProofCounts {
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
}

export interface WfhActivityLogResponse {
  wfh: {
    id: number
    request_no: string
    start_date: string
    end_date: string
    supervisor_name: string
    reason: string
  }
  employee: {
    id: number
    emp_id: string | null
    name: string
    position: string | null
    department: string | null
    work_schedule: string | null
  }
  date: string
  schedule_time: string | null
  shift_start?: string | null
  shift_end?: string | null
  default_slots: WfhActivityLogEntry[]
  tracker: WfhDayTracker | null
  cutoff: WfhActivityCutoff
}

export interface WfhActivityLogSubmitPayload {
  date_attendance: string
  mode: 'draft' | 'submit'
  entries: Array<{
    start_time: string
    end_time: string
    task_description: string
    remarks_output: string | null
  }>
  end_of_day_summary: string
  employee_certified: boolean
  images?: File[]
  document?: File | null
}

export interface WfhRequest {
  id: number
  request_no: string
  start_date: string
  end_date: string
  number_of_days: number
  calendar_days?: number
  working_dates?: string[]
  breakdown?: DateBreakdownItem[]
  schedule_name?: string | null
  schedule_code?: string | null
  working_days?: string[]
  rest_days?: string[]
  supervisor_name: string
  dept_head_status?: string
  department_approvals?: Array<{
    user_id: number | null
    level?: number
    approver_name: string
    approver_position: string | null
    status: string
    acted_at: string | null
    remarks: string | null
  }>
  reason: string
  request_date: string
  status: WfhRequestStatus
  remarks: string | null
  approved_by?: string | null
  approved_at?: string | null
  /** e.g. "complete" when every expected day is verified. */
  document_status?: string
  counts?: WfhProofCounts
  days?: WfhDayTracker[]
}

/** GET /employee/wfh-requests/schedule */
export interface ScheduleData {
  schedule_id: number | null
  schedule_name: string | null
  schedule_code: string | null
  working_days: string[]
  rest_days: string[]
}

/** POST /employee/wfh-requests/preview */
export interface WfhPreviewPayload {
  start_date: string
  end_date: string
}

export interface WfhPreviewData {
  number_of_days: number
  calendar_days?: number
  working_dates?: string[]
  breakdown?: DateBreakdownItem[]
  schedule_name?: string
  schedule_code?: string
  working_days?: string[]
  rest_days?: string[]
}

/** POST /employee/wfh-requests */
export interface WfhRequestPayload {
  start_date: string
  end_date: string
  supervisor_name: string
  dept_head_status?: string
  department_approvals?: Array<{
    user_id: number | null
    level?: number
    approver_name: string
    approver_position: string | null
    status: string
    acted_at: string | null
    remarks: string | null
  }>
  reason: string
}

export interface WfhProgressUpdatePayload {
  date_attendance: string
  entries: Array<{
    id: number
    remarks_output: string | null
  }>
  proofs?: Record<number, File>
}

/** POST /employee/wfh-requests/{id}/days */
export interface WfhDayProofPayload {
  date_attendance: string
  images: File[]
  document: File | null
}
