export type TransactionMoney = string | number

export interface EmployeeLoanTransaction {
  id: number
  referenceNo: string
  employeeId: number | null
  employeeName: string
  employeeNumber: string
  employeeLoanId: number | null
  loanReferenceNo: string
  loanTypeId: number | null
  loanTypeName: string
  /** Raw API value (payroll_deduction, manual_payment, adjustment, reversal). */
  transactionTypeKey: string
  transactionType: string
  transactionDate: string | null
  /** Signed change to the loan balance (payments are negative). */
  amountDelta: number
  payrollId: number | null
  createdAt: string | null
  amount: TransactionMoney
  balanceBefore: TransactionMoney | null
  balanceAfter: TransactionMoney | null
  status: string
  remarks: string | null
  createdBy: string | null
}

/** Loan the transaction history belongs to (GET /admin/employee-loans/{id}/transactions). */
export interface EmployeeLoanTransactionLoan {
  id: number
  loanReferenceNo: string
  employeeName: string
  employeeNumber: string
  loanTypeName: string
  loanTypeCode: string
  provider: string | null
  principalAmount: number
  totalPayableAmount: number
  openingBalance: number
  deductionAmount: number
  status: boolean
}

export interface EmployeeLoanTransactionSummary {
  openingBalance: number
  totalDeducted: number
  currentBalance: number
  transactionCount: number
}

export interface EmployeeLoanTransactionHistory {
  loan: EmployeeLoanTransactionLoan
  summary: EmployeeLoanTransactionSummary
  /** Oldest first, with balanceBefore / balanceAfter filled in. */
  transactions: EmployeeLoanTransaction[]
}

export interface EmployeeLoanTransactionFilters {
  employee_id: string
  employee_loan_id: string
  loan_type_id: string
  transaction_type: string
  from_date: string
  to_date: string
  status: string
  per_page: number
}

export interface EmployeeLoanTransactionPagination {
  currentPage: number
  lastPage: number
  perPage: number
  total: number
  from: number
  to: number
}

export interface EmployeeLoanTransactionStats {
  total: number
  totalAmount: number
  completed: number
  pending: number
}
