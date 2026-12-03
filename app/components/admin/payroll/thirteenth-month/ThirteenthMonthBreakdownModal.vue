<!-- Month-by-month basis of one employee's 13th month pay, to check against the payslips. -->
<script setup lang="ts">
import { X } from 'lucide-vue-next'
import type { ThirteenthMonthEmployee } from '~/types/payroll/thirteenth-month/thirteenthMonth'

const props = defineProps<{
  employee: ThirteenthMonthEmployee | null
  year: number
}>()
const emit = defineEmits<{ close: [] }>()

const money = (v: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(v ?? 0)
const monthName = (m: number) => new Date(2000, m - 1, 1).toLocaleDateString('en-PH', { month: 'long' })

// All 12 months, so months without payroll are visible too
const months = computed(() => Array.from({ length: 12 }, (_, i) =>
  props.employee?.breakdown.find(b => b.month === i + 1) ?? null))

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') emit('close') }
watch(() => props.employee, (open) => {
  if (open) window.addEventListener('keydown', onKey)
  else window.removeEventListener('keydown', onKey)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div v-if="employee" class="overlay" @click.self="emit('close')">
      <div class="modal" role="dialog" aria-modal="true" :aria-label="`13th month breakdown of ${employee.employee}`">
        <header>
          <div>
            <h2>{{ employee.employee }}</h2>
            <p>{{ employee.emp_id }} · {{ employee.department }} · {{ employee.position }} · {{ year }}</p>
          </div>
          <button type="button" class="close" aria-label="Close" @click="emit('close')"><X :size="18" /></button>
        </header>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th class="num">Payrolls</th>
                <th class="num">Basic pay</th>
                <th class="num">Deductions</th>
                <th class="num">Basic earned</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(m, i) in months" :key="i" :class="{ empty: !m }">
                <td>
                  {{ monthName(i + 1) }}
                  <span v-if="m?.draft_payrolls" class="tag">{{ m.draft_payrolls }} draft</span>
                </td>
                <template v-if="m">
                  <td class="num">{{ m.payrolls }}</td>
                  <td class="num">{{ money(m.basic_pay) }}</td>
                  <td class="num">{{ m.deductions ? `− ${money(m.deductions)}` : '—' }}</td>
                  <td class="num">{{ money(m.earned_basic) }}</td>
                </template>
                <td v-else colspan="4" class="none">No payroll counted</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td class="num">{{ employee.payrolls }}</td>
                <td class="num">{{ money(employee.basic_pay) }}</td>
                <td class="num">{{ employee.deductions ? `− ${money(employee.deductions)}` : '—' }}</td>
                <td class="num">{{ money(employee.earned_basic) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="result">
          <span>{{ money(employee.earned_basic) }} ÷ 12 =</span>
          <strong>{{ money(employee.thirteenth_month) }}</strong>
        </div>
        <p class="note">
          Deductions are late, undertime, unpaid leave and unpaid holidays. Allowances, overtime and holiday pay are not part of the basic salary.
          <template v-if="employee.taxable_excess > 0">
            {{ money(employee.taxable_excess) }} is above the ₱90,000 tax-exempt ceiling.
          </template>
        </p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 16px; background: rgb(0 0 0 / 55%); }
.modal { width: min(720px, 100%); max-height: 90dvh; overflow: auto; padding: 20px; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-card); color: var(--text-primary); }
header { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
h2 { margin: 0; font-size: 17px; }
header p { margin: 4px 0 0; font-size: 12px; color: var(--text-muted); }
.close { display: grid; place-items: center; width: 32px; height: 32px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); color: var(--text-secondary); cursor: pointer; }
.table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 10px; }
table { width: 100%; border-collapse: collapse; font-size: 12px; }
th, td { padding: 9px 12px; border-bottom: 1px solid var(--border); text-align: left; white-space: nowrap; }
th { background: var(--bg-card-soft); color: var(--text-secondary); font-weight: 600; }
tfoot td { font-weight: 700; border-bottom: 0; background: var(--bg-card-soft); }
.num { text-align: right; }
tr.empty td { color: var(--text-muted); }
.none { text-align: center; font-style: italic; }
.tag { margin-left: 6px; padding: 1px 6px; border-radius: 8px; font-size: 10px; color: #fbbf24; background: rgb(245 158 11 / 14%); }
.result { display: flex; justify-content: flex-end; align-items: baseline; gap: 10px; margin-top: 14px; font-size: 13px; color: var(--text-secondary); }
.result strong { font-size: 22px; color: #4ade80; }
.note { margin: 10px 0 0; font-size: 11px; line-height: 1.5; color: var(--text-muted); }
</style>
