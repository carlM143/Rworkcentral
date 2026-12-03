/** Payroll › 13th Month Pay (GET /admin/payroll/thirteenth-month) */

export interface ThirteenthMonthOption {
  id: number
  name: string
}

export interface ThirteenthMonthOptions {
  companies: ThirteenthMonthOption[]
  years: number[]
  payroll_groups: ThirteenthMonthOption[]
}

export interface ThirteenthMonthFilters {
  year: number | null
  companyId: number | null
  /** null = all payroll groups */
  payrollGroupId: number | null
  /** Count draft payroll as a preview (official = finalized only) */
  includeDraft: boolean
}

export interface ThirteenthMonthMonth {
  /** 1 – 12 */
  month: number
  payrolls: number
  draft_payrolls: number
  basic_pay: number
  deductions: number
  earned_basic: number
}

export interface ThirteenthMonthEmployee {
  employee_id: number
  employee: string
  emp_id: string
  /** false = separated: still owed the pro-rated amount */
  active: boolean
  department_id: number | null
  department: string
  position: string
  payrolls: number
  months: number
  draft_payrolls: number
  last_cutoff: string
  basic_pay: number
  /** Late, undertime, unpaid leave and unpaid holiday deductions */
  deductions: number
  earned_basic: number
  thirteenth_month: number
  /** Above the ₱90,000 tax-exempt ceiling */
  taxable_excess: number
  breakdown: ThirteenthMonthMonth[]
}

export type ThirteenthMonthPeriodState = 'finalized' | 'draft' | 'not_generated'

export interface ThirteenthMonthPeriod {
  id: number
  name: string
  cutoff_start: string
  cutoff_end: string
  state: ThirteenthMonthPeriodState
  /** Included in this calculation */
  counted: boolean
}

export interface ThirteenthMonthCoverage {
  periods: ThirteenthMonthPeriod[]
  finalized: number
  draft: number
  not_generated: number
  covered_until: string | null
  /** Every pay period of the year, through December, is counted */
  year_complete: boolean
}

/** A saved calculation (what Reports › 13th Month Pay shows) */
export interface ThirteenthMonthSaved {
  id: number
  year: number
  company_id: number
  company: string
  payroll_group_id: number | null
  payroll_group: string
  employees: number
  earned_basic: number
  thirteenth_month: number
  covered_until: string | null
  year_complete: boolean
  saved_by: string | null
  saved_at: string | null
  /** Finalized payroll changed after saving: save again to update the report */
  outdated: boolean
}

export interface ThirteenthMonthResult {
  /** Saved calculation of this company + year + payroll group, if any */
  saved: ThirteenthMonthSaved | null
  year: number
  include_draft: boolean
  /** December 24 of the year (PD 851) */
  deadline: string
  coverage: ThirteenthMonthCoverage
  data: ThirteenthMonthEmployee[]
  totals: {
    employees: number
    active: number
    separated: number
    basic_pay: number
    deductions: number
    earned_basic: number
    thirteenth_month: number
    taxable_excess: number
  }
}
