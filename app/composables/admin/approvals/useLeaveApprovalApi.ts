import type { LeaveApproval, LeaveApprovalApiResponse } from '~/types/leaveApproval'

export const useLeaveApprovalApi = () => {
  const { $api } = useNuxtApp()
  const endpoint = '/admin/leave-approvals'

  const getLeaveApprovals = () =>
    $api<LeaveApprovalApiResponse<LeaveApproval[]>>(endpoint, {
      method: 'GET',
    })

  const approveLeaveRequest = (id: number) =>
    $api<LeaveApprovalApiResponse<LeaveApproval>>(`${endpoint}/${id}/approve`, {
      method: 'PATCH',
    })

  const rejectLeaveRequest = (id: number) =>
    $api<LeaveApprovalApiResponse<LeaveApproval>>(`${endpoint}/${id}/reject`, {
      method: 'PATCH',
    })

  const revertLeaveRequest = (id: number) =>
    $api<LeaveApprovalApiResponse<LeaveApproval>>(`${endpoint}/${id}/revert`, {
      method: 'PATCH',
    })

  // Department approver (Settings › Approval Workflow level)
  const approveAsDepartment = (id: number, remarks?: string) =>
    $api<{ success: boolean, message: string }>(`/admin/supervisor-approvals/leave/${id}/approve`, {
      method: 'PATCH',
      body: { remarks: remarks || null },
    })

  const rejectAsDepartment = (id: number, remarks: string) =>
    $api<{ success: boolean, message: string }>(`/admin/supervisor-approvals/leave/${id}/reject`, {
      method: 'PATCH',
      body: { remarks },
    })

  return {
    getLeaveApprovals,
    approveLeaveRequest,
    rejectLeaveRequest,
    revertLeaveRequest,
    approveAsDepartment,
    rejectAsDepartment,
  }
}
