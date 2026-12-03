/**
 * Reports › 13th Month Pay: shows the calculations saved in Payroll › 13th Month Pay.
 * Nothing is calculated here.
 *   GET /admin/reports/thirteenth-month?year=&calculation_id=&department_id=&search=
 */
import type {
  ThirteenthMonthReportFilters,
  ThirteenthMonthReportResponse,
} from '~/types/reports/thirteenth-month/thirteenthMonthReport'

export const useThirteenthMonthReport = () => {
  const { $api } = useNuxtApp()

  return {
    load: (filters: ThirteenthMonthReportFilters = {}) =>
      $api<ThirteenthMonthReportResponse>('/admin/reports/thirteenth-month', {
        method: 'GET',
        query: Object.fromEntries(
          Object.entries(filters).filter(([, v]) => v !== '' && v !== undefined && v !== null),
        ),
      }),
  }
}
