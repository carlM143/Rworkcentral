/**
 * Admin › Payroll › Individual Payroll
 * API (backend IndividualPayrollController), all under
 *   /admin/payroll-periods/{payrollPeriod}/individual-payroll
 *   GET  eligible-employees  ?search=&department_id=&payroll_group_id=&page=&per_page=
 *   POST generate            { employee_ids }
 *   GET  /                   ?status=&page=&per_page=
 *   DELETE /                 { employee_ids }  (draft records only)
 */

export interface IndividualPayrollPageMeta {
  current_page: number
  last_page: number
  per_page: number
  total: number
  from: number
  to: number
}

/**
 * Active employee with no finalized payroll in the period. Employees with missing data
 * are still listed (can_generate = false) with the reasons in `issues`.
 */
export interface EligibleEmployee {
  employee_id: number
  emp_id: string | number | null
  name: string
  department: string | null
  payroll_group: string | null
  payroll_group_id: number | null
  frequency: string | null
  salary_type: string | null
  basic_salary: number
  allowance: number
  /** Already has a draft payroll in this period (generating replaces it). */
  has_draft: boolean
  /** Earlier processed periods this employee was left out of. */
  skipped_periods: unknown[]
  can_generate: boolean
  issues: string[]
}

/** The period the list is for. generate() only works when can_generate is true (open or processing). */
export interface EligiblePeriodInfo {
  id: number
  period_name: string | null
  cutoff_start: string
  cutoff_end: string
  status: 'draft' | 'open' | 'processing' | 'closed' | string
  can_generate: boolean
}

export interface EligibleEmployeesResponse {
  success: boolean
  message: string
  data: {
    period: EligiblePeriodInfo
    rows: EligibleEmployee[]
    meta: IndividualPayrollPageMeta & {
      /** Listed employees that can be generated now / that have issues. */
      ready: number
      with_issues: number
    }
  }
}

export interface EligibleEmployeesParams {
  search?: string
  department_id?: number | null
  payroll_group_id?: number | null
  /** Only employees skipped in an earlier processed period. */
  not_payrolled?: boolean
  /** Only employees that can be generated now. */
  only_ready?: boolean
  page?: number
  per_page?: number
}

export interface IndividualPayrollRecord {
  payroll_id: number
  payslip_no: string | null
  employee_id: number
  employee: {
    emp_id: string | number | null
    name: string
    department: string | null
  }
  payroll_group: string | null
  period: {
    id: number
    period_name: string | null
    pay_period_start: string | null
    pay_period_end: string | null
    payment_date: string | null
  } | null
  basic_pay: number
  overtime_pay: number
  allowance_pay: number
  base_allowance_pay: number
  additional_allowance_pay: number
  additional_allowances: { allowance_name: string | null, monthly_amount: number, amount: number }[]
  gross_pay: number
  total_deductions: number
  net_pay: number
  status: 'draft' | 'finalized'
  payslip_sent: boolean
  payslip_sent_at: string | null
  incomplete_logs: unknown[]
}

export interface IndividualPayrollResponse {
  success: boolean
  message: string
  data: {
    rows: IndividualPayrollRecord[]
    meta: IndividualPayrollPageMeta
  }
}

export interface GenerateIndividualPayrollPayload {
  employee_ids: number[]
}

export interface GenerateIndividualPayrollResponse {
  success: boolean
  message: string
  data: unknown
}

export interface DeleteIndividualPayrollPayload {
  employee_ids: number[]
}

export interface DeleteIndividualPayrollResponse {
  success: boolean
  message: string
}
