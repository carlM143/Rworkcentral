/** Result of an attendance CSV import (POST /admin/time-logs/import). */
export interface AttendanceImportSummary {
  /** Rows read from the CSV. */
  total?: number
  imported: number
  updated?: number
  duplicates: number
  invalid: number
  earliestDate?: string
  latestDate?: string
}

/** One previewed CSV row (client-side preview in useAttendanceImport). */
export interface AttendanceImportRow {
  rowNumber: number
  employeeNumber: string
  employeeId?: number
  employeeName?: string
  date: string
  timeIn?: string
  timeOut?: string
  breakOut?: string
  breakIn?: string
  status: 'Valid' | 'Duplicate' | 'Invalid'
  message: string
}
