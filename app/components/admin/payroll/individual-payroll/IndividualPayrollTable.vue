<script setup lang="ts">
import { Eye, Send, X, Trash2 } from 'lucide-vue-next'
import type { IndividualPayrollRecord } from '~/types/payroll/individual-payroll/individualPayroll'

defineProps<{
  rows: IndividualPayrollRecord[]
  loading: boolean
  sending: boolean
  deleting: boolean
  /** Delete drafts (Individual Payroll › Create) and send payslips (Send Payslips); default: allowed. */
  canDelete?: boolean
  canSend?: boolean
}>()

defineEmits<{
  view: [row: IndividualPayrollRecord]
  send: [row: IndividualPayrollRecord]
  /** Employee ids (the DELETE endpoint takes employee_ids). */
  delete: [employeeIds: number[]]
}>()

const money = (value: number | null | undefined) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(value ?? 0))

const shortDate = (value?: string | null) => {
  if (!value) return '—'
  const d = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(d.getTime())
    ? value
    : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d)
}

const sentDate = (value?: string | null) => {
  if (!value) return ''
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? ''
    : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(d)
}
</script>

<template>
  <BaseDataTable
    title="Individual Payroll Records"
    description="Payroll records generated for individual employees within the selected pay period."
    :has-rows="rows.length > 0"
    :loading="loading"
    min-width="1250px"
    empty-title="No individual payroll records found"
    empty-description="Generate individual payroll for eligible employees to populate this list."
  >
    <template v-if="canDelete !== false" #toolbar>
      <div class="toolbar-actions">
        <AppButton
          variant="secondary"
          @click="$emit('delete', rows.filter(r => r.status === 'draft').map(r => r.employee_id))"
          :disabled="deleting || !rows.some(r => r.status === 'draft')"
        >
          <Trash2 :size="14" />
          Delete Draft Records
        </AppButton>
      </div>
    </template>

    <template #headers>
      <th>Employee</th>
      <th>Pay Period</th>
      <th class="num">Basic Pay</th>
      <th class="num">OT Pay</th>
      <th class="num">Allowance</th>
      <th class="num">Gross Pay</th>
      <th class="num">Deductions</th>
      <th class="num">Net Pay</th>
      <th>Status</th>
      <th class="text-right">Actions</th>
    </template>

    <template #rows>
      <tr v-for="row in rows" :key="row.payroll_id">
        <td>
          <strong>{{ row.employee.name }}</strong>
          <small class="sub">{{ row.employee.emp_id ?? '—' }}<template v-if="row.employee.department"> · {{ row.employee.department }}</template></small>
        </td>
        <td>
          <strong>{{ row.period?.period_name ?? '—' }}</strong>
          <small class="sub">Pay on {{ shortDate(row.period?.payment_date) }}</small>
          <small class="sub">{{ shortDate(row.period?.pay_period_start) }} – {{ shortDate(row.period?.pay_period_end) }}</small>
        </td>
        <td class="num">{{ money(row.basic_pay) }}</td>
        <td class="num">{{ row.overtime_pay ? money(row.overtime_pay) : '—' }}</td>
        <td class="num">{{ row.allowance_pay ? money(row.allowance_pay) : '—' }}</td>
        <td class="num"><strong>{{ money(row.gross_pay) }}</strong></td>
        <td class="num minus">− {{ money(row.total_deductions) }}</td>
        <td class="num"><strong class="net">{{ money(row.net_pay) }}</strong></td>
        <td>
          <span class="pill" :class="`pill--${row.status}`">
            {{ row.status === 'finalized' ? 'Finalized' : 'Draft' }}
          </span>
          <small v-if="row.status === 'finalized'" class="sub" :class="{ sent: row.payslip_sent }">
            {{ row.payslip_sent ? `Sent ${sentDate(row.payslip_sent_at)}` : 'Not sent' }}
          </small>
        </td>
        <td class="text-right">
          <button
            v-if="row.status === 'finalized' && canSend !== false"
            type="button"
            class="view-btn"
            :disabled="sending"
            :title="row.payslip_sent ? 'Resend payslip to employee' : 'Send payslip to employee'"
            :aria-label="`${row.payslip_sent ? 'Resend' : 'Send'} payslip to ${row.employee.name}`"
            @click="$emit('send', row)"
          >
            <Send :size="14" />
          </button>
          <button
            type="button"
            class="view-btn"
            :disabled="row.status !== 'finalized'"
            :title="row.status === 'finalized' ? 'View payslip' : 'Payslip is available after finalizing'"
            :aria-label="`View payslip of ${row.employee.name}`"
            @click="$emit('view', row)"
          >
            <Eye :size="15" />
          </button>
          <button
            v-if="row.status === 'draft' && canDelete !== false"
            type="button"
            class="view-btn danger"
            :disabled="deleting"
            title="Delete this draft payroll record"
            :aria-label="`Delete draft payroll of ${row.employee.name}`"
            @click="$emit('delete', [row.employee_id])"
          >
            <Trash2 :size="14" />
          </button>
        </td>
      </tr>
    </template>

    <template #bottom>
      <div class="footer-wrap">
        <p class="footer-note">Showing {{ rows.length }} individual payroll record(s)</p>
      </div>
    </template>
  </BaseDataTable>
</template>

<style scoped>
.num { text-align: right; white-space: nowrap; }
.minus { color: #f87171 !important; }
.net { color: #22c55e !important; }
.sub { display: block; margin-top: 3px; color: var(--text-muted); font-size: 11px; }
.footer-wrap { padding: 0 16px 14px; }
.footer-note { margin: 0; color: var(--text-muted); font-size: 12px; }

.pill { display: inline-flex; padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 600; }
.pill--draft { background: rgb(251 146 60 / 12%); color: #fb923c; }
.pill--finalized { background: rgb(34 197 94 / 11%); color: #22c55e; }

.view-btn { display: inline-grid; width: 30px; height: 30px; place-items: center; border: 1px solid var(--border); border-radius: 7px; background: transparent; color: var(--text-secondary); cursor: pointer; }
.view-btn:hover:not(:disabled) { color: var(--primary); border-color: var(--primary); }
.view-btn:disabled { opacity: .35; cursor: not-allowed; }
.view-btn + .view-btn { margin-left: 6px; }
.view-btn.danger:hover:not(:disabled) { color: var(--red); border-color: var(--red); }
.sub.sent { color: #22c55e; }

.toolbar-actions { display: flex; gap: 8px; }
</style>