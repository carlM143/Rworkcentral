<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ArrowLeft, CircleDollarSign, FileText, ReceiptText, RefreshCw, UserRound, WalletCards } from 'lucide-vue-next'

import { useEmployeeLoanTransactions } from '~/composables/admin/loans/employee-loan-transactions/useEmployeeLoanTransactions'
import type {
  EmployeeLoanTransaction,
  EmployeeLoanTransactionHistory,
} from '~/types/loans/employee-loan-transactions/employeeLoan'

definePageMeta({ layout: 'admin' })

const route = useRoute()
const { getTransactionHistory } = useEmployeeLoanTransactions()

const history = ref<EmployeeLoanTransactionHistory | null>(null)
const loading = ref(true)
const loadError = ref('')

const queryId = (key: string) => {
  const raw = route.query[key]
  const id = Number(Array.isArray(raw) ? raw[0] : raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

const transactionId = computed(() => queryId('id'))
const loanId = computed(() => queryId('loan'))

const transaction = computed<EmployeeLoanTransaction | null>(() =>
  history.value?.transactions.find(item => item.id === transactionId.value) ?? null,
)

const errorMessage = (error: unknown) => {
  const problem = error as {
    data?: { message?: string }
    response?: { _data?: { message?: string } }
    message?: string
  }

  return problem.data?.message || problem.response?._data?.message || problem.message ||
    'Unable to load the loan transaction.'
}

const loadTransaction = async () => {
  if (!transactionId.value || !loanId.value) {
    loadError.value = 'A valid transaction and employee loan are required.'
    loading.value = false
    return
  }

  loading.value = true
  loadError.value = ''

  try {
    history.value = await getTransactionHistory(loanId.value)

    if (!transaction.value) {
      throw new Error('This transaction was not found on the selected employee loan.')
    }
  } catch (error: unknown) {
    history.value = null
    loadError.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

const goBack = () => navigateTo('/admin/loans/transactions')

const viewLoan = () => {
  if (!loanId.value) return
  navigateTo({ path: '/admin/loans/employee-loans/show', query: { id: String(loanId.value) } })
}

const money = (value: string | number | null | undefined) => value === null || value === undefined
  ? '—'
  : new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(value) || 0)

// Balance change with its sign (payments reduce the balance)
const signedMoney = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${money(Math.abs(value))}`

const formatDate = (value: string | null) => {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  })
}

const formatDateTime = (value: string | null) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

onMounted(() => void loadTransaction())
</script>

<template>
  <section class="transaction-details-page">
    <button type="button" class="back-link" @click="goBack">
      <ArrowLeft :size="15" />
      Back to Loan Transactions
    </button>

    <PageHeader
      title="Loan Transaction Details"
      description="Review the transaction, its effect on the loan balance and the related employee loan."
    >
      <AppButton variant="secondary" :icon="WalletCards" :disabled="!loanId" @click="viewLoan">
        View Employee Loan
      </AppButton>
      <AppButton variant="secondary" :icon="RefreshCw" :disabled="loading" @click="loadTransaction">
        Refresh
      </AppButton>
    </PageHeader>

    <div v-if="loading" class="page-state" role="status">
      <span class="loader" aria-hidden="true" />
      <strong>Loading loan transaction...</strong>
    </div>

    <div v-else-if="loadError" class="page-state error-state" role="alert">
      <strong>Unable to display loan transaction</strong>
      <p>{{ loadError }}</p>
      <AppButton v-if="transactionId && loanId" variant="secondary" :icon="RefreshCw" @click="loadTransaction">
        Try Again
      </AppButton>
    </div>

    <template v-else-if="history && transaction">
      <article class="summary-card">
        <div class="summary-icon"><ReceiptText :size="24" /></div>
        <div class="summary-copy">
          <span>Transaction Reference</span>
          <h2>{{ transaction.referenceNo }}</h2>
          <p>{{ transaction.transactionType }} · {{ formatDate(transaction.transactionDate) }}</p>
        </div>
        <div class="summary-amount">
          <span>Amount</span>
          <strong>{{ money(transaction.amount) }}</strong>
        </div>
        <span class="status-pill" :class="transaction.status === 'Posted' ? 'active' : 'inactive'">
          {{ transaction.status }}
        </span>
      </article>

      <article class="detail-card full-width">
        <header>
          <span class="section-icon"><CircleDollarSign :size="18" /></span>
          <div>
            <h3>Balance Effect</h3>
            <p v-if="transaction.status === 'Posted'">How this transaction changed the loan balance.</p>
            <p v-else>This transaction is voided and did not change the loan balance.</p>
          </div>
        </header>
        <div class="amount-grid">
          <div><span>Balance Before</span><strong>{{ money(transaction.balanceBefore) }}</strong></div>
          <div>
            <span>Balance Change</span>
            <strong :class="{ 'is-voided': transaction.status !== 'Posted' }">{{ signedMoney(transaction.amountDelta) }}</strong>
          </div>
          <div><span>Balance After</span><strong>{{ money(transaction.balanceAfter) }}</strong></div>
          <div><span>Current Loan Balance</span><strong>{{ money(history.summary.currentBalance) }}</strong></div>
        </div>
      </article>

      <div class="details-grid">
        <article class="detail-card">
          <header>
            <span class="section-icon"><FileText :size="18" /></span>
            <div><h3>Transaction Information</h3><p>Type, dates and who recorded it.</p></div>
          </header>
          <dl>
            <div><dt>Transaction Type</dt><dd>{{ transaction.transactionType }}</dd></div>
            <div><dt>Transaction Date</dt><dd>{{ formatDate(transaction.transactionDate) }}</dd></div>
            <div><dt>Payroll</dt><dd>{{ transaction.payrollId ? `Payroll #${transaction.payrollId}` : '—' }}</dd></div>
            <div><dt>Created By</dt><dd>{{ transaction.createdBy || '—' }}</dd></div>
            <div><dt>Recorded On</dt><dd>{{ formatDateTime(transaction.createdAt) }}</dd></div>
          </dl>
        </article>

        <article class="detail-card">
          <header>
            <span class="section-icon"><UserRound :size="18" /></span>
            <div><h3>Employee Loan</h3><p>Loan this transaction belongs to.</p></div>
          </header>
          <dl>
            <div><dt>Employee</dt><dd>{{ history.loan.employeeName }}</dd></div>
            <div><dt>Employee ID</dt><dd>{{ history.loan.employeeNumber }}</dd></div>
            <div><dt>Loan Reference</dt><dd>{{ history.loan.loanReferenceNo }}</dd></div>
            <div>
              <dt>Loan Type</dt>
              <dd>{{ history.loan.loanTypeName }}<template v-if="history.loan.loanTypeCode !== '—'"> ({{ history.loan.loanTypeCode }})</template></dd>
            </div>
            <div><dt>Monthly Deduction</dt><dd>{{ money(history.loan.deductionAmount) }}</dd></div>
            <div><dt>Total Payable</dt><dd>{{ money(history.loan.totalPayableAmount) }}</dd></div>
            <div><dt>Total Deducted</dt><dd>{{ money(history.summary.totalDeducted) }}</dd></div>
          </dl>
        </article>
      </div>

      <article class="detail-card full-width">
        <header>
          <span class="section-icon"><FileText :size="18" /></span>
          <div><h3>Remarks</h3><p>Notes recorded with this transaction.</p></div>
        </header>
        <p class="remarks">{{ transaction.remarks || 'No remarks recorded.' }}</p>
      </article>
    </template>
  </section>
</template>

<style scoped>
.transaction-details-page { width: 100%; max-width: 1320px; min-width: 0; margin: 0 auto; }
.back-link {
  display: inline-flex; align-items: center; gap: 6px; margin-bottom: 14px; padding: 0;
  border: 0; background: transparent; color: var(--primary); font-size: 12px; font-weight: 600; cursor: pointer;
}
.page-state {
  display: flex; min-height: 300px; flex-direction: column; align-items: center; justify-content: center;
  gap: 10px; padding: 28px; border: 1px solid var(--border); border-radius: 12px;
  background: var(--bg-card); color: var(--text-secondary); text-align: center;
}
.page-state strong { color: var(--text-primary); font-size: 15px; }
.page-state p { max-width: 520px; margin: 0; color: var(--text-secondary); font-size: 12px; }
.error-state strong { color: var(--red, #ef4444); }
.loader { width: 22px; height: 22px; border: 2px solid var(--border); border-top-color: var(--primary); border-radius: 50%; animation: spin .75s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.summary-card, .detail-card { border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); box-shadow: var(--shadow); }
.summary-card { display: flex; align-items: center; gap: 14px; padding: 18px; margin-bottom: 14px; }
.summary-icon, .section-icon { display: grid; flex: 0 0 auto; place-items: center; background: var(--primary-soft); color: var(--primary); }
.summary-icon { width: 46px; height: 46px; border-radius: 11px; }
.summary-copy { min-width: 0; flex: 1; }
.summary-copy span, .summary-amount span { color: var(--text-muted); font-size: 11px; }
.summary-copy h2 { margin: 3px 0 0; color: var(--text-primary); font-size: 18px; }
.summary-copy p { margin: 4px 0 0; color: var(--text-secondary); font-size: 12px; }
.summary-amount { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
.summary-amount strong { color: var(--text-primary); font-size: 18px; font-variant-numeric: tabular-nums; }
.status-pill { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
.status-pill::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.status-pill.active { background: rgb(34 197 94 / 11%); color: #22c55e; }
.status-pill.inactive { background: rgb(248 113 113 / 11%); color: #f87171; }
.details-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-bottom: 14px; }
.detail-card.full-width { margin-bottom: 14px; }
.detail-card header { display: flex; align-items: center; gap: 11px; padding: 15px 17px; border-bottom: 1px solid var(--border-soft); }
.section-icon { width: 36px; height: 36px; border-radius: 9px; }
.detail-card h3 { margin: 0; color: var(--text-primary); font-size: 15px; }
.detail-card header p { margin: 3px 0 0; color: var(--text-muted); font-size: 11px; }
.detail-card dl { margin: 0; padding: 5px 17px; }
.detail-card dl > div { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 12px 0; border-bottom: 1px solid var(--border-soft); }
.detail-card dl > div:last-child { border-bottom: 0; }
.detail-card dt { color: var(--text-muted); font-size: 12px; }
.detail-card dd { margin: 0; color: var(--text-primary); font-size: 13px; font-weight: 600; text-align: right; }
.amount-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; padding: 17px; }
.amount-grid > div { padding: 14px; border: 1px solid var(--border-soft); border-radius: 9px; background: var(--bg-card-soft); }
.amount-grid span { display: block; color: var(--text-muted); font-size: 11px; }
.amount-grid strong { display: block; margin-top: 6px; color: var(--text-primary); font-size: 15px; font-variant-numeric: tabular-nums; }
.amount-grid strong.is-voided { color: var(--text-muted); text-decoration: line-through; }
.remarks { min-height: 72px; margin: 0; padding: 17px; color: var(--text-primary); font-size: 13px; line-height: 1.7; white-space: pre-wrap; }
@media (max-width: 900px) { .amount-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 650px) {
  .summary-card { align-items: flex-start; flex-wrap: wrap; }
  .summary-copy { min-width: calc(100% - 60px); }
  .summary-amount { align-items: flex-start; }
  .details-grid, .amount-grid { grid-template-columns: 1fr; }
  .detail-card dl > div { align-items: flex-start; flex-direction: column; gap: 5px; }
  .detail-card dd { text-align: left; }
}
@media (prefers-reduced-motion: reduce) { .loader { animation: none; } }
</style>
