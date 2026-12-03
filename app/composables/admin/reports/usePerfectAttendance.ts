/**
 * Reports › Attendance › Perfect Attendance.
 *   GET /admin/reports/attendance/perfect?month=YYYY-MM&company_id=&location_id=
 * Companies and locations come from the employee form options (locations linked to the company).
 */
import type {
  PerfectAttendanceFilters,
  PerfectAttendanceOption,
  PerfectAttendanceResult,
} from '~/types/reports/attendance/perfectAttendance'

export const usePerfectAttendance = () => {
  const { $api } = useNuxtApp()
  const { getFormOptions } = useEmployeeApi()

  const getCompanies = async (): Promise<PerfectAttendanceOption[]> =>
    (await getFormOptions()).data.companies.map(c => ({ id: c.id, name: c.company_name }))

  const getLocations = async (companyId: number): Promise<PerfectAttendanceOption[]> =>
    (await getFormOptions({ companyId })).data.locations.map(l => ({ id: l.id, name: l.location_name }))

  const generate = (filters: PerfectAttendanceFilters) =>
    $api<PerfectAttendanceResult>('/admin/reports/attendance/perfect', {
      query: {
        month: filters.month,
        company_id: filters.companyId,
        ...(filters.locationId ? { location_id: filters.locationId } : {}),
      },
    })

  return { getCompanies, getLocations, generate }
}
