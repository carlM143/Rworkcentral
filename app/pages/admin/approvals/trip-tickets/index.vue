<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { CheckCircle2, CircleCheck, CircleX, Clock3, Eye, Search, Truck } from 'lucide-vue-next'
import BaseDataTable from '~/components/shared-table/BaseDataTable.vue'
import BaseTableFooter from '~/components/shared-table/BaseTableFooter.vue'
import TableActionMenu from '~/components/shared-table/TableActionMenu.vue'
import TripApprovalBadge from '~/components/admin/drivers/trip-tickets/TripApprovalBadge.vue'
import TripTicketDecisionModal from '~/components/admin/drivers/trip-tickets/TripTicketDecisionModal.vue'
import TripTicketViewModal from '~/components/admin/drivers/trip-tickets/TripTicketViewModal.vue'
import { driverErrorMessage, driverTimeText } from '~/composables/admin/drivers/useDriverApi'
import {
  useTripTicketApi,
  type TripApprovalListResponse,
  type TripTicketRecord,
} from '~/composables/admin/drivers/useTripTicketApi'

definePageMeta({ layout: 'admin' })

const api = useTripTicketApi()
const { success: toastSuccess } = useToast()

const tab = ref<'pending' | 'history'>('pending')
const searchQuery = ref('')
const currentPage = ref(1)
const perPage = 10

const tickets = ref<TripTicketRecord[]>([])
const meta = ref<TripApprovalListResponse['meta']>({ current_page: 1, last_page: 1, per_page: perPage, total: 0, from: 0, to: 0 })
const forMe = ref(0)
const isHr = ref(false)
const loading = ref(false)
const loadError = ref('')
let loadRequest = 0

const load = async () => {
  const requestId = ++loadRequest
  loading.value = true
  loadError.value = ''
  try {
    const response = await api.approvals({
      tab: tab.value,
      search: searchQuery.value.trim(),
      page: currentPage.value,
      per_page: perPage,
    })
    if (requestId !== loadRequest) return
    tickets.value = response.data
    meta.value = response.meta
    forMe.value = response.counts.for_me
    isHr.value = response.is_hr
  } catch (err) {
    if (requestId === loadRequest) loadError.value = driverErrorMessage(err, 'Unable to load trip ticket approvals.')
  } finally {
    if (requestId === loadRequest) loading.value = false
  }
}

onMounted(load)

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(searchQuery, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    if (currentPage.value !== 1) currentPage.value = 1
    else load()
  }, 350)
})

watch(tab, () => {
  if (currentPage.value !== 1) currentPage.value = 1
  else load()
})

watch(currentPage, load)

// =====================================================
// ACTIONS
// =====================================================

const viewRecord = ref<TripTicketRecord | null>(null)
const decisionRecord = ref<TripTicketRecord | null>(null)
const decisionType = ref<'approve' | 'reject' | 'override'>('approve')

const menuItems = (t: TripTicketRecord) => [
  { key: 'view', label: 'View Ticket', icon: Eye },
  ...(t.approval.can_approve ? [{ key: 'approve', label: 'Approve', icon: CircleCheck }] : []),
  ...(t.approval.can_reject ? [{ key: 'reject', label: 'Reject', icon: CircleX, danger: true }] : []),
  ...(t.approval.can_override ? [{ key: 'override', label: 'Skip Department Approval', icon: CircleCheck, dividerBefore: true }] : []),
]

const openDecision = (t: TripTicketRecord, decision: 'approve' | 'reject' | 'override') => {
  viewRecord.value = null
  decisionType.value = decision
  decisionRecord.value = t
}

const onAction = (t: TripTicketRecord, key: string) => {
  if (key === 'view') {
    viewRecord.value = t
    return
  }
  openDecision(t, key as 'approve' | 'reject' | 'override')
}

const onDecided = async (_record: TripTicketRecord, message: string) => {
  const titles = { approve: 'Trip ticket approved', reject: 'Trip ticket rejected', override: 'Department approval skipped' } as const
  toastSuccess(titles[decisionType.value], message)
  decisionRecord.value = null
  await load()
}

// =====================================================
// DISPLAY
// =====================================================

const dateText = (v: string) =>
  new Date(`${v}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

const decidedText = (v: string | null) =>
  v ? new Date(v.replace(' ', 'T')).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'
</script>

<template>
  <section class="tta-page">
    <PageHeader
      title="Trip Ticket Approvals"
      description="Approve or reject trip tickets. The approvers come from Settings › Approval Workflow (Trip Ticket) of the requester's department, then HR gives the final approval."
    />

    <div class="tta-summary">
      <div class="tta-card">
        <span class="tta-icon blue"><Clock3 :size="18" /></span>
        <div>
          <strong>{{ forMe }}</strong>
          <small>Waiting for your approval</small>
        </div>
      </div>
      <div class="tta-card">
        <span class="tta-icon purple"><Truck :size="18" /></span>
        <div>
          <strong>{{ isHr ? 'HR' : 'Approver' }}</strong>
          <small>{{ isHr ? 'You give the final approval and see every ticket in approval' : 'You see the tickets assigned to you' }}</small>
        </div>
      </div>
    </div>

    <p v-if="loadError" class="tta-error" role="alert">{{ loadError }}</p>

    <div class="tta-toolbar">
      <div class="tta-tabs" role="tablist" aria-label="Approval tabs">
        <button type="button" role="tab" :aria-selected="tab === 'pending'" :class="{ on: tab === 'pending' }" @click="tab = 'pending'">
          <Clock3 :size="14" /> Pending
          <span v-if="forMe" class="tta-count">{{ forMe }}</span>
        </button>
        <button type="button" role="tab" :aria-selected="tab === 'history'" :class="{ on: tab === 'history' }" @click="tab = 'history'">
          <CheckCircle2 :size="14" /> History
        </button>
      </div>

      <div class="tta-search">
        <Search :size="15" />
        <input v-model="searchQuery" type="text" placeholder="Search ticket, requester, destination..." aria-label="Search trip tickets">
      </div>
    </div>

    <BaseDataTable
      :title="tab === 'pending' ? 'Waiting for Approval' : 'Approval History'"
      :description="tab === 'pending' ? 'Oldest trip first. The driver and vehicle stay reserved while a ticket waits.' : 'Tickets that were approved or rejected.'"
      :has-rows="tickets.length > 0"
      :loading="loading"
      min-width="1180px"
      :empty-title="tab === 'pending' ? 'Nothing to approve' : 'No history yet'"
      :empty-description="tab === 'pending' ? 'Trip tickets that need your approval will show here.' : 'Approved and rejected trip tickets will show here.'"
    >
      <template #headers>
        <th>Ticket No.</th>
        <th>Requested By</th>
        <th>Trip</th>
        <th>Transport</th>
        <th>Passengers</th>
        <th>Approval</th>
        <th v-if="tab === 'history'">Decided</th>
        <th class="text-right"><span class="sr-only">Actions</span></th>
      </template>

      <template #rows>
        <tr v-for="t in tickets" :key="t.id">
          <td>
            <span class="ticket-no">{{ t.ticket_no }}</span>
            <small class="cell-sub">{{ dateText(t.trip_date) }}</small>
          </td>
          <td>
            <span class="cell-title">{{ t.requested_by?.name ?? '—' }}</span>
            <small class="cell-sub">{{ t.requesting_department?.name ?? '—' }}</small>
          </td>
          <td class="trip-cell">
            <strong class="cell-title">{{ t.destination }}</strong>
            <small class="cell-sub">{{ driverTimeText(t.scheduled_departure) }} – {{ driverTimeText(t.expected_return) }} · {{ t.purpose }}</small>
          </td>
          <td>
            <span class="cell-title">{{ t.vehicle_label }}</span>
            <small class="cell-sub">{{ t.driver?.name ?? (t.vehicle_mode === 'company' ? '—' : 'Outside transport') }}</small>
          </td>
          <td>
            <span class="cell-title">{{ t.passengers.length }} pax</span>
          </td>
          <td>
            <TripApprovalBadge :approval="t.approval" />
          </td>
          <td v-if="tab === 'history'">
            <span class="cell-title">{{ decidedText(t.approval.decided_at) }}</span>
            <small v-if="t.approval.remarks" class="cell-sub" :title="t.approval.remarks">{{ t.approval.remarks }}</small>
          </td>
          <td class="text-right">
            <div class="row-actions">
              <button v-if="t.approval.can_approve" type="button" class="quick approve" @click="openDecision(t, 'approve')">
                <CircleCheck :size="14" /> Approve
              </button>
              <TableActionMenu
                :items="menuItems(t)"
                :label="`Actions for ${t.ticket_no}`"
                @select="key => onAction(t, key)"
              />
            </div>
          </td>
        </tr>
      </template>
    </BaseDataTable>

    <BaseTableFooter
      v-model="currentPage"
      :showing-from="meta.from"
      :showing-to="meta.to"
      :total-items="meta.total"
      :total-pages="meta.last_page"
      item-label="trip tickets"
    />

    <TripTicketViewModal
      v-if="viewRecord"
      :record="viewRecord"
      @close="viewRecord = null"
      @decide="decision => openDecision(viewRecord!, decision)"
    />

    <TripTicketDecisionModal
      v-if="decisionRecord"
      :key="`${decisionRecord.id}-${decisionType}`"
      :record="decisionRecord"
      :decision="decisionType"
      @close="decisionRecord = null"
      @saved="onDecided"
    />
  </section>
</template>

<style scoped>
.tta-page { width: 100%; max-width: 1660px; margin: 0 auto; }

.tta-summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin: 18px 0 14px; }
.tta-card { display: flex; align-items: center; gap: 12px; padding: 16px 18px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); box-shadow: var(--shadow); }
.tta-card strong { display: block; color: var(--text-primary); font-size: 20px; }
.tta-card small { color: var(--text-muted); font-size: 12px; }
.tta-icon { display: grid; flex-shrink: 0; place-items: center; width: 40px; height: 40px; border-radius: 10px; }
.tta-icon.blue { background: var(--primary-soft); color: var(--primary); }
.tta-icon.purple { background: var(--purple-soft, #f2edff); color: var(--purple, #7c4dff); }

.tta-error { margin: 0 0 14px; padding: 10px 12px; border-radius: 9px; background: rgba(239, 68, 68, 0.12); color: #f87171; font-size: 13px; }

.tta-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 18px; padding: 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); }
.tta-tabs { display: inline-flex; gap: 4px; padding: 4px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-card-soft); }
.tta-tabs button { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border: 0; border-radius: 7px; background: transparent; color: var(--text-secondary); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.tta-tabs button.on { background: var(--primary); color: #fff; }
.tta-count { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: #ef4444; color: #fff; font-size: 10px; }
.tta-search { display: flex; flex: 1; align-items: center; gap: 8px; min-width: 240px; height: 40px; padding: 0 12px; border: 1px solid var(--border); border-radius: 9px; background: var(--bg-card-soft); color: var(--text-muted); }
.tta-search:focus-within { border-color: var(--primary); }
.tta-search input { width: 100%; border: 0; outline: none; background: transparent; color: var(--text-primary); font: inherit; font-size: 12px; }

.ticket-no { display: block; color: var(--primary); font-weight: 700; }
.cell-title { display: block; }
.cell-sub { display: block; max-width: 280px; margin-top: 3px; overflow: hidden; color: var(--text-muted); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.trip-cell { max-width: 300px; }

.row-actions { display: inline-flex; align-items: center; gap: 6px; }
.quick { display: inline-flex; align-items: center; gap: 5px; height: 32px; padding: 0 10px; border-radius: 8px; font: inherit; font-size: 12px; font-weight: 650; cursor: pointer; }
.quick.approve { border: 1px solid rgba(34, 197, 94, 0.4); background: rgba(34, 197, 94, 0.12); color: #16a663; }
.quick.approve:hover { background: rgba(34, 197, 94, 0.2); }

.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

@media (max-width: 760px) {
  .tta-summary { grid-template-columns: 1fr; }
  .tta-toolbar { flex-direction: column; align-items: stretch; }
  .tta-search { min-width: 0; }
}
</style>
