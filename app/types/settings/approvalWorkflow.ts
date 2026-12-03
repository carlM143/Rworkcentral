/**
 * Settings › Approval Workflow (UI mock-up).
 *
 * Company → Department → who approves each request type, by position.
 * Companies, departments and positions are real (read-only); the workflows
 * themselves are kept in memory until a backend exists.
 */

export type ApprovalRequestType =
  | 'leave'
  | 'overtime'
  | 'undertime'
  | 'oba'
  | 'wfh'
  | 'time_correction'
  | 'rest_day_switch'

/** "any" = one person holding any of the positions approves; "all" = every one must. */
export type ApprovalRule = 'any' | 'all'

export interface ApprovalRequestTypeMeta {
  type: ApprovalRequestType
  label: string
  description: string
}

/** One approval level: positions (from any department) that approve at this step. */
export interface ApprovalLevel {
  id: string
  department_id: number | null
  position_ids: number[]
  rule: ApprovalRule
}

export interface ApprovalRequestFlow {
  type: ApprovalRequestType
  requires_approval: boolean
  levels: ApprovalLevel[]
  /** After the levels, users with the module's Approve permission give the final approval. */
  hr_final: boolean
}

export interface DepartmentApprovalWorkflow {
  company_id: number
  department_id: number
  flows: ApprovalRequestFlow[]
  updated_at: string | null
}

/* Options (read-only, from GET /admin/employees/form-options) */

export interface ApprovalCompanyOption {
  id: number
  company_name: string
}

export interface ApprovalDepartmentOption {
  id: number
  company_id: number
  department_name: string
  department_code: string
}

export interface ApprovalPositionOption {
  id: number
  department_id: number
  position: string
}
