export type DepartmentStatus = 'Active' | 'Inactive'

export interface Department {
  id: number
  companyId: number
  companyName: string
  code: string
  name: string
  status: DepartmentStatus

  employeeCount: number
  positionCount: number

  // Retained as optional for older components.
  // Not currently stored by the Department API.
  description?: string
  head?: string
}

export interface DepartmentFormData {
  /** Company the department belongs to (required by the API). */
  companyId: number | null
  name: string
  code: string
  status: DepartmentStatus
}