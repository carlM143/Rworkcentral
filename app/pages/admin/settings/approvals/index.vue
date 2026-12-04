<script setup lang="ts">
import {
  ArrowLeft,
  Building,
  Copy,
  Info,
  Layers,
  Plus,
  Route,
  Save,
  TriangleAlert,
} from 'lucide-vue-next'
import AppSwitch from '~/components/shared/AppSwitch.vue'
import ApprovalDepartmentList from '~/components/admin/settings/approval-workflow/ApprovalDepartmentList.vue'
import ApprovalLevelEditor from '~/components/admin/settings/approval-workflow/ApprovalLevelEditor.vue'
import ApprovalRoutePreview from '~/components/admin/settings/approval-workflow/ApprovalRoutePreview.vue'
import {
  APPROVAL_REQUEST_TYPES,
  MAX_APPROVAL_LEVELS,
  approvalWorkflowError,
  isFlowConfigured,
  newApprovalLevel,
  useApprovalWorkflowSettings,
} from '~/composables/admin/settings/useApprovalWorkflowSettings'
import type {
  ApprovalCompanyOption,
  ApprovalDepartmentOption,
  ApprovalPositionOption,
  ApprovalRequestType,
  DepartmentApprovalWorkflow,
} from '~/types/settings/approvalWorkflow'

definePageMeta({ layout: 'admin' })

const router = useRouter()
const api = useApprovalWorkflowSettings()
const { success, error: toastError } = useToast()

/* =====================================================
   COMPANY → DEPARTMENT (real data, read-only)
===================================================== */

const companies = ref<ApprovalCompanyOption[]>([])
const companyId = ref<number | null>(null)
const departments = ref<ApprovalDepartmentOption[]>([])
const departmentId = ref<number | null>(null)
const loadingDepartments = ref(false)
const loadError = ref('')

// Positions per department, loaded when a level needs them
const positions = reactive<Record<number, ApprovalPositionOption[] | undefined>>({})

const ensurePositions = async (deptId: number) => {
  if (!companyId.value || positions[deptId]) return
  try {
    positions[deptId] = await api.loadPositions(companyId.value, deptId)
  } catch {
    positions[deptId] = []
  }
}

const company = computed(() => companies.value.find(c => c.id === companyId.value) ?? null)
const department = computed(() => departments.value.find(d => d.id === departmentId.value) ?? null)

onMounted(async () => {
  try {
    companies.value = await api.loadCompanies()
    companyId.value = companies.value[0]?.id ?? null
  } catch {
    loadError.value = 'Unable to load companies.'
  }
})

/* =====================================================
   WORKFLOW + unsaved changes
===================================================== */

const workflow = ref<DepartmentApprovalWorkflow | null>(null)
const snapshot = ref('')
const loadingWorkflow = ref(false)
const saving = ref(false)
const activeType = ref<ApprovalRequestType>('leave')

const isDirty = computed(() => !!workflow.value && JSON.stringify(workflow.value) !== snapshot.value)

const { confirm } = useConfirm()

const confirmLeave = async () => !isDirty.value || await confirm({
  title: 'Discard unsaved changes?',
  message: `Your changes for ${department.value?.department_name ?? 'this department'} have not been saved.`,
  confirmText: 'Discard',
  cancelText: 'Keep editing',
  variant: 'warning',
})

const loadWorkflow = async () => {
  workflow.value = null
  if (!companyId.value || !departmentId.value) return
  loadingWorkflow.value = true
  try {
    const data = await api.load(companyId.value, departmentId.value)
    workflow.value = data
    snapshot.value = JSON.stringify(data)
    void ensurePositions(departmentId.value)
    // Positions of other departments used by saved levels
    data.flows.forEach(f => f.levels.forEach(l => { if (l.department_id) void ensurePositions(l.department_id) }))
  } catch (err) {
    loadError.value = approvalWorkflowError(err, 'Unable to load the approval workflow.')
  } finally {
    loadingWorkflow.value = false
  }
}

// Switching company or department asks first when there are unsaved changes
const onCompanyChange = async (event: Event) => {
  const select = event.target as HTMLSelectElement
  const id = Number(select.value) || null
  if (id === companyId.value) return
  select.value = String(companyId.value ?? '') // keep the current company shown until confirmed
  if (await confirmLeave()) companyId.value = id
}

const selectDepartment = async (id: number | null) => {
  if (id === departmentId.value || !(await confirmLeave())) return
  departmentId.value = id
}

watch(companyId, async (id) => {
  departments.value = []
  departmentId.value = null
  Object.keys(positions).forEach(k => delete positions[Number(k)])
  if (!id) return
  loadingDepartments.value = true
  try {
    void api.loadSummary(id)
    departments.value = await api.loadDepartments(id)
    departmentId.value = departments.value[0]?.id ?? null
  } catch {
    loadError.value = 'Unable to load departments.'
  } finally {
    loadingDepartments.value = false
  }
})

watch(departmentId, () => void loadWorkflow())

onBeforeRouteLeave(() => confirmLeave())

const configured = computed<Record<number, number>>(() =>
  Object.fromEntries(departments.value.map(d => [d.id, companyId.value ? api.configuredCount(companyId.value, d.id) : 0])),
)

/* =====================================================
   FLOW EDITING
===================================================== */

const flow = computed(() => workflow.value?.flows.find(f => f.type === activeType.value) ?? null)
const meta = computed(() => APPROVAL_REQUEST_TYPES.find(t => t.type === activeType.value)!)

const addLevel = () => {
  if (!flow.value || flow.value.levels.length >= MAX_APPROVAL_LEVELS) return
  flow.value.levels.push(newApprovalLevel(departmentId.value))
}

// Ask only when the level already has positions (an empty level is removed right away)
const removeLevel = async (index: number) => {
  const level = flow.value?.levels[index]
  if (!level) return
  if (level.position_ids.length) {
    const later = (flow.value?.levels.length ?? 0) > index + 1
    const ok = await confirm({
      title: `Remove Level ${index + 1}?`,
      message: `Its ${level.position_ids.length} approver position(s) for ${meta.value.label} will be removed.`
        + (later ? '\nThe levels after it move up one step.' : ''),
      confirmText: 'Remove level',
      variant: 'danger',
    })
    if (!ok) return
  }
  // Find it again: the list may have changed while the modal was open
  const at = flow.value?.levels.findIndex(l => l.id === level.id) ?? -1
  if (at >= 0) flow.value?.levels.splice(at, 1)
}

const flowError = (type: ApprovalRequestType) => {
  const f = workflow.value?.flows.find(x => x.type === type)
  if (!f || !f.requires_approval) return ''
  if (f.levels.some(l => !l.position_ids.length)) return 'A level has no positions selected.'
  if (!f.levels.length && !f.hr_final) return 'Add a level or turn on HR final approval.'
  return ''
}

const flowState = (type: ApprovalRequestType) => {
  const f = workflow.value?.flows.find(x => x.type === type)
  if (!f) return 'none'
  if (flowError(type)) return 'error'
  return isFlowConfigured(f) ? 'done' : 'hr'
}

// Copy the current chain to every other request type
const applyToAll = async () => {
  if (!workflow.value || !flow.value) return
  const ok = await confirm({
    title: 'Use this chain for all request types?',
    message: `The ${meta.value.label} approvers will replace the approvers of every other request type in ${department.value?.department_name}.`,
    confirmText: 'Apply to all',
  })
  if (!ok || !workflow.value || !flow.value) return
  const source = JSON.parse(JSON.stringify(flow.value))
  workflow.value.flows = workflow.value.flows.map(f => ({
    ...JSON.parse(JSON.stringify(source)),
    type: f.type,
  }))
}


/* Copy the whole setup from another department of the same company */
const copyFromId = ref<number | null>(null)

const copyFrom = async () => {
  if (!workflow.value || !companyId.value || !copyFromId.value) return

  const sourceName =
    departments.value.find(d => d.id === copyFromId.value)?.department_name
    ?? 'the department'

  const sourceId = copyFromId.value

  const ok = await confirm({
    title: `Copy setup from ${sourceName}?`,
    message: `All request types of ${department.value?.department_name} will use the approvers of ${sourceName}.\nThe current setup is replaced (you can still Discard before saving).`,
    confirmText: 'Copy setup',
    variant: 'warning',
  })

  if (!ok || !workflow.value || !companyId.value) return

  try {
    const source = await api.load(companyId.value, sourceId)

    // Create new approval level IDs so the copied setup
    // belongs to this department's own workflow.
    workflow.value.flows = source.flows.map(f => ({
      ...f,
      levels: f.levels.map(l => ({
        ...newApprovalLevel(l.department_id),
        position_ids: [...l.position_ids],
        rule: l.rule,
      })),
    }))

    // Load positions for the copied approval levels.
    workflow.value.flows.forEach(f => {
      f.levels.forEach(l => {
        if (l.department_id) {
          void ensurePositions(l.department_id)
        }
      })
    })

    copyFromId.value = null

    success(
      'Setup copied',
      'Review it, then click Save Changes.',
    )
  } catch (err) {
    toastError(
      'Unable to copy',
      approvalWorkflowError(err, 'Unable to load that department.'),
    )
  }
}


const hasErrors = computed(() => APPROVAL_REQUEST_TYPES.some(t => !!flowError(t.type)))

const save = async () => {
  if (!workflow.value) return
  if (hasErrors.value) {
    const first = APPROVAL_REQUEST_TYPES.find(t => flowError(t.type))
    if (first) activeType.value = first.type
    toastError('Check the highlighted request types', 'Some approval chains are incomplete.')
    return
  }
  saving.value = true
  try {
    const { data, message } = await api.save(workflow.value)
    workflow.value = data
    snapshot.value = JSON.stringify(data)
    success('Approval workflow saved', message)
  } catch (err) {
    toastError('Unable to save', approvalWorkflowError(err, 'Unable to save the approval workflow.'))
  } finally {
    saving.value = false
  }
}

const discard = async () => {
  const ok = await confirm({
    title: 'Discard your changes?',
    message: `${department.value?.department_name ?? 'This department'} goes back to its last saved setup.`,
    confirmText: 'Discard',
    cancelText: 'Keep editing',
    variant: 'warning',
  })
  if (ok) workflow.value = JSON.parse(snapshot.value)
}
</script>

<template>
  <section class="settings-detail-page">
    <button type="button" class="back-link" @click="router.push('/admin/settings')">
      <ArrowLeft :size="14" /> Back to Settings
    </button>

    <PageHeader
      title="Approval Workflow"
      description="Choose a company and department, then set which positions approve each request type."
    >
      <AppButton :icon="Save" :disabled="!workflow || saving || !isDirty" @click="save">
        {{ saving ? 'Saving...' : 'Save Changes' }}
      </AppButton>
    </PageHeader>

    <p class="mock-bar" role="note">
      <Info :size="15" />
      <span>New requests follow the saved workflow: each level approves in the <strong>Approval Center</strong>, then HR gives the final approval. Requests already filed keep their approvers.</span>
    </p>

    <p v-if="isDirty" class="dirty-bar" role="status">
      <TriangleAlert :size="15" /> You have unsaved changes for {{ department?.department_name }}.
      <button type="button" class="back-link" style="margin: 0 0 0 auto;" @click="discard">Discard</button>
    </p>

    <p v-if="loadError" class="dirty-bar" role="alert">{{ loadError }}</p>

    <!-- STEP 1: COMPANY -->
    <section class="panel company-bar">
      <span class="panel-icon"><Building :size="17" /></span>
      <div class="company-text">
        <strong>Company</strong>
        <small>Each company has its own departments and approvers.</small>
      </div>
      <select
        class="company-select"
        :value="companyId ?? ''"
        aria-label="Company"
        @change="onCompanyChange"
      >
        <option v-if="!companies.length" value="">Loading companies…</option>
        <option v-for="c in companies" :key="c.id" :value="c.id">{{ c.company_name }}</option>
      </select>
    </section>

    <div class="wf-grid">
      <!-- STEP 2: DEPARTMENT -->
      <ApprovalDepartmentList
        :model-value="departmentId"
        :departments="departments"
        :loading="loadingDepartments"
        :configured="configured"
        :total-types="APPROVAL_REQUEST_TYPES.length"
        @update:model-value="selectDepartment"
      />

      <!-- STEP 3: APPROVERS -->
      <section class="panel editor">
        <div v-if="!departmentId" class="empty">Select a department.</div>
                <div v-else-if="loadingWorkflow" class="empty">Loading…</div>
        <div v-else-if="!workflow" class="empty">
          Unable to load this department’s workflow. Check the message above, then select the department again.
        </div>

        <template v-else>
          <header class="panel-header">
            <span class="panel-icon"><Layers :size="17" /></span>
            <div>
              <h2>{{ department?.department_name }} approvers</h2>
              <p>For requests filed by employees of this department. Up to {{ MAX_APPROVAL_LEVELS }} levels.</p>
            </div>
          </header>

          <!-- Request types -->
          <nav class="type-tabs" aria-label="Request types">
            <button
              v-for="t in APPROVAL_REQUEST_TYPES"
              :key="t.type"
              type="button"
              class="type-tab"
              :class="{ active: activeType === t.type }"
              :aria-current="activeType === t.type"
              @click="activeType = t.type"
            >
              <span class="dot" :class="flowState(t.type)" aria-hidden="true" />
              {{ t.label }}
            </button>
          </nav>

          <div v-if="flow" class="flow-body">
            <div class="flow-title">
              <div>
                <h3>{{ meta.label }}</h3>
                <p>{{ meta.description }}</p>
              </div>
              <AppSwitch
                :id="`req-${flow.type}`"
                v-model="flow.requires_approval"
                label="Requires approval"
              />
            </div>

            <template v-if="flow.requires_approval">
              <ol class="levels">
                <ApprovalLevelEditor
                  v-for="(level, index) in flow.levels"
                  :key="level.id"
                  :model-value="level"
                  @update:model-value="value => { flow!.levels[index] = value }"
                  :index="index"
                  :departments="departments"
                  :positions="positions"
                  :own-department-id="departmentId"
                  @remove="removeLevel(index)"
                  @need-positions="ensurePositions"
                />
              </ol>

              <button
                v-if="flow.levels.length < MAX_APPROVAL_LEVELS"
                type="button"
                class="ghost-btn"
                @click="addLevel"
              >
                <Plus :size="14" /> Add approval level
              </button>

              <div class="hr-final">
                <AppSwitch
                  :id="`hr-${flow.type}`"
                  v-model="flow.hr_final"
                  label="HR final approval"
                  description="After the levels above, users with the Approve permission for this request type give the final approval."
                />
              </div>

              <p v-if="flowError(flow.type)" class="field-error">{{ flowError(flow.type) }}</p>
            </template>

            <div class="flow-tools">
              <button type="button" class="ghost-btn" @click="applyToAll">
                <Copy :size="14" /> Use this chain for all request types
              </button>
              <div class="copy-from">
                <select v-model="copyFromId" aria-label="Copy from department">
                  <option :value="null">Copy setup from department…</option>
                  <option v-for="d in departments.filter(x => x.id !== departmentId)" :key="d.id" :value="d.id">
                    {{ d.department_name }}
                  </option>
                </select>
                <button type="button" class="ghost-btn" :disabled="!copyFromId" @click="copyFrom">Copy</button>
              </div>
            </div>
          </div>
        </template>
      </section>

      <!-- PREVIEW -->
      <aside class="side">
        <section class="panel">
          <header class="panel-header">
            <span class="panel-icon"><Route :size="17" /></span>
            <div>
              <h2>Routing Preview</h2>
              <p>Where the request goes after it is filed.</p>
            </div>
          </header>
          <div class="preview-body">
            <ApprovalRoutePreview
              v-if="flow && department && company"
              :flow="flow"
              :meta="meta"
              :company-name="company.company_name"
              :department-name="department.department_name"
              :departments="departments"
              :positions="positions"
            />
            <p v-else class="muted">Select a department to see the route.</p>
          </div>
        </section>

        <section class="panel">
          <header class="panel-header">
            <span class="panel-icon"><Info :size="17" /></span>
            <div>
              <h2>How it works</h2>
              <p>What happens after an employee files a request.</p>
            </div>
          </header>
          <ul class="fit-list">
            <li><strong>Level by level:</strong> Level 1 approves first in the Approval Center; then Level 2, then Level 3.</li>
            <li><strong>Any one / All:</strong> with "Any one of them", the first approval completes the level; with "All of them", everyone in the level must approve.</li>
            <li><strong>By position:</strong> the approvers are whoever holds the position when the request is filed, so it keeps working when people change jobs.</li>
            <li><strong>Rejection:</strong> a rejection at any level rejects the request.</li>
            <li><strong>HR final approval:</strong> after the levels, HR approves in the Approval Center as usual.</li>
            <li><strong>Approver access:</strong> approvers need View and Approve (or Edit) for that request type in Roles &amp; Permissions.</li>
            <li><strong>Not set up:</strong> departments without a saved workflow use Departments › Request Approvers.</li>
          </ul>
        </section>
      </aside>
    </div>
  </section>
</template>

<style scoped src="../../../../assets/css/settings-form.css"></style>

<style scoped>
.mock-bar { display: flex; align-items: flex-start; gap: 8px; margin: 0 0 12px; padding: 10px 14px; border: 1px dashed var(--primary); border-radius: 10px; background: var(--primary-soft); color: var(--text-secondary); font-size: 12px; }
.mock-bar strong { color: var(--text-primary); }

.company-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 14px; padding: 14px 18px; }
.company-text { min-width: 0; flex: 1; }
.company-text strong { display: block; color: var(--text-primary); font-size: 14px; }
.company-text small { color: var(--text-muted); font-size: 12px; }
.company-select { min-width: 260px; min-height: 40px; padding: 0 12px; border: 1px solid var(--border); border-radius: 9px; background: var(--bg-card-soft); color: var(--text-primary); font-family: inherit; font-size: 13px; font-weight: 600; }

.wf-grid { display: grid; grid-template-columns: 280px minmax(0, 1fr) 320px; gap: 14px; align-items: start; }
.editor { min-width: 0; }
.empty { display: grid; min-height: 260px; place-items: center; color: var(--text-muted); font-size: 13px; }

.type-tabs { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px 18px; border-bottom: 1px solid var(--border-soft); }
.type-tab { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border: 1px solid var(--border); border-radius: 999px; background: transparent; color: var(--text-secondary); font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.type-tab.active { border-color: var(--primary); background: var(--primary-soft); color: var(--text-primary); }
.type-tab:focus-visible, .ghost-btn:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--text-muted); }
.dot.done { background: var(--green); }
.dot.hr { background: var(--orange); }
.dot.error { background: var(--red); }

.flow-body { display: grid; gap: 12px; padding: 16px 18px 18px; }
.flow-title { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px; }
.flow-title h3 { margin: 0; color: var(--text-primary); font-size: 15px; }
.flow-title p { margin: 3px 0 0; color: var(--text-muted); font-size: 12px; }

.levels { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.hr-final { padding: 12px 14px; border: 1px solid var(--border-soft); border-radius: 10px; background: var(--bg-card-soft); }
.field-error { margin: 0; color: var(--red); font-size: 12px; }

.flow-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-top: 12px; border-top: 1px solid var(--border-soft); }
.copy-from { display: flex; gap: 6px; }
.copy-from select { min-height: 38px; padding: 0 10px; border: 1px solid var(--border); border-radius: 9px; background: var(--bg-card-soft); color: var(--text-primary); font-family: inherit; font-size: 12px; }

.ghost-btn { display: inline-flex; width: fit-content; align-items: center; gap: 6px; height: 38px; padding: 0 12px; border: 1px solid var(--border); border-radius: 9px; background: transparent; color: var(--text-primary); font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.ghost-btn:disabled { cursor: not-allowed; opacity: .5; }

.side { display: grid; gap: 14px; }
.muted { margin: 0; color: var(--text-muted); font-size: 12px; }
.fit-list { display: grid; gap: 10px; margin: 0; padding: 14px 18px 18px 34px; color: var(--text-secondary); font-size: 12px; line-height: 1.5; }
.fit-list strong { color: var(--text-primary); }

@media (max-width: 1280px) {
  .wf-grid { grid-template-columns: 260px minmax(0, 1fr); }
  .side { grid-column: 1 / -1; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
}

@media (max-width: 860px) {
  .wf-grid { grid-template-columns: 1fr; }
  .company-select { width: 100%; min-width: 0; }
}
</style>
