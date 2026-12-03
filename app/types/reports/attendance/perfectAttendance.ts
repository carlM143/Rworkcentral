/** Reports › Attendance › Perfect Attendance (GET /admin/reports/attendance/perfect) */

export interface PerfectAttendanceFilters {
  /** YYYY-MM */
  month: string
  companyId: number | null
  /** null = all locations of the company */
  locationId: number | null
}

export interface PerfectAttendanceEmployee {
  id: number
  employeeNumber: string
  employeeName: string
  department: string
  location: string
  position: string
  scheduledDays: number
  presentDays: number
  workedMinutes: number
}

export interface NotQualifiedEmployee extends PerfectAttendanceEmployee {
  /** Why the employee is not on the list, e.g. "Late 2 times (15 min)" */
  reasons: string[]
}

export interface PerfectAttendanceResult {
  month: string
  /** false = month still in progress, checked up to yesterday */
  monthComplete: boolean
  period: { start: string, end: string }
  perfect: PerfectAttendanceEmployee[]
  notQualified: NotQualifiedEmployee[]
  totals: { employees: number, perfect: number, notQualified: number }
  generatedAt: string
}

export interface PerfectAttendanceOption {
  id: number
  name: string
}
