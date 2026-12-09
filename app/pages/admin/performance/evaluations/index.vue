<script setup lang="ts">
import {
  BellRing,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Download,
  Eye,
  FileText,
  Lock,
  LockOpen,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-vue-next'
import ConfirmationModal from '~/components/ui/ConfirmationModal.vue'
import {
  evaluationError,
  useEvaluationRequests,
} from '~/composables/admin/performance/useEvaluationRequests'
import type {
  EvaluationDetail,
  EvaluationListResponse,
  EvaluationListStatus,
  EvaluationOptions,
  EvaluationRow,
} from '~/types/performance/evaluation'

/**
 * Evaluations: HR sends an evaluation form (from Evaluation Templates) to at
 * least 3 evaluators about one employee. Evaluators fill it up in the
 * Employee Portal and upload it back; HR tracks progress and downloads them.
 */
definePageMeta({ layout: 'admin' })
useHead({ title: 'Evaluations | RWorkCentral' })

const api = useEvaluationRequests()
const toast = useToast()
const { can } = useAuth()

// Roles & Permissions › Evaluations › Send Evaluations
const canSend = computed(() => can('evaluation', 'evaluations.create'))
const canManage = computed(() => can('evaluation', 'evaluations.edit')) // Remind, Close, Reopen
const canDelete = computed(() => can('evaluation', 'evaluations.delete'))
const { loading, saving } = api

const result = ref<EvaluationListResponse | null>(null)
const errorMessage = ref('')
const search = ref('')
const status = ref<EvaluationListStatus>('')
const page = ref(1)
const PER_PAGE = 10

const rows = computed(() => result.value?.rows ?? [])
const meta = computed(() => result.value?.meta)
const stats = computed(() => result.value?.stats)

const load = async () => {
  errorMessage.value = ''
  try {
    result.value = await api.list({ search: search.value.trim(), status: status.value, page: page.value, per_page: PER_PAGE })
  } catch (err) {
    errorMessage.value = evaluationError(err, 'Unable to load evaluations.')
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(() => (page.value !== 1 ? (page.value = 1) : void load()), 350)
})
watch(status, () => (page.value !== 1 ? (page.value = 1) : void load()))
watch(page, () => void load())
onMounted(load)
onBeforeUnmount(() => clearTimeout(timer))

const resetFilters = () => {
  search.value = ''
  status.value = ''
}

const date = (v?: string | null) =>
  v ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(v.length <= 10 ? `${v}T00:00:00` : v)) : '—'

const PROGRESS_LABEL = { in_progress: 'In Progress', completed: 'Completed', closed: 'Closed' } as const

// =====================================================
// SEND EVALUATION
// =====================================================

const sendOpen = ref(false)
const opts = ref<EvaluationOptions | null>(null)
const form = reactive({
  title: '',
  templateId: null as number | null,
  companyId: null as number | null,
  departmentId: null as number | null,
  employeeId: null as number | null,
  evaluatorIds: [] as number[],
  instructions: '',
})
// Evaluators come from the same department; tick to pick from the whole company.
const otherDepartments = ref(false)
const evaluatorSearch = ref('')

const minEvaluators = computed(() => opts.value?.min_evaluators ?? 3)

const openSend = async () => {
  Object.assign(form, { title: '', templateId: null, companyId: null, departmentId: null, employeeId: null, evaluatorIds: [], instructions: '' })
  evaluatorSearch.value = ''
  otherDepartments.value = false
  sendOpen.value = true
  if (!opts.value) {
    try {
      opts.value = await api.options()
    } catch (err) {
      toast.error('Unable to load the form', evaluationError(err))
    }
  }
  // Only one company: choose it already.
  if (opts.value?.companies.length === 1) form.companyId = opts.value.companies[0]!.id
}

// Company → Department → Employees
const companyDepartments = computed(() =>
  (opts.value?.departments ?? []).filter(d => !form.companyId || d.company_id === form.companyId),
)
const departmentEmployees = computed(() =>
  (opts.value?.employees ?? []).filter(e => !!form.departmentId && e.department_id === form.departmentId),
)

watch(() => form.companyId, () => {
  if (form.departmentId && !companyDepartments.value.some(d => d.id === form.departmentId)) form.departmentId = null
})
watch(() => form.departmentId, () => {
  form.employeeId = null
  form.evaluatorIds = []
})

// The employee being evaluated cannot be an evaluator.
watch(() => form.employeeId, (id) => {
  form.evaluatorIds = form.evaluatorIds.filter(e => e !== id)
})

const evaluatorChoices = computed(() => {
  if (!form.departmentId) return []
  const term = evaluatorSearch.value.trim().toLowerCase()
  const pool = otherDepartments.value
    ? (opts.value?.employees ?? []).filter(e => !form.companyId || e.company_id === form.companyId)
    : departmentEmployees.value
  return pool
    .filter(e => e.id !== form.employeeId)
    .filter(e => !term || `${e.name} ${e.emp_id} ${e.department ?? ''}`.toLowerCase().includes(term))
})

const allShownSelected = computed(() =>
  evaluatorChoices.value.length > 0 && evaluatorChoices.value.every(e => form.evaluatorIds.includes(e.id)),
)

const toggleAllShown = () => {
  const shown = evaluatorChoices.value.map(e => e.id)
  form.evaluatorIds = allShownSelected.value
    ? form.evaluatorIds.filter(id => !shown.includes(id))
    : [...new Set([...form.evaluatorIds, ...shown])]
}

const toggleEvaluator = (id: number) => {
  form.evaluatorIds = form.evaluatorIds.includes(id)
    ? form.evaluatorIds.filter(e => e !== id)
    : [...form.evaluatorIds, id]
}

const canSubmitForm = computed(() =>
  !!form.templateId && !!form.employeeId && form.evaluatorIds.length >= minEvaluators.value && !saving.value,
)

const sendEvaluation = async () => {
  if (!canSubmitForm.value) return
  try {
    const res = await api.send({
      evaluation_template_id: form.templateId!,
      employee_id: form.employeeId!,
      evaluator_ids: form.evaluatorIds,
      title: form.title.trim() || undefined,
      instructions: form.instructions.trim() || undefined,
    })
    toast.success('Evaluation sent', res.message)
    sendOpen.value = false
    page.value = 1
    await load()
  } catch (err) {
    toast.error('Unable to send', evaluationError(err))
  }
}

// =====================================================
// DETAILS
// =====================================================

const detail = ref<EvaluationDetail | null>(null)
const detailLoading = ref(false)

const openDetail = async (row: EvaluationRow) => {
  detailLoading.value = true
  try {
    detail.value = await api.show(row.id)
  } catch (err) {
    toast.error('Unable to open', evaluationError(err))
  } finally {
    detailLoading.value = false
  }
}

const download = async (evaluatorId: number, name: string | null) => {
  try {
    await api.downloadSubmission(evaluatorId, name || 'evaluation')
  } catch {
    toast.error('Download failed', 'Unable to download the filled-up form.')
  }
}

// =====================================================
// ACTIONS (confirm first)
// =====================================================

interface Pending {
  id: number
  kind: 'remind' | 'close' | 'reopen' | 'delete'
  title: string
  message: string
  confirmText: string
}
const pending = ref<Pending | null>(null)

const ask = (row: EvaluationRow, kind: Pending['kind']) => {
  const left = row.evaluators_count - row.submitted_count
  const text = {
    remind: { title: 'Send Reminder?', message: `${left} evaluator(s) who have not submitted will be notified again.`, confirmText: 'Send Reminder' },
    close: { title: 'Close Evaluation?', message: 'Evaluators who have not submitted can no longer upload their form. You can reopen it later.', confirmText: 'Close' },
    reopen: { title: 'Reopen Evaluation?', message: 'Evaluators who have not submitted can upload their form again.', confirmText: 'Reopen' },
    delete: { title: 'Delete Evaluation?', message: `${row.reference_no} and every uploaded form will be deleted. This cannot be undone.`, confirmText: 'Delete' },
  }[kind]
  pending.value = { id: row.id, kind, ...text }
}

const confirmAction = async () => {
  const p = pending.value
  if (!p || saving.value) return
  try {
    const res = await api.action(p.id, p.kind)
    if (res.success) toast.success('Done', res.message)
    else toast.warning('Nothing changed', res.message)
    if (p.kind === 'delete' && detail.value?.id === p.id) detail.value = null
    else if (detail.value?.id === p.id) detail.value = await api.show(p.id)
    await load()
  } catch (err) {
    toast.error('Action failed', evaluationError(err))
  } finally {
    pending.value = null
  }
}

const onKey = (e: KeyboardEvent) => {
  if (e.key !== 'Escape') return
  if (detail.value) detail.value = null
  else if (sendOpen.value && !saving.value) sendOpen.value = false
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <section class="ev-page">
    <PageHeader
      title="Evaluations"
      description="Send an evaluation form to at least 3 evaluators. They fill it up in the Employee Portal and upload it back."
    >
      <AppButton v-if="canSend" :icon="Send" @click="openSend">Send Evaluation</AppButton>
    </PageHeader>

    <div v-if="errorMessage" class="alert">{{ errorMessage }}</div>

    <!-- SUMMARY -->
    <div class="ev-stats">
      <div class="ev-stat">
        <span class="ev-icon ev-icon--blue"><ClipboardList :size="18" /></span>
        <div><small>Evaluations Sent</small><strong>{{ stats?.total ?? 0 }}</strong></div>
      </div>
      <div class="ev-stat">
        <span class="ev-icon ev-icon--amber"><Clock3 :size="18" /></span>
        <div><small>In Progress</small><strong>{{ stats?.in_progress ?? 0 }}</strong></div>
      </div>
      <div class="ev-stat">
        <span class="ev-icon ev-icon--green"><CheckCircle2 :size="18" /></span>
        <div><small>Completed</small><strong>{{ stats?.completed ?? 0 }}</strong></div>
      </div>
      <div class="ev-stat">
        <span class="ev-icon ev-icon--violet"><FileText :size="18" /></span>
        <div><small>Forms Not Yet Submitted</small><strong>{{ stats?.pending_forms ?? 0 }}</strong></div>
      </div>
    </div>

    <!-- LIST -->
    <BaseDataTable
      title="Sent Evaluations"
      description="Who is being evaluated, by whom, and how many filled-up forms are back."
      :has-rows="rows.length > 0"
      :loading="loading"
      min-width="1100px"
      empty-title="No evaluations yet"
      empty-description="Click Send Evaluation to send a form from Evaluation Templates."
    >
      <template #toolbar>
        <input v-model="search" type="search" class="table-search" placeholder="Search employee, title or reference no." aria-label="Search evaluations">
        <select v-model="status" class="table-filter" aria-label="Status">
          <option value="">All Statuses</option>
          <option value="open">In Progress</option>
          <option value="completed">Completed</option>
          <option value="closed">Closed</option>
        </select>
        <AppButton variant="secondary" @click="resetFilters">Reset</AppButton>
      </template>

      <template #headers>
        <th>Evaluation</th>
        <th>Employee Evaluated</th>
        <th>Evaluators</th>
        <th>Date Sent</th>
        <th>Status</th>
        <th class="text-right">Actions</th>
      </template>

      <template #rows>
        <tr v-for="row in rows" :key="row.id" class="clickable" @click="openDetail(row)">
          <td>
            <strong>{{ row.title }}</strong>
            <small class="sub">{{ row.reference_no }}<template v-if="row.template"> · {{ row.template.title }}</template></small>
          </td>
          <td>
            <strong>{{ row.employee.name }}</strong>
            <small class="sub">{{ row.employee.emp_id }}<template v-if="row.employee.department"> · {{ row.employee.department }}</template></small>
          </td>
          <td>
            <div class="progress">
              <span class="progress-bar"><i :style="{ width: `${row.evaluators_count ? (row.submitted_count / row.evaluators_count) * 100 : 0}%` }" /></span>
              <b>{{ row.submitted_count }} of {{ row.evaluators_count }}</b>
            </div>
            <small class="sub">submitted</small>
            <small v-if="row.last_reminded_at && row.progress_status === 'in_progress'" class="sub reminded">Reminded {{ date(row.last_reminded_at) }}</small>
          </td>
          <td>{{ date(row.created_at) }}</td>
          <td><span class="pill" :class="`pill--${row.progress_status}`">{{ PROGRESS_LABEL[row.progress_status] }}</span></td>
          <td class="text-right">
            <button
              v-if="canManage && row.status === 'open' && row.submitted_count < row.evaluators_count"
              type="button"
              class="view-btn"
              title="Remind evaluators who have not submitted"
              :aria-label="`Remind evaluators of ${row.reference_no}`"
              :disabled="saving"
              @click.stop="ask(row, 'remind')"
            >
              <BellRing :size="14" />
            </button>
            <button type="button" class="view-btn" title="View evaluators and forms" :aria-label="`View ${row.reference_no}`" @click.stop="openDetail(row)">
              <Eye :size="15" />
            </button>
          </td>
        </tr>
      </template>
    </BaseDataTable>

    <div v-if="meta && meta.total" class="table-footer">
      <p>Showing <strong>{{ meta.from }}–{{ meta.to }}</strong> of <strong>{{ meta.total }}</strong> evaluations</p>
      <AppPagination v-model="page" :total-pages="meta.last_page" />
    </div>

    <ConfirmationModal
      :open="!!pending"
      :title="pending?.title ?? ''"
      :message="pending?.message"
      :confirm-text="saving ? 'Please wait…' : pending?.confirmText"
      :loading="saving"
      @confirm="confirmAction"
      @cancel="!saving && (pending = null)"
    />

    <!-- SEND EVALUATION -->
    <Teleport to="body">
      <div v-if="sendOpen" class="ev-overlay" @click.self="!saving && (sendOpen = false)">
        <section class="ev-dialog" role="dialog" aria-modal="true" aria-labelledby="send-title">
          <header class="ev-head">
            <div class="ev-head-left">
              <span class="ev-head-icon"><Send :size="18" /></span>
              <div>
                <h2 id="send-title">Send Evaluation</h2>
                <p>Evaluators are notified and fill up the form in the Employee Portal.</p>
              </div>
            </div>
            <button type="button" class="ev-close" aria-label="Close" :disabled="saving" @click="sendOpen = false"><X :size="18" /></button>
          </header>

          <div class="ev-body">
            <p v-if="!opts" class="muted">Loading…</p>
            <template v-else>
              <label class="field">
                <span>Title *</span>
                <input v-model="form.title" type="text" maxlength="255" placeholder="Defaults to the template and employee name">
              </label>

              <label class="field">
                <span>Evaluation Form *</span>
                <select v-model="form.templateId">
                  <option :value="null" disabled>Select a template</option>
                  <option v-for="t in opts.templates" :key="t.id" :value="t.id">{{ t.title }} ({{ t.category }})</option>
                </select>
                <small v-if="!opts.templates.length" class="warn">No active template yet. Upload one in Evaluation Templates.</small>
              </label>

              <div class="grid2">
                <label class="field">
                  <span>Company *</span>
                  <select v-model="form.companyId">
                    <option :value="null" disabled>Select a company</option>
                    <option v-for="c in opts.companies" :key="c.id" :value="c.id">{{ c.name }}</option>
                  </select>
                </label>
                <label class="field">
                  <span>Department *</span>
                  <select v-model="form.departmentId" :disabled="!form.companyId">
                    <option :value="null" disabled>{{ form.companyId ? 'Select a department' : 'Select a company first' }}</option>
                    <option v-for="d in companyDepartments" :key="d.id" :value="d.id">{{ d.name }}</option>
                  </select>
                </label>
              </div>

              <label class="field">
                <span>Employee to Evaluate *</span>
                <select v-model="form.employeeId" :disabled="!form.departmentId">
                  <option :value="null" disabled>{{ form.departmentId ? 'Select an employee' : 'Select a department first' }}</option>
                  <option v-for="e in departmentEmployees" :key="e.id" :value="e.id">{{ e.name }} · {{ e.emp_id }}</option>
                </select>
                <small v-if="form.departmentId && !departmentEmployees.length" class="warn">No active employee in this department.</small>
              </label>

              <div class="field">
                <div class="evaluator-head">
                  <span>Evaluators * <em>(at least {{ minEvaluators }})</em></span>
                  <b :class="{ ok: form.evaluatorIds.length >= minEvaluators }">{{ form.evaluatorIds.length }} selected</b>
                </div>
                <div class="evaluator-tools">
                  <label class="mini-search">
                    <Search :size="14" />
                    <input v-model="evaluatorSearch" type="search" placeholder="Search name, ID or department" aria-label="Search evaluators">
                  </label>
                  <label class="check-all">
                    <input type="checkbox" :checked="allShownSelected" :disabled="!evaluatorChoices.length" @change="toggleAllShown">
                    Select all shown
                  </label>
                  <label class="check-all">
                    <input v-model="otherDepartments" type="checkbox" :disabled="!form.departmentId">
                    Include other departments
                  </label>
                </div>
                <div class="evaluator-list" role="group" aria-label="Evaluators">
                  <label v-for="e in evaluatorChoices" :key="e.id" class="evaluator" :class="{ on: form.evaluatorIds.includes(e.id) }">
                    <input type="checkbox" :checked="form.evaluatorIds.includes(e.id)" @change="toggleEvaluator(e.id)">
                    <span><strong>{{ e.name }}</strong><small>{{ e.emp_id }}{{ e.department ? ` · ${e.department}` : '' }}</small></span>
                  </label>
                  <p v-if="!form.departmentId" class="muted">Select a department first.</p>
                  <p v-else-if="!evaluatorChoices.length" class="muted">No employee to choose. Tick “Include other departments” to pick from the whole company.</p>
                </div>
              </div>

              <label class="field">
                <span>Instructions (optional)</span>
                <textarea v-model="form.instructions" rows="3" maxlength="2000" placeholder="e.g. Rate honestly. Upload the filled-up form as PDF or a photo." />
              </label>
            </template>
          </div>

          <footer class="ev-foot">
            <small v-if="opts && form.evaluatorIds.length < minEvaluators" class="muted">Choose {{ minEvaluators - form.evaluatorIds.length }} more evaluator(s).</small>
            <AppButton variant="secondary" :disabled="saving" @click="sendOpen = false">Cancel</AppButton>
            <AppButton :icon="Send" :disabled="!canSubmitForm" @click="sendEvaluation">
              {{ saving ? 'Sending…' : `Send to ${form.evaluatorIds.length} evaluator(s)` }}
            </AppButton>
          </footer>
        </section>
      </div>
    </Teleport>

    <!-- DETAILS -->
    <Teleport to="body">
      <div v-if="detail" class="ev-overlay" @click.self="detail = null">
        <section class="ev-dialog wide" role="dialog" aria-modal="true" aria-labelledby="detail-title">
          <header class="ev-head">
            <div class="ev-head-left">
              <span class="ev-head-icon"><Users :size="18" /></span>
              <div>
                <h2 id="detail-title">{{ detail.title }}</h2>
                <p>{{ detail.reference_no }} · {{ detail.employee.name }} · {{ detail.submitted_count }} of {{ detail.evaluators_count }} submitted</p>
              </div>
            </div>
            <button type="button" class="ev-close" aria-label="Close" @click="detail = null"><X :size="18" /></button>
          </header>

          <div class="ev-body">
            <dl class="facts">
              <div><dt>Form</dt><dd>{{ detail.template?.title ?? 'Template deleted' }}</dd></div>
              <div><dt>Date sent</dt><dd>{{ date(detail.created_at) }}</dd></div>
              <div><dt>Status</dt><dd><span class="pill" :class="`pill--${detail.progress_status}`">{{ PROGRESS_LABEL[detail.progress_status] }}</span></dd></div>
              <div><dt>Sent by</dt><dd>{{ detail.created_by ?? '—' }}</dd></div>
              <div v-if="detail.instructions" class="full"><dt>Instructions</dt><dd class="pre">{{ detail.instructions }}</dd></div>
            </dl>

            <div class="eval-table">
              <div v-for="e in detail.evaluators" :key="e.id" class="eval-row">
                <div class="who">
                  <strong>{{ e.employee.name }}</strong>
                  <small>{{ e.employee.emp_id }}{{ e.employee.department ? ` · ${e.employee.department}` : '' }}</small>
                  <small v-if="e.remarks" class="remarks">“{{ e.remarks }}”</small>
                </div>
                <div class="when">
                  <span class="pill" :class="e.status === 'submitted' ? 'pill--completed' : 'pill--in_progress'">{{ e.status === 'submitted' ? 'Submitted' : 'Pending' }}</span>
                  <small v-if="e.submitted_at">Submitted {{ date(e.submitted_at) }}</small>
                  <small v-else-if="e.reminded_at">Reminded {{ date(e.reminded_at) }}</small>
                </div>
                <button v-if="e.file" type="button" class="action-btn" @click="download(e.id, e.file.name)">
                  <Download :size="14" /> {{ e.file.name }}
                </button>
                <span v-else class="muted small">No form yet</span>
              </div>
            </div>
          </div>

          <footer class="ev-foot">
            <AppButton v-if="canDelete" variant="danger" :icon="Trash2" :disabled="saving" @click="ask(detail, 'delete')">Delete</AppButton>
            <span class="spacer" />
            <AppButton v-if="canManage && detail.status === 'open' && detail.submitted_count < detail.evaluators_count" variant="secondary" :icon="BellRing" :disabled="saving" @click="ask(detail, 'remind')">Remind</AppButton>
            <AppButton v-if="canManage && detail.status === 'open'" variant="secondary" :icon="Lock" :disabled="saving" @click="ask(detail, 'close')">Close</AppButton>
            <AppButton v-else-if="canManage" variant="secondary" :icon="LockOpen" :disabled="saving" @click="ask(detail, 'reopen')">Reopen</AppButton>
          </footer>
        </section>
      </div>
    </Teleport>

    <div v-if="detailLoading" class="ev-loading" role="status">Opening…</div>
  </section>
</template>

<style scoped>
.ev-page { width: 100%; min-width: 0; }
.alert { margin-bottom: 12px; padding: 11px 14px; border-radius: 8px; background: rgb(248 113 113 / 10%); color: #f87171; font-size: 12px; }

.ev-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 16px; }
.ev-stat { display: flex; align-items: center; gap: 14px; padding: 18px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); }
.ev-stat small { display: block; color: var(--text-secondary); font-size: 11px; }
.ev-stat strong { display: block; margin-top: 4px; color: var(--text-primary); font-size: 20px; }
.ev-icon { display: grid; width: 40px; height: 40px; flex-shrink: 0; place-items: center; border-radius: 10px; }
.ev-icon--blue { background: rgb(36 107 253 / 14%); color: #3b82f6; }
.ev-icon--violet { background: rgb(139 92 246 / 14%); color: #a78bfa; }
.ev-icon--amber { background: rgb(245 158 11 / 14%); color: #f59e0b; }
.ev-icon--green { background: rgb(34 197 94 / 14%); color: #22c55e; }

.clickable { cursor: pointer; }
.sub { display: block; margin-top: 3px; color: var(--text-muted); font-size: 11px; }
.sub.reminded { color: #fbbf24; }
.sub.overdue, .overdue { color: #f87171; font-weight: 600; }
.progress { display: flex; align-items: center; gap: 8px; }
.progress b { color: var(--text-primary); font-size: 12px; white-space: nowrap; }
.progress-bar { width: 90px; height: 6px; overflow: hidden; border-radius: 999px; background: var(--bg-card-soft); }
.progress-bar i { display: block; height: 100%; border-radius: inherit; background: #22c55e; }

.pill { display: inline-flex; padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.pill--in_progress { background: rgb(251 146 60 / 12%); color: #fb923c; }
.pill--completed { background: rgb(34 197 94 / 11%); color: #22c55e; }
.pill--closed { background: rgb(148 163 184 / 14%); color: #94a3b8; }

.view-btn { display: inline-grid; width: 30px; height: 30px; place-items: center; border: 1px solid var(--border); border-radius: 7px; background: transparent; color: var(--text-secondary); cursor: pointer; }
.view-btn:hover:not(:disabled) { color: var(--primary); border-color: var(--primary); }
.view-btn:disabled { opacity: .35; cursor: not-allowed; }
.view-btn + .view-btn { margin-left: 6px; }

.table-footer { display: flex; align-items: center; justify-content: space-between; gap: 15px; padding: 15px 3px; }
.table-footer p { margin: 0; color: var(--text-muted); font-size: 12px; }
.table-footer strong { color: var(--text-primary); }

.muted { margin: 0; color: var(--text-muted); font-size: 12px; }
.small { font-size: 11px; }
.ev-loading { position: fixed; right: 20px; bottom: 20px; z-index: 1001; padding: 9px 14px; border-radius: 8px; background: var(--bg-card); border: 1px solid var(--border); color: var(--text-secondary); font-size: 12px; }

@media (max-width: 1100px) { .ev-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 640px) { .ev-stats { grid-template-columns: 1fr; } .table-footer { align-items: flex-start; flex-direction: column; } }
</style>

<style>
/* Dialogs are teleported to <body>, so these are not scoped. */
.ev-overlay { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 20px; background: rgba(0, 0, 0, .65); backdrop-filter: blur(3px); }
.ev-dialog { display: flex; width: 100%; max-width: 680px; max-height: calc(100vh - 40px); flex-direction: column; overflow: hidden; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-card); color: var(--text-primary); }
.ev-dialog.wide { max-width: 820px; }
.ev-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 20px; border-bottom: 1px solid var(--border-soft); }
.ev-head-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
.ev-head-icon { display: grid; width: 38px; height: 38px; flex-shrink: 0; place-items: center; border-radius: 10px; background: var(--primary-soft); color: var(--primary); }
.ev-head h2 { margin: 0; font-size: 16px; }
.ev-head p { margin: 3px 0 0; color: var(--text-muted); font-size: 12px; }
.ev-close { display: grid; width: 34px; height: 34px; place-items: center; border: 1px solid var(--border); border-radius: 8px; background: transparent; color: var(--text-secondary); cursor: pointer; }
.ev-body { display: flex; flex-direction: column; gap: 14px; padding: 18px 20px; overflow-y: auto; }
.ev-foot { display: flex; align-items: center; justify-content: flex-end; gap: 10px; padding: 14px 20px; border-top: 1px solid var(--border-soft); }
.ev-foot .muted { margin-right: auto; }
.ev-foot .spacer { flex: 1; }

.ev-dialog .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.ev-dialog .field { display: flex; flex-direction: column; gap: 6px; }
.ev-dialog .field > span, .ev-dialog .evaluator-head > span { color: var(--text-secondary); font-size: 12px; font-weight: 600; }
.ev-dialog .field em { color: var(--text-muted); font-style: normal; font-weight: 500; }
.ev-dialog .field select:disabled { opacity: .55; }
.ev-dialog .field select, .ev-dialog .field input, .ev-dialog .field textarea { box-sizing: border-box; width: 100%; padding: 9px 11px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); color: var(--text-primary); font: inherit; font-size: 12.5px; }
.ev-dialog .field textarea { resize: vertical; }
.ev-dialog .warn { color: #f59e0b; font-size: 11px; }
.ev-dialog .evaluator-head { display: flex; align-items: center; justify-content: space-between; }
.ev-dialog .evaluator-head b { color: #f59e0b; font-size: 12px; }
.ev-dialog .evaluator-head b.ok { color: #22c55e; }
.ev-dialog .evaluator-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.ev-dialog .mini-search { display: flex; flex: 1; align-items: center; gap: 7px; height: 36px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); color: var(--text-muted); }
.ev-dialog .mini-search input { width: 100%; border: 0; outline: 0; background: transparent; color: var(--text-primary); font: inherit; font-size: 12px; }
.ev-dialog .check-all { display: inline-flex; align-items: center; gap: 6px; color: var(--text-secondary); font-size: 12px; white-space: nowrap; cursor: pointer; }
.ev-dialog .evaluator-list { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; max-height: 260px; padding: 2px; overflow-y: auto; }
.ev-dialog .evaluator { display: flex; align-items: center; gap: 9px; padding: 8px 10px; border: 1px solid var(--border); border-radius: 9px; background: var(--bg-card-soft); cursor: pointer; }
.ev-dialog .evaluator.on { border-color: var(--primary); background: var(--primary-soft); }
.ev-dialog .evaluator span { display: grid; min-width: 0; }
.ev-dialog .evaluator strong { overflow: hidden; color: var(--text-primary); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.ev-dialog .evaluator small { overflow: hidden; color: var(--text-muted); font-size: 10.5px; text-overflow: ellipsis; white-space: nowrap; }
.ev-dialog .evaluator input, .ev-dialog .check-all input { width: 15px; height: 15px; accent-color: var(--primary); }

.ev-dialog .facts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0; }
.ev-dialog .facts .full { grid-column: 1 / -1; }
.ev-dialog .facts dt { color: var(--text-muted); font-size: 10.5px; }
.ev-dialog .facts dd { margin: 4px 0 0; color: var(--text-primary); font-size: 12.5px; }
.ev-dialog .facts .pre { white-space: pre-wrap; }
.ev-dialog .eval-table { display: grid; border: 1px solid var(--border); border-radius: 10px; }
.ev-dialog .eval-row { display: grid; grid-template-columns: minmax(0, 1.4fr) 150px minmax(0, 1fr); align-items: center; gap: 12px; padding: 10px 12px; }
.ev-dialog .eval-row + .eval-row { border-top: 1px solid var(--border-soft); }
.ev-dialog .who, .ev-dialog .when { display: grid; gap: 3px; min-width: 0; }
.ev-dialog .who strong { font-size: 12.5px; }
.ev-dialog .who small, .ev-dialog .when small { color: var(--text-muted); font-size: 11px; }
.ev-dialog .who .remarks { font-style: italic; }
.ev-dialog .when .pill { width: fit-content; }
.ev-dialog .action-btn { display: inline-flex; overflow: hidden; align-items: center; gap: 6px; max-width: 100%; justify-self: end; padding: 6px 10px; border: 1px solid var(--border); border-radius: 7px; background: var(--bg-card-soft); color: var(--text-primary); font: inherit; font-size: 11.5px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.ev-dialog .action-btn:hover { border-color: var(--primary); color: var(--primary); }
.ev-dialog .muted.small { justify-self: end; }
.ev-dialog .pill { display: inline-flex; padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 600; }
.ev-dialog .pill--in_progress { background: rgb(251 146 60 / 12%); color: #fb923c; }
.ev-dialog .pill--completed { background: rgb(34 197 94 / 11%); color: #22c55e; }
.ev-dialog .pill--closed { background: rgb(148 163 184 / 14%); color: #94a3b8; }
.ev-dialog .overdue { color: #f87171; font-weight: 600; }
.ev-dialog .muted { margin: 0; color: var(--text-muted); font-size: 12px; }

@media (max-width: 700px) {
  .ev-dialog .grid2, .ev-dialog .evaluator-list { grid-template-columns: 1fr; }
  .ev-dialog .facts { grid-template-columns: 1fr 1fr; }
  .ev-dialog .eval-row { grid-template-columns: 1fr; }
  .ev-dialog .action-btn, .ev-dialog .muted.small { justify-self: start; }
}
</style>
