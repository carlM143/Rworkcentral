<script setup lang="ts">
import { AlertTriangle, ArrowLeft, Briefcase, CheckCircle2, ImageIcon, MapPin, RefreshCw, ShieldCheck, UserRound, Users, XCircle } from 'lucide-vue-next'
import DepartmentApprovalProgress from '~/components/admin/approvals/DepartmentApprovalProgress.vue'
import { getObaApprovalApiError, useObaApprovalApi } from '~/composables/admin/approvals/useObaApprovalApi'
import { useObaApprovals } from '~/composables/admin/approvals/useObaApprovals'
import type { ObaImage, ObaRequestRecord } from '~/types/oba-request/obaRequest'

// /admin/approvals/oba-request/show?id=123            → details
// /admin/approvals/oba-request/show?id=123&action=reject → opens on the reject form
definePageMeta({ layout: 'admin' })
useHead({ title: 'OBA Request Details | RWorkCentral' })

const LIST_PAGE = '/admin/approvals/oba-request'

const route = useRoute()
const api = useObaApprovalApi()
const { actingId, actionError, approveRequest, rejectRequest, isPendingDepartmentApprover, canFinalApprove } = useObaApprovals()
const { success } = useToast()

const requestId = computed(() => {
  const raw = route.query.id
  const value = Number(Array.isArray(raw) ? raw[0] : raw)
  return Number.isSafeInteger(value) && value > 0 ? value : null
})

/* ---------------- Load ---------------- */

const request = ref<ObaRequestRecord | null>(null)
const loading = ref(false)
const loadError = ref('')

const load = async () => {
  if (!requestId.value) return
  loading.value = true
  loadError.value = ''
  try {
    const res = await api.show(requestId.value)
    if (!res.success) throw new Error(res.message || 'Unable to load the OBA request.')
    request.value = res.data
  } catch (cause) {
    request.value = null
    loadError.value = getObaApprovalApiError(cause, 'Unable to load the OBA request.')
  } finally {
    loading.value = false
  }
}

/* ---------------- Display helpers ---------------- */

const statusLabels: Record<string, string> = {
  pending: 'Pending',
  dept_head_approved: 'Dept. Head Approved',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}
const statusLabel = (value: string) => statusLabels[value] ?? value
const formatDate = (value?: string | null) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
const formatDateTime = (value?: string | null) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

const images = computed(() =>
  (request.value?.images ?? []).filter((img): img is ObaImage & { url: string } => Boolean(img.url)),
)
const employeeCount = computed(() => request.value?.oba_employees?.length ?? 0)

/* ---------------- HR actions ----------------
   Mirrors the backend rules:
   - department approver acts while the request is pending
   - final approve: only after the department step
   - final reject: while pending or after the department step */

const busy = computed(() => !!request.value && actingId.value === request.value.id)
const isDeptApprover = computed(() => isPendingDepartmentApprover(request.value))
const canApprove = computed(() => isDeptApprover.value || (canFinalApprove.value && request.value?.status === 'dept_head_approved'))
const canReject = computed(() =>
  isDeptApprover.value || (canFinalApprove.value && ['pending', 'dept_head_approved'].includes(request.value?.status ?? '')),
)

type Step = 'view' | 'approve' | 'reject'
const step = ref<Step>('view')
const reason = ref('')
const reasonError = ref('')

const resetStep = () => {
  step.value = 'view'
  reason.value = ''
  reasonError.value = ''
  actionError.value = ''
}

const approve = async () => {
  if (!request.value || busy.value) return
  const res = await approveRequest(request.value.id, request.value)
  if (!res) return
  request.value = res.data
  resetStep()
  success('OBA Request Approved', res.message || 'OBA request approved successfully.')
}

const reject = async () => {
  if (!request.value || busy.value) return
  const text = reason.value.trim()
  if (!text) {
    reasonError.value = 'Enter a reason for rejecting this request.'
    return
  }
  reasonError.value = ''
  const res = await rejectRequest(request.value.id, text, request.value)
  if (!res) return
  request.value = res.data
  resetStep()
  success('OBA Request Rejected', res.message || 'OBA request rejected.')
}

onMounted(async () => {
  await load()
  if (route.query.action === 'reject' && canReject.value) step.value = 'reject'
})
watch(() => route.query.id, () => {
  resetStep()
  void load()
})
</script>

<template>
  <section class="oba-details-page">
    <NuxtLink :to="LIST_PAGE" class="back-link"><ArrowLeft :size="17" /> Back to OBA Approvals</NuxtLink>

    <header class="page-header">
      <div>
        <p class="eyebrow"><Briefcase :size="14" /> OBA Approvals / Request Details</p>
        <h1>{{ request?.destination || 'OBA Request Details' }}</h1>
        <p>{{ request ? `#${request.id} · Filed by ${request.filer_name || '—'}` : 'Review the official business details, employees and supporting images.' }}</p>
      </div>
      <span v-if="request" class="status-pill" :class="request.status"><span class="status-dot" />{{ statusLabel(request.status) }}</span>
    </header>

    <div v-if="loading && !request" class="message-card" role="status"><RefreshCw :size="18" class="spin" /> Loading OBA request...</div>
    <div v-else-if="loadError" class="message-card error-card" role="alert">
      <AlertTriangle :size="18" /><span>{{ loadError }}</span>
      <button type="button" class="secondary-button" @click="load">Retry</button>
    </div>
    <div v-else-if="!request" class="message-card">
      <AlertTriangle :size="18" />{{ requestId ? 'OBA request not found.' : 'Invalid OBA request ID.' }}
    </div>

    <template v-else>
      <article class="details-card">
        <div class="card-heading"><UserRound :size="18" /><div><h2>Request Information</h2><p>Filing, department and schedule</p></div></div>
        <div class="info-grid">
          <div class="info-item"><span>Request Number</span><strong>#{{ request.id }}</strong></div>
          <div class="info-item"><span>Filed By</span><strong>{{ request.filer_name || '—' }}</strong></div>
          <div class="info-item"><span>Department</span><strong>{{ request.department_name || '—' }}</strong></div>
          <div class="info-item"><span>Date</span><strong>{{ formatDate(request.date_request) }}</strong></div>
          <div class="info-item"><span>Departure</span><strong>{{ formatDateTime(request.time_from) }}</strong></div>
          <div class="info-item"><span>Return</span><strong>{{ formatDateTime(request.time_to) }}</strong></div>
          <div v-if="request.dept_head_acted_at" class="info-item"><span>Dept. Head Acted</span><strong>{{ formatDateTime(request.dept_head_acted_at) }}</strong></div>
          <div v-if="request.approver" class="info-item">
            <span>{{ request.status === 'rejected' ? 'Rejected By' : 'Approved By' }}</span><strong>{{ request.approver.name }}</strong>
          </div>
        </div>
      </article>

      <article class="details-card">
        <div class="card-heading"><MapPin :size="18" /><div><h2>Destination &amp; Reason</h2><p>Where the employees are going and why</p></div></div>
        <div class="card-body">
          <h3>Destination</h3>
          <p class="body-text">{{ request.destination }}</p>
          <h3>Reason / Details</h3>
          <p class="body-text reason">{{ request.reason || 'No reason provided.' }}</p>
          <template v-if="request.status === 'rejected' && request.rejection_reason">
            <h3>Rejection Reason</h3>
            <p class="body-text reason rejection">{{ request.rejection_reason }}</p>
          </template>
        </div>
      </article>

      <article class="details-card">
        <div class="card-heading"><Users :size="18" /><div><h2>Employees ({{ employeeCount }})</h2><p>Employees covered by this authorization</p></div></div>
        <div class="card-body">
          <div v-if="employeeCount" class="chips">
            <span v-for="emp in request.oba_employees" :key="emp.id" class="chip">{{ emp.employee_name }}</span>
          </div>
          <p v-else class="muted">No employees listed.</p>
        </div>
      </article>

      <DepartmentApprovalProgress
        :approvals="request.department_approvals"
        :department-status="request.dept_head_status"
        :status="request.status"
        :reviewed-by="request.approver?.name"
        :reviewed-at="request.status === 'approved' || request.status === 'rejected' ? request.updated_at : null"
        request-type="oba"
        :request-id="request.id"
        @overridden="load"
      />

      <article class="details-card">
        <div class="card-heading"><ImageIcon :size="18" /><div><h2>Supporting Images</h2><p>Click an image to open it in a new tab</p></div></div>
        <div class="card-body">
          <div v-if="images.length" class="thumbs">
            <a v-for="img in images" :key="img.id" :href="img.url" target="_blank" rel="noopener" class="thumb">
              <img :src="img.url" :alt="`Supporting image ${img.id}`">
            </a>
          </div>
          <p v-else class="muted">No supporting images attached.</p>
        </div>
      </article>

      <p v-if="actionError" class="action-error" role="alert">{{ actionError }}</p>

      <!-- Approve: confirm step -->
      <footer v-if="step === 'approve'" class="action-bar">
        <p class="action-text">
          Approve this OBA request for <strong>{{ employeeCount }}</strong> employee(s)?
          {{ isDeptApprover ? 'This records your department approval.' : 'This is the final HR approval.' }}
        </p>
        <div class="footer-buttons">
          <button type="button" class="secondary-button" :disabled="busy" @click="resetStep">Back</button>
          <button type="button" class="approve-button" :disabled="busy" @click="approve">
            <CheckCircle2 :size="15" /> {{ busy ? 'Approving…' : 'Confirm Approval' }}
          </button>
        </div>
      </footer>

      <!-- Reject: reason form -->
      <footer v-else-if="step === 'reject'" class="action-bar reject-panel">
        <label class="reason-field">
          <span>Reason for rejection <em>*</em></span>
          <textarea
            v-model="reason"
            rows="3"
            maxlength="1000"
            placeholder="Explain why this request is rejected. The employee will see this."
            :disabled="busy"
          />
          <small>{{ reason.length }}/1000</small>
        </label>
        <p v-if="reasonError" class="action-error" role="alert">{{ reasonError }}</p>
        <div class="footer-buttons">
          <button type="button" class="secondary-button" :disabled="busy" @click="resetStep">Back</button>
          <button type="button" class="reject-button" :disabled="busy" @click="reject">
            <XCircle :size="15" /> {{ busy ? 'Rejecting…' : 'Confirm Rejection' }}
          </button>
        </div>
      </footer>

      <!-- Default -->
      <footer v-else class="action-bar">
        <div class="notice-text">
          <ShieldCheck :size="16" />
          <span v-if="request.status === 'pending' && !isDeptApprover">Waiting for department approval.</span>
          <span v-else-if="canReject">Verify the details and employees before approving or rejecting.</span>
          <span v-else>This OBA request is {{ statusLabel(request.status).toLowerCase() }}.</span>
        </div>
        <div class="footer-buttons">
          <NuxtLink :to="LIST_PAGE" class="secondary-button">Back</NuxtLink>
          <button v-if="canReject" type="button" class="reject-button" @click="step = 'reject'">
            <XCircle :size="15" /> Reject
          </button>
          <button
            v-if="canReject"
            type="button"
            class="approve-button"
            :disabled="!canApprove"
            :title="canApprove ? '' : 'Department approval must be completed first'"
            @click="step = 'approve'"
          >
            <CheckCircle2 :size="15" /> Approve
          </button>
        </div>
      </footer>
    </template>
  </section>
</template>

<style scoped>
.oba-details-page { max-width: 1280px; margin: 0 auto; padding-bottom: 26px; color: var(--text-primary); }
.back-link { display: inline-flex; align-items: center; gap: 7px; margin-bottom: 17px; color: var(--primary); font-size: 13px; font-weight: 650; text-decoration: none; }
.page-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 19px; }
.eyebrow { display: flex; align-items: center; gap: 7px; margin: 0 0 6px; color: var(--primary); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; }
.page-header h1 { margin: 0; font-size: 24px; overflow-wrap: anywhere; }
.page-header p:not(.eyebrow) { margin: 7px 0 0; color: var(--text-secondary); font-size: 13px; }
.status-pill { display: inline-flex; align-items: center; gap: 7px; padding: 7px 12px; border-radius: 100px; background: var(--bg-card-soft); color: var(--text-secondary); font-size: 12px; font-weight: 700; white-space: nowrap; }
.status-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.status-pill.approved { background: var(--green-soft); color: var(--green); }
.status-pill.pending { background: var(--orange-soft); color: var(--orange); }
.status-pill.dept_head_approved { background: var(--primary-soft); color: var(--primary); }
.status-pill.rejected { background: var(--red-soft); color: var(--red); }

.details-card { min-width: 0; margin-bottom: 16px; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); }
.card-heading { display: flex; align-items: center; gap: 11px; min-height: 66px; padding: 15px 18px; border-bottom: 1px solid var(--border-soft); color: var(--primary); }
.card-heading h2 { margin: 0; color: var(--text-primary); font-size: 17px; }
.card-heading p { margin: 4px 0 0; color: var(--text-secondary); font-size: 12px; }
.card-body { padding: 16px 18px 18px; }
.card-body h3 { margin: 0 0 6px; font-size: 13px; }
.body-text { margin: 0 0 16px; color: var(--text-secondary); font-size: 13px; line-height: 1.7; overflow-wrap: anywhere; }
.body-text:last-child { margin-bottom: 0; }
.reason { white-space: pre-wrap; }
.rejection { color: var(--red); }
.muted { margin: 0; color: var(--text-muted); font-size: 12px; }
.info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 22px; padding: 7px 18px 12px; }
.info-item { display: flex; flex-direction: column; gap: 6px; padding: 13px 0; border-bottom: 1px solid var(--border-soft); }
.info-item span { color: var(--text-muted); font-size: 12px; }
.info-item strong { font-size: 13px; font-weight: 650; overflow-wrap: anywhere; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { padding: 6px 11px; border: 1px solid var(--border); border-radius: 999px; background: var(--bg-card-soft); font-size: 12px; }
.thumbs { display: flex; flex-wrap: wrap; gap: 12px; }
.thumb { display: block; width: 150px; height: 112px; overflow: hidden; border: 1px solid var(--border); border-radius: 9px; }
.thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }

.action-bar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; padding: 15px 18px; border: 1px solid var(--border); border-radius: 11px; background: var(--bg-card); }
.reject-panel { flex-direction: column; align-items: stretch; }
.reject-panel .footer-buttons { justify-content: flex-end; }
.notice-text { display: flex; align-items: center; gap: 8px; color: var(--text-muted); font-size: 12px; }
.action-text { margin: 0; font-size: 13px; line-height: 1.6; }
.footer-buttons { display: flex; gap: 9px; flex-wrap: wrap; }
.footer-buttons button, .secondary-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 39px; padding: 0 14px; border: 1px solid var(--border); border-radius: 8px; font: inherit; font-size: 12px; font-weight: 700; text-decoration: none; cursor: pointer; }
.secondary-button { background: var(--bg-card-soft); color: var(--text-primary); }
.approve-button { background: var(--green); border-color: var(--green) !important; color: #fff; }
.reject-button { background: var(--red-soft); border-color: var(--red) !important; color: var(--red); }
button:disabled { opacity: .55; cursor: not-allowed; }
.reason-field { display: grid; gap: 6px; }
.reason-field span { font-size: 12px; font-weight: 600; }
.reason-field em { color: var(--red); font-style: normal; }
.reason-field textarea { width: 100%; box-sizing: border-box; padding: 9px 11px; border: 1px solid var(--border); border-radius: 8px; outline: none; background: var(--bg-card-soft); color: var(--text-primary); font: inherit; font-size: 13px; resize: vertical; }
.reason-field textarea:focus { border-color: var(--primary); }
.reason-field small { justify-self: end; color: var(--text-muted); font-size: 10px; }
.action-error { margin: 0 0 12px; padding: 9px 11px; border-radius: 8px; background: var(--red-soft); color: var(--red); font-size: 12px; }
.reject-panel .action-error { margin: 0; }

.message-card { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 130px; padding: 24px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-card); color: var(--text-secondary); font-size: 13px; }
.error-card { color: var(--red); }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 760px) {
  .page-header { flex-direction: column; }
  .info-grid { grid-template-columns: 1fr; }
  .footer-buttons { width: 100%; }
  .footer-buttons > * { flex: 1; }
}
@media (prefers-reduced-motion: reduce) { .spin { animation: none; } }
</style>
