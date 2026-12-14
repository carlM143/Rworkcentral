// types/holiday-management/holiday-coverage/holidayCoverage.ts
// Matches HolidayCoverageController (index / show / update).

/**
 * How a holiday decides who is paid:
 *  - all  : every employee in the holiday's locations
 *  - only : only the selected employees (inside the holiday's locations)
 */
export type CoverageMode = 'all' | 'only'

/** One option of the "Select Holiday" dropdown — GET /admin/holiday-coverage?year= */
export interface CoverageHolidayOption {
  id: number
  holiday_name: string
  date: string
}

/** The selected holiday — GET /admin/holidays/{id}/coverage */
export interface CoverageHoliday {
  id: number
  holiday_name: string
  date: string | null
  type: string | null
  coverage_mode: CoverageMode
  /** Location names. Empty = the holiday applies to all locations. */
  locations: string[]
  /** True when the holiday is still stored with the old "everyone except" setting. */
  legacy_except?: boolean
}

export interface CoverageEmployee {
  id: number
  emp_id: number | string
  name: string
  department_id: number | null
employment_type: string | null
  department: string | null
  location_id: number | null
  location: string | null
  status: boolean
  /** Inside the holiday's locations. Employees outside are never paid. */
  in_location: boolean
  /** Paid under the saved coverage. */
  selected: boolean
}

export interface LoadedCoverage {
  holiday: CoverageHoliday
  employees: CoverageEmployee[]
}

export interface HolidayListResponse {
  success: boolean
  data: CoverageHolidayOption[]

  locations: {
    id: number
    location_name: string
  }[]

  selected_location_id: number | null
}

export interface HolidayCoverageResponse {
  success?: boolean
  message?: string
  data: LoadedCoverage
}

/** PUT /admin/holidays/{id}/coverage */
export interface SaveCoveragePayload {
  employee_coverage: CoverageMode
  employee_ids: number[]
}

/* ---------------- By holiday type: every holiday of one type in a year ---------------- */

/** One holiday of the selected type — GET /admin/holiday-coverage/bulk?year=&holiday_type_id= */
export interface BulkCoverageHoliday {
  id: number
  holiday_name: string
  date: string
  type: string | null
  /** Location names. Empty = the holiday applies to all locations. */
  locations: string[]
}

export interface BulkCoverageEmployee extends Omit<CoverageEmployee, 'selected' | 'in_location'> {
  /** Inside the locations of at least one of the holidays. */
  in_location: boolean
  /** Paid on every holiday that applies to them. */
  selected: boolean
  /** Paid on some of the holidays only. */
  mixed: boolean
  applicable_holidays: number
  paid_holidays: number
}

/** A holiday type for the "By Holiday Type" view. */
export interface BulkCoverageType {
  id: number
  type_name: string
  /** Regular / Double: paid even when not worked */
  is_paid: boolean
}

export interface BulkCoverage {
  year: number
  holiday_type_id: number
  types: BulkCoverageType[]
  holidays: BulkCoverageHoliday[]
  employees: BulkCoverageEmployee[]
}

export interface BulkCoverageResponse {
  success?: boolean
  message?: string
  data: BulkCoverage
}

/** PUT /admin/holiday-coverage/bulk */
export interface SaveBulkCoveragePayload {
  year: number
  holiday_type_id: number
  holiday_ids: number[]
  /** Ticked employees; each holiday pays the ones inside its own locations. */
  employee_ids: number[]
  /** Partly-paid employees left untouched: each holiday keeps their current coverage. */
  keep_employee_ids: number[]
}