/** Reports › 13th Month Pay: saved calculations (GET /admin/reports/thirteenth-month) */
import type { ThirteenthMonthSaved } from '~/types/payroll/thirteenth-month/thirteenthMonth'

export interface ThirteenthMonthReportRow {
  employee_id: number | null
  employee: string
  emp_id: string
  active: boolean
  department_id: number | null
  department: string
  position: string
  payrolls: number
  months: number
  last_cutoff: string | null
  basic_pay: number
  deductions: number
  earned_basic: number
  thirteenth_month: number
  taxable_excess: number
}

/** A saved calculation as listed in the report */
export type ThirteenthMonthReportCalculation = Omit<ThirteenthMonthSaved, 'outdated'>

export interface ThirteenthMonthReportResponse {
  year: number
  deadline: string
  /** The saved calculation shown; null = nothing saved for the year */
  calculation: ThirteenthMonthReportCalculation | null
  /** Every saved calculation of the year (each company / payroll group) */
  calculations: ThirteenthMonthReportCalculation[]
  data: ThirteenthMonthReportRow[]
  totals: { employees: number, basic_pay: number, deductions: number, earned_basic: number, thirteenth_month: number, taxable_excess: number }
  filters: { years: number[], departments: { id: number, name: string }[] }
}

export interface ThirteenthMonthReportFilters {
  year?: number | ''
  calculation_id?: number | ''
  department_id?: number | ''
  search?: string
}
