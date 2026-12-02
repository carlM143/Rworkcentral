export interface PayrollPeriod {
  id: number
  user_id: number | null
  company_id: number
  label: string
  period_name: string | null
  cutoff_number: 1 | 2
  pay_period_start: string
  pay_period_end: string
  cutoff_start: string
  cutoff_end: string
  payment_date: string
  status: string
  /** Who created, opened, generated and finalized the period (latest of each). */
  accountability?: PayrollPeriodAccountability
}

export interface PayrollPeriodPayload {
  period_name: string
  cutoff_number: 1 | 2
  pay_period_start: string
  pay_period_end: string
  cutoff_start: string
  cutoff_end: string
  payment_date: string
}

export interface PayrollPeriodFormData {
  periodName: string
  cutoffNumber?: 1 | 2
  payPeriodStart: string
  payPeriodEnd: string
  cutoffStart: string
  cutoffEnd: string
  paymentDate: string
}

export interface PayrollPeriodFormValue extends PayrollPeriodFormData {
  id: number
  status: string
}
/** Row actions on the Pay Periods table. */
export type PayrollPeriodAction = 'view' | 'edit' | 'delete'

/* ----------------------------------------------------------------
   Accountability: who created, opened, generated and finalized a period
   GET /admin/payroll-periods/{id}/activity
----------------------------------------------------------------- */

/** One person and when they did a step (null = not done / not recorded). */
export interface PayrollPeriodActor {
  id: number | null
  name: string | null
  at: string | null
}

export interface PayrollPeriodAccountability {
  created: PayrollPeriodActor | null
  opened: PayrollPeriodActor | null
  generated: PayrollPeriodActor | null
  finalized: PayrollPeriodActor | null
}

export type PayrollPeriodActivityAction =
  | 'created' | 'edited' | 'opened' | 'back_to_draft' | 'reopened'
  | 'generated' | 'regenerated' | 'individual_generated' | 'individual_deleted'
  | 'finalized' | 'status_changed'

export interface PayrollPeriodActivity {
  id: number
  action: PayrollPeriodActivityAction
  label: string
  user: { id: number | null, name: string | null } | null
  details: {
    employees?: number
    skipped?: number
    payroll_group_id?: number | null
    fields?: string[]
    from?: string
    to?: string
  } | null
  at: string | null
}

export interface PayrollPeriodActivityResult {
  accountability: PayrollPeriodAccountability
  activities: PayrollPeriodActivity[]
}
