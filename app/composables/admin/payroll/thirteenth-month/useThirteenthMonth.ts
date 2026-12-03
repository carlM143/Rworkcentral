/**
 * Payroll › 13th Month Pay: calculation.
 *   GET /admin/payroll/thirteenth-month/options?company_id=
 *   GET /admin/payroll/thirteenth-month?year=&company_id=&payroll_group_id=&include_draft=
 *   POST /admin/payroll/thirteenth-month { year, company_id, payroll_group_id }  (save)
 */
import type {
  ThirteenthMonthFilters,
  ThirteenthMonthOptions,
  ThirteenthMonthResult,
  ThirteenthMonthSaved,
} from '~/types/payroll/thirteenth-month/thirteenthMonth'

export const useThirteenthMonth = () => {
  const { $api } = useNuxtApp()

  const getOptions = async (companyId?: number | null) =>
    (await $api<{ data: ThirteenthMonthOptions }>('/admin/payroll/thirteenth-month/options', {
      query: companyId ? { company_id: companyId } : {},
    })).data

  const calculate = (filters: ThirteenthMonthFilters) =>
    $api<ThirteenthMonthResult>('/admin/payroll/thirteenth-month', {
      query: {
        year: filters.year,
        company_id: filters.companyId,
        include_draft: filters.includeDraft ? 1 : 0,
        ...(filters.payrollGroupId ? { payroll_group_id: filters.payrollGroupId } : {}),
      },
    })

  /** Save from finalized payroll (recalculated on the server) for the 13th Month Pay report */
  const save = async (filters: Pick<ThirteenthMonthFilters, 'year' | 'companyId' | 'payrollGroupId'>) =>
    (await $api<{ message: string, data: ThirteenthMonthSaved }>('/admin/payroll/thirteenth-month', {
      method: 'POST',
      body: {
        year: filters.year,
        company_id: filters.companyId,
        payroll_group_id: filters.payrollGroupId,
      },
    })).data

  return { getOptions, calculate, save }
}
