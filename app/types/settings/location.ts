// Work locations (GET/POST/PUT/DELETE /admin/locations).
// The backend keeps one record per company; location name is unique per company.

/** A location record as returned by the API. */
export interface LocationRecord {
  id: number
  company_id: number
  location_name: string
  city: string
  province: string | null
  region_code: string | null
  wage_classification: string | null
  status: boolean
  employments_count?: number
  company?: {
    id: number
    company_name: string
    status: boolean
  } | null
  created_at?: string
  updated_at?: string
}

/** Body for POST /admin/locations (PUT accepts any subset). */
export interface LocationPayload {
  company_id: number
  location_name: string
  city: string
  province?: string | null
  region_code?: string | null
  wage_classification?: string | null
  status?: boolean
}

/** One entry of GET /admin/companies/location-options (a place shared by companies is listed once). */
export interface LocationOption {
  id: number
  location_name: string
  city: string
  province: string | null
  region_code: string | null
  wage_classification: string | null
  label: string
  companies: string[]
}

/** Locations page row: the same place (name + city) across companies, shown once. */
export interface LocationGroup {
  key: string
  records: LocationRecord[]
  location_name: string
  city: string
  province: string | null
  /** Minimum wage region (Compensation › Regional Rates) */
  region_code: string | null
  wage_classification: string | null
  /** Active when any copy is active. */
  status: boolean
  employees: number
}

/** Add / Edit Location form. The region decides the minimum wage of its employees. */
export interface LocationFormData {
  location_name: string
  city: string
  province: string
  region_code: string
  wage_classification: string
  status: boolean
}

export type LocationStatusFilter = '' | 'active' | 'inactive'

export interface LocationStats {
  total: number
  active: number
  inactive: number
  employees: number
}

/** A copy of a location (one company) that a bulk action could not update or delete. */
export interface LocationActionFailure {
  record: LocationRecord
  message: string
}
