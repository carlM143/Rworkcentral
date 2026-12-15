import type {
  ApprovalCompanyOption,
  ApprovalDepartmentOption,
  ApprovalLevel,
  ApprovalPositionOption,
  ApprovalRequestFlow,
  ApprovalRequestTypeMeta,
  DepartmentApprovalWorkflow,
} from '~/types/settings/approvalWorkflow'

/**
 * Settings › Approval Workflow.
 *   GET /admin/settings/approval-workflows?company_id=   configured types per department
 *   GET /admin/settings/approval-workflows/{department}
 *   PUT /admin/settings/approval-workflows/{department}
 */

export const APPROVAL_REQUEST_TYPES: ApprovalRequestTypeMeta[] = [
  { type: 'leave', label: 'Leave', description: 'Vacation, sick and other leave' },
  { type: 'overtime', label: 'Overtime', description: 'Work beyond the schedule' },
  { type: 'undertime', label: 'Undertime', description: 'Leaving before the shift ends' },
  { type: 'oba', label: 'Official Business', description: 'Work done outside the office' },
  { type: 'wfh', label: 'Work From Home', description: 'WFH requests and proof of work' },
  { type: 'time_correction', label: 'Time Log Correction', description: 'Missing or wrong time in / out' },
  { type: 'rest_day_switch', label: 'Rest Day Switch', description: 'Moving a rest day to another date' },
  { type: 'trip_ticket', label: 'Trip Ticket', description: 'Company vehicle and travel requests' },
]

export const MAX_APPROVAL_LEVELS = 3

let levelSeq = 0
export const newApprovalLevel = (departmentId: number | null): ApprovalLevel => ({
  id: `lvl-new-${Date.now()}-${++levelSeq}`,
  department_id: departmentId,
  position_ids: [],
  rule: 'any',
})

/** A flow counts as configured when it is auto-approved or has at least one level with positions. */
export const isFlowConfigured = (flow: ApprovalRequestFlow) =>
  !flow.requires_approval || flow.levels.some(level => level.position_ids.length > 0)

interface ApiResponse<T> {
  success: boolean
  message?: string
  data: T
}

/** Laravel error → readable message */
export const approvalWorkflowError = (error: unknown, fallback: string) => {
  const e = error as { data?: { message?: string, errors?: Record<string, string[]> } }
  const first = Object.values(e?.data?.errors ?? {})[0]?.[0]
  return first ?? e?.data?.message ?? fallback
}

export const useApprovalWorkflowSettings = () => {
  const { $api } = useNuxtApp()
  const { getFormOptions } = useEmployeeApi()

  // Configured request types per department of the selected company
  const counts = useState<Record<number, number>>('approval-workflow-counts', () => ({}))

  /* ---------------- options (companies, departments, positions) ---------------- */

  const loadCompanies = async (): Promise<ApprovalCompanyOption[]> =>
    (await getFormOptions()).data.companies

  const loadDepartments = async (companyId: number): Promise<ApprovalDepartmentOption[]> =>
    (await getFormOptions({ companyId })).data.departments

  const loadPositions = async (companyId: number, departmentId: number): Promise<ApprovalPositionOption[]> =>
    (await getFormOptions({ companyId, departmentId })).data.positions

  /* ---------------- workflows ---------------- */

  const loadSummary = async (companyId: number) => {
    try {
      const response = await $api<ApiResponse<Record<number, number>>>('/admin/settings/approval-workflows', {
        method: 'GET',
        query: { company_id: companyId },
      })
      counts.value = response.data ?? {}
    } catch {
      counts.value = {}
    }
  }

  const load = async (_companyId: number, departmentId: number): Promise<DepartmentApprovalWorkflow> =>
    (await $api<ApiResponse<DepartmentApprovalWorkflow>>(`/admin/settings/approval-workflows/${departmentId}`, {
      method: 'GET',
    })).data

  const save = async (workflow: DepartmentApprovalWorkflow): Promise<{ data: DepartmentApprovalWorkflow, message: string }> => {
    const response = await $api<ApiResponse<DepartmentApprovalWorkflow>>(
      `/admin/settings/approval-workflows/${workflow.department_id}`,
      {
        method: 'PUT',
        body: {
          flows: workflow.flows.map(f => ({
            type: f.type,
            requires_approval: f.requires_approval,
            hr_final: f.hr_final,
            levels: f.levels.map(l => ({
              department_id: l.department_id,
              position_ids: l.position_ids,
              rule: l.rule,
            })),
          })),
        },
      },
    )

    counts.value = {
      ...counts.value,
      [workflow.department_id]: response.data.flows.filter(isFlowConfigured).length,
    }

    return { data: response.data, message: response.message ?? 'Approval workflow saved.' }
  }

  /** Number of request types configured per department (for the department list). */
  const configuredCount = (_companyId: number, departmentId: number) => counts.value[departmentId] ?? 0

  return { loadCompanies, loadDepartments, loadPositions, loadSummary, load, save, configuredCount }
}