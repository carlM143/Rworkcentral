/**
 * Approval Workflow settings — UI MOCK-UP.
 *
 * Real data (read-only): companies, departments and positions come from
 * GET /admin/employees/form-options?company_id=&department_id=
 *
 * Mock data: the workflows are kept in memory (useState) and are lost on a
 * full page reload. Nothing here changes how requests are approved today.
 * Possible endpoints if this is built:
 *   GET /admin/settings/approval-workflows?company_id=
 *   PUT /admin/settings/approval-workflows/{department}
 */
import type {
  ApprovalCompanyOption,
  ApprovalDepartmentOption,
  ApprovalLevel,
  ApprovalPositionOption,
  ApprovalRequestFlow,
  ApprovalRequestTypeMeta,
  DepartmentApprovalWorkflow,
} from '~/types/settings/approvalWorkflow'

export const APPROVAL_REQUEST_TYPES: ApprovalRequestTypeMeta[] = [
  { type: 'leave', label: 'Leave', description: 'Vacation, sick and other leave' },
  { type: 'overtime', label: 'Overtime', description: 'Work beyond the schedule' },
  { type: 'undertime', label: 'Undertime', description: 'Leaving before the shift ends' },
  { type: 'oba', label: 'Official Business', description: 'Work done outside the office' },
  { type: 'wfh', label: 'Work From Home', description: 'WFH requests and proof of work' },
  { type: 'time_correction', label: 'Time Log Correction', description: 'Missing or wrong time in / out' },
  { type: 'rest_day_switch', label: 'Rest Day Switch', description: 'Moving a rest day to another date' },
]

export const MAX_APPROVAL_LEVELS = 3

let levelSeq = 0
export const newApprovalLevel = (departmentId: number | null): ApprovalLevel => ({
  id: `lvl-${Date.now()}-${++levelSeq}`,
  department_id: departmentId,
  position_ids: [],
  rule: 'any',
})

/** New department: every request type needs approval, no levels yet, HR gives the final approval. */
const emptyWorkflow = (companyId: number, departmentId: number): DepartmentApprovalWorkflow => ({
  company_id: companyId,
  department_id: departmentId,
  flows: APPROVAL_REQUEST_TYPES.map(({ type }): ApprovalRequestFlow => ({
    type,
    requires_approval: true,
    levels: [],
    hr_final: true,
  })),
  updated_at: null,
})

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const delay = () => new Promise(resolve => setTimeout(resolve, 200))
const key = (companyId: number, departmentId: number) => `${companyId}:${departmentId}`

/** A flow counts as configured when it is auto-approved or has at least one level with positions. */
export const isFlowConfigured = (flow: ApprovalRequestFlow) =>
  !flow.requires_approval || flow.levels.some(level => level.position_ids.length > 0)

export const useApprovalWorkflowSettings = () => {
  const { getFormOptions } = useEmployeeApi()

  // Mock store, shared while the app is open
  const saved = useState<Record<string, DepartmentApprovalWorkflow>>('settings-approval-workflows', () => ({}))

  /* ---------------- options (real, read-only) ---------------- */

  const loadCompanies = async (): Promise<ApprovalCompanyOption[]> =>
    (await getFormOptions()).data.companies

  const loadDepartments = async (companyId: number): Promise<ApprovalDepartmentOption[]> =>
    (await getFormOptions({ companyId })).data.departments

  const loadPositions = async (companyId: number, departmentId: number): Promise<ApprovalPositionOption[]> =>
    (await getFormOptions({ companyId, departmentId })).data.positions

  /* ---------------- workflows (mock) ---------------- */

  const load = async (companyId: number, departmentId: number): Promise<DepartmentApprovalWorkflow> => {
    await delay()
    return clone(saved.value[key(companyId, departmentId)] ?? emptyWorkflow(companyId, departmentId))
  }

  const save = async (workflow: DepartmentApprovalWorkflow): Promise<DepartmentApprovalWorkflow> => {
    await delay()
    const stored = { ...clone(workflow), updated_at: new Date().toISOString() }
    saved.value = { ...saved.value, [key(workflow.company_id, workflow.department_id)]: stored }
    return clone(stored)
  }

  /** Number of request types configured per department (for the department list). */
  const configuredCount = (companyId: number, departmentId: number) =>
    saved.value[key(companyId, departmentId)]?.flows.filter(isFlowConfigured).length ?? 0

  return { loadCompanies, loadDepartments, loadPositions, load, save, configuredCount }
}
