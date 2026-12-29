
export interface EmployeeDocument {
  id: string
  employmentDocumentId?: number
  type: string
  name: string
  file: File | null
}

export interface EmployeeForm {
  // PERSONAL
  firstName: string
  middleName: string
  lastName: string
  suffix: string
  birthDate: string
  gender: string
  civilStatus: string
  email: string
  mobileNumber: string
  address: string
  profilePhoto: File | null

  // EMPLOYMENT
  employeeNumber: string
  /** User ID enrolled in the biometric device (optional, unique) */
  biometricNo: string
  dateHired: string
  // Company drives the location, department and position dropdowns.
  // It is sent as employment.company_id but stored through the department.
  companyId: number | null
  company: string
  departmentId: number | null
  department: string
  positionId: number | null
  position: string
  employmentTypeId: number | null
  employmentType: string
  workScheduleId: number | null
  workLocationId: number | null
  workLocation: string
  workSchedule: string
  restDayId: number | null
  restDay: string

  // GOVERNMENT
  sssNumber: string
  philHealthNumber: string
  pagIbigNumber: string
  tinNumber: string

  // PAYROLL
  salaryTypeId: number | null
  salaryType: string
  basicSalary: string
  dailyRate: string
  hourlyRate: string
  allowance: string
  bankName: string
  accountName: string
  accountNumber: string
  payrollGroupId: number | null
  payrollGroup: string
  payrollPeriodId: number | null

  // EMERGENCY CONTACT
  emergencyContactName: string
  emergencyRelationship: string
  emergencyMobileNumber: string
  emergencyAddress: string

  // DOCUMENTS
  documents: EmployeeDocument[]
}

/* =========================================================
   FORM OPTIONS
   GET /admin/employees/form-options?company_id=&department_id=
   companies always; locations + departments when company_id is
   given; positions when department_id is given (active only).
========================================================= */

export interface EmployeeFormCompanyOption {
  id: number
  company_name: string
}

export interface EmployeeFormLocationOption {
  id: number
  company_id: number
  location_name: string
  city: string
  province: string | null
}

export interface EmployeeFormDepartmentOption {
  id: number
  company_id: number
  department_name: string
  department_code: string
}

export interface EmployeeFormPositionOption {
  id: number
  department_id: number
  position: string
}

export interface EmployeeFormOptions {
  companies: EmployeeFormCompanyOption[]
  locations: EmployeeFormLocationOption[]
  departments: EmployeeFormDepartmentOption[]
  positions: EmployeeFormPositionOption[]
}
