// Company Information (GET/POST/PUT/DELETE /admin/companies).

/** A company's own location as returned with the company / sent on save. */
export interface CompanyLocation {
  id?: number
  location_name: string
  city: string
  province: string | null
}

export interface CompanyRecord {
  id: number
  company_name: string
  locations?: CompanyLocation[]
  status?: boolean
  created_at?: string
  updated_at?: string
  admin?: {
    id: number
    name: string
    email: string
  }
  departments_count?: number
  payroll_periods_count?: number
  contribution_deduction_settings_count?: number
  employees_count?: number
}

export interface CompanyPayload {
  company_name: string
  locations: CompanyLocation[]
  status?: boolean
  /** Update only: saved locations to delete. */
  removed_location_ids?: number[]
  /** Create only: existing locations picked from GET /admin/companies/location-options. */
  location_ids?: number[]
}
