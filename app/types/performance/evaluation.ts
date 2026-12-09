export type EvaluationProgress = 'in_progress' | 'completed' | 'closed'
export type EvaluationListStatus = '' | 'open' | 'completed' | 'closed'

export interface EvaluationPerson {
  id?: number
  emp_id: string
  name: string
  department: string | null
}

/** One evaluation (admin list row). */
export interface EvaluationRow {
  id: number
  reference_no: string
  title: string
  template: { id: number, title: string, code: string } | null
  employee: EvaluationPerson
  due_date: string | null
  overdue: boolean
  status: 'open' | 'closed'
  progress_status: EvaluationProgress
  evaluators_count: number
  submitted_count: number
  created_at: string | null
  last_reminded_at: string | null
}

export interface EvaluationEvaluator {
  id: number
  employee: EvaluationPerson
  status: 'pending' | 'submitted'
  submitted_at: string | null
  reminded_at: string | null
  remarks: string | null
  file: { name: string | null, size: number | null } | null
}

export interface EvaluationDetail extends EvaluationRow {
  instructions: string | null
  created_by: string | null
  closed_at: string | null
  evaluators: EvaluationEvaluator[]
}

export interface EvaluationListResponse {
  rows: EvaluationRow[]
  meta: { current_page: number, last_page: number, per_page: number, total: number, from: number, to: number }
  stats: { total: number, in_progress: number, completed: number, pending_forms: number }
}

export interface EvaluationOptions {
  templates: { id: number, template_code: string, title: string, category: string, original_name: string }[]
  companies: { id: number, name: string }[]
  departments: { id: number, name: string, company_id: number | null }[]
  employees: { id: number, emp_id: string, name: string, department_id: number | null, department: string | null, company_id: number | null }[]
  min_evaluators: number
}

export interface SendEvaluationPayload {
  evaluation_template_id: number
  employee_id: number
  evaluator_ids: number[]
  title?: string
  instructions?: string
}

/** Employee portal: an evaluation the employee must fill up. */
export interface MyEvaluation {
  id: number
  reference_no: string
  title: string
  instructions: string | null
  employee: { name: string, emp_id: string, department: string | null }
  form_name: string | null
  has_form: boolean
  due_date: string | null
  overdue: boolean
  request_status: 'open' | 'closed'
  status: 'pending' | 'submitted'
  can_submit: boolean
  submitted_at: string | null
  remarks: string | null
  file: { name: string | null, size: number | null } | null
  reminded_at: string | null
  reminded: boolean
  sent_at: string | null
}
