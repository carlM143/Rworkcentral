<!-- Employee Portal › Evaluations: forms HR sent to fill up (download, fill up, upload). -->
<script setup lang="ts">
import { BellRing, CheckCircle2, ClipboardList, Clock3, Download, FileUp, UploadCloud, X } from 'lucide-vue-next'
import EmployeeRequestTable from '~/components/shared-table/employee-table/EmployeeRequestTable.vue'
import { evaluationError } from '~/composables/admin/performance/useEvaluationRequests'
import { useMyEvaluations } from '~/composables/employee/useMyEvaluations'
import type { MyEvaluation } from '~/types/performance/evaluation'

useHead({ title: 'Evaluations | Employee Portal — RWorkCentral' })

const api = useMyEvaluations()
const toast = useToast()
const { loading, submitting } = api

const items = ref<MyEvaluation[]>([])
const totals = ref({ total: 0, pending: 0, submitted: 0 })
const errorMessage = ref('')

const load = async () => {
  errorMessage.value = ''
  try {
    const data = await api.list()
    items.value = data.evaluations
    totals.value = data.totals
  } catch (err) {
    errorMessage.value = evaluationError(err, 'Unable to load your evaluations.')
  }
}
onMounted(load)

const date = (v?: string | null) =>
  v ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(v.length <= 10 ? `${v}T00:00:00` : v)) : '—'

const statusOf = (e: MyEvaluation) =>
  e.status === 'submitted' ? { label: 'Submitted', tone: 'green' }
    : !e.can_submit ? { label: 'Closed', tone: 'neutral' }
      : { label: 'To fill up', tone: 'orange' }

const columns = [
  { key: 'title', label: 'Evaluation' },
  { key: 'employee', label: 'Employee to Evaluate' },
  { key: 'sent', label: 'Date Sent', hideOnMobile: true },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Action', hideOnMobile: true },
]

const rows = computed(() => items.value.map(item => ({ id: item.id, item })))
const itemOf = (row: Record<string, unknown>) => row.item as MyEvaluation

// =====================================================
// FILL UP
// =====================================================

const selected = ref<MyEvaluation | null>(null)
const file = ref<File | null>(null)
const remarks = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
const downloading = ref(false)

const open = (item: MyEvaluation) => {
  selected.value = item
  file.value = null
  remarks.value = item.remarks ?? ''
}

const close = () => {
  if (submitting.value) return
  selected.value = null
}

const pickFile = (event: Event) => {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  if (!picked) return
  if (picked.size > 20 * 1024 * 1024) {
    toast.error('File too large', 'Please upload a file up to 20 MB.')
    input.value = ''
    return
  }
  file.value = picked
}

const downloadForm = async (item: MyEvaluation) => {
  downloading.value = true
  try {
    await api.downloadForm(item)
  } catch (err) {
    toast.error('Download failed', evaluationError(err, 'Unable to download the form.'))
  } finally {
    downloading.value = false
  }
}

const downloadMine = async (item: MyEvaluation) => {
  try {
    await api.downloadSubmission(item)
  } catch (err) {
    toast.error('Download failed', evaluationError(err, 'Unable to download your form.'))
  }
}

const submit = async () => {
  const item = selected.value
  if (!item || !file.value || submitting.value) return
  try {
    const res = await api.submit(item, file.value, remarks.value)
    toast.success('Evaluation submitted', res.message)
    selected.value = null
    await load()
  } catch (err) {
    toast.error('Unable to submit', evaluationError(err))
  }
}
</script>

<template>
  <section class="ee-page">
    <header class="ee-header">
      <div>
        <h1>Evaluations</h1>
        <p>Evaluation forms HR sent you. Download the form, fill it up, then upload it here.</p>
      </div>
    </header>

    <p v-if="errorMessage" class="ee-error" role="alert">{{ errorMessage }}</p>

    <div class="ee-stats">
      <article class="ee-card ee-stat">
        <span class="ee-icon orange"><Clock3 :size="19" /></span>
        <div><p>To Fill Up</p><strong>{{ totals.pending }}</strong></div>
      </article>
      <article class="ee-card ee-stat">
        <span class="ee-icon green"><CheckCircle2 :size="19" /></span>
        <div><p>Submitted</p><strong>{{ totals.submitted }}</strong></div>
      </article>
      <article class="ee-card ee-stat">
        <span class="ee-icon blue"><ClipboardList :size="19" /></span>
        <div><p>Total Received</p><strong>{{ totals.total }}</strong></div>
      </article>
    </div>

    <EmployeeRequestTable
      :columns="columns"
      :rows="rows"
      :loading="loading"
      empty-message="No evaluations yet. When HR sends you an evaluation to fill up, it appears here."
      mobile-hint="Tap an evaluation to download the form and upload your answers."
      @row-click="row => open(itemOf(row))"
    >
      <template #cell-title="{ row }">
        <button type="button" class="row-open" @click.stop="open(itemOf(row))">
          <strong>{{ itemOf(row).title }}</strong>
        </button>
        <small class="sub">{{ itemOf(row).reference_no }}</small>
        <small v-if="itemOf(row).reminded" class="reminder-tag">
          <BellRing :size="11" /> HR reminded you {{ date(itemOf(row).reminded_at) }}. Please submit.
        </small>
      </template>
      <template #cell-employee="{ row }">
        <strong class="name">{{ itemOf(row).employee.name }}</strong>
        <small class="sub">{{ itemOf(row).employee.department ?? '—' }}</small>
      </template>
      <template #cell-sent="{ row }">
        {{ date(itemOf(row).sent_at) }}
        <small v-if="itemOf(row).submitted_at" class="sub">Submitted {{ date(itemOf(row).submitted_at) }}</small>
      </template>
      <template #cell-status="{ row }">
        <span class="badge" :class="statusOf(itemOf(row)).tone">{{ statusOf(itemOf(row)).label }}</span>
      </template>
      <template #cell-actions="{ row }">
        <button type="button" class="small-btn" @click.stop="open(itemOf(row))">
          <FileUp :size="14" /> {{ itemOf(row).status === 'submitted' ? 'View' : 'Fill up' }}
        </button>
      </template>
    </EmployeeRequestTable>

    <!-- FILL UP DIALOG -->
    <Teleport to="body">
      <div v-if="selected" class="ee-overlay" @click.self="close">
        <section class="ee-dialog" role="dialog" aria-modal="true" aria-labelledby="ee-title">
          <header class="ee-dialog-head">
            <div>
              <h2 id="ee-title">{{ selected.title }}</h2>
              <p>{{ selected.reference_no }} · Sent {{ date(selected.sent_at) }}<template v-if="selected.submitted_at"> · Submitted {{ date(selected.submitted_at) }}</template></p>
            </div>
            <button type="button" class="ee-close" aria-label="Close" :disabled="submitting" @click="close"><X :size="18" /></button>
          </header>

          <div class="ee-dialog-body">
            <dl class="facts">
              <div><dt>Employee to evaluate</dt><dd>{{ selected.employee.name }}<small>{{ selected.employee.department ?? '' }}</small></dd></div>
              <div><dt>Status</dt><dd><span class="badge" :class="statusOf(selected).tone">{{ statusOf(selected).label }}</span></dd></div>
              <div v-if="selected.instructions" class="full"><dt>Instructions from HR</dt><dd class="pre">{{ selected.instructions }}</dd></div>
            </dl>

            <ol class="steps">
              <li>
                <div>
                  <strong>1. Download the form</strong>
                  <small>{{ selected.form_name ?? 'Form not available' }}</small>
                </div>
                <button type="button" class="small-btn" :disabled="!selected.has_form || downloading" @click="downloadForm(selected)">
                  <Download :size="14" /> {{ downloading ? 'Downloading…' : 'Download' }}
                </button>
              </li>
              <li>
                <div>
                  <strong>2. Fill it up</strong>
                  <small>Print and write, or type in the file. Take a clear photo or save it as PDF.</small>
                </div>
              </li>
              <li class="upload-step">
                <div>
                  <strong>3. Upload the filled-up form</strong>
                  <small v-if="selected.file">Uploaded: <button type="button" class="link" @click="downloadMine(selected)">{{ selected.file.name }}</button> · {{ date(selected.submitted_at) }}</small>
                </div>
              </li>
            </ol>

            <template v-if="selected.can_submit">
              <input ref="fileInput" type="file" class="hidden" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg" @change="pickFile">
              <button type="button" class="dropzone" @click="fileInput?.click()">
                <UploadCloud :size="22" />
                <span v-if="file">Selected: <strong>{{ file.name }}</strong></span>
                <span v-else>{{ selected.file ? 'Choose a file to replace your upload' : 'Choose the filled-up form' }} (PDF, Word, Excel or photo, up to 20 MB)</span>
              </button>
              <label class="field">
                <span>Remarks (optional)</span>
                <textarea v-model="remarks" rows="2" maxlength="2000" placeholder="Anything HR should know" />
              </label>
            </template>
            <p v-else class="closed-note">HR has closed this evaluation. Uploading is no longer possible.</p>
          </div>

          <footer class="ee-dialog-foot">
            <button type="button" class="portal-btn" :disabled="submitting" @click="close">Close</button>
            <button v-if="selected.can_submit" type="button" class="portal-btn primary" :disabled="!file || submitting" @click="submit">
              {{ submitting ? 'Submitting…' : selected.status === 'submitted' ? 'Replace Upload' : 'Submit Evaluation' }}
            </button>
          </footer>
        </section>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.ee-page { max-width: 1660px; margin: 0 auto; }
.ee-header { margin-bottom: 20px; }
.ee-header h1 { margin: 0 0 7px; font-size: 27px; letter-spacing: -.7px; }
.ee-header p { margin: 0; color: var(--text-secondary); font-size: 12px; }
.ee-error { margin: 0 0 14px; padding: 11px 14px; border-radius: 9px; background: var(--red-soft); color: var(--red); font-size: 12px; }
.ee-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 13px; margin-bottom: 14px; }
.ee-card { border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); box-shadow: var(--shadow); }
.ee-stat { display: flex; align-items: center; gap: 12px; padding: 17px; }
.ee-stat p { margin: 0 0 5px; color: var(--text-secondary); font-size: 11px; }
.ee-stat strong { font-size: 23px; }
.ee-icon { display: inline-grid; width: 39px; height: 39px; flex-shrink: 0; place-items: center; border-radius: 50%; }
.blue { color: var(--primary); background: var(--primary-soft); }
.green { color: var(--green); background: var(--green-soft); }
.orange { color: var(--orange); background: var(--orange-soft); }
.red { color: var(--red); background: var(--red-soft); }
.neutral { color: var(--text-secondary); background: var(--bg-card-soft); }

/* Slot content renders in this component's scope, so these apply inside the shared table. */
.row-open { padding: 0; border: 0; background: transparent; color: var(--text-primary); font: inherit; font-size: 11px; text-align: left; cursor: pointer; }
.name { color: var(--text-primary); }
.reminder-tag { display: inline-flex; align-items: center; gap: 4px; margin-top: 5px; padding: 2px 7px; border-radius: 999px; background: rgba(239, 68, 68, .14); color: #f87171; font-size: 10px; font-weight: 600; }
.sub { display: block; margin-top: 3px; color: var(--text-muted); font-size: 10px; }
.badge { display: inline-block; padding: 5px 8px; border-radius: 5px; font-size: 10px; font-weight: 600; white-space: nowrap; }
.small-btn { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border: 1px solid var(--border); border-radius: 7px; background: var(--primary-soft); color: var(--primary); font: inherit; font-size: 11px; font-weight: 600; white-space: nowrap; cursor: pointer; }
.small-btn:hover:not(:disabled) { border-color: var(--primary); }
.small-btn:disabled { opacity: .5; cursor: not-allowed; }

@media (max-width: 700px) { .ee-stats { grid-template-columns: 1fr 1fr; } }
</style>

<style>
.ee-overlay { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px; background: #04152d80; backdrop-filter: blur(2px); }
.ee-dialog { display: flex; width: min(560px, 100%); max-height: calc(100dvh - 32px); flex-direction: column; overflow: hidden; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-card); color: var(--text-primary); box-shadow: 0 15px 60px #0003; }
.ee-dialog-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--border-soft); }
.ee-dialog-head h2 { margin: 0; font-size: 15px; }
.ee-dialog-head p { margin: 3px 0 0; color: var(--text-muted); font-size: 11px; }
.ee-close { display: grid; width: 34px; height: 34px; flex-shrink: 0; place-items: center; border: 0; border-radius: 8px; background: var(--bg-card-soft); color: var(--text-secondary); cursor: pointer; }
.ee-dialog-body { display: flex; flex-direction: column; gap: 14px; padding: 16px 18px; overflow-y: auto; }
.ee-dialog-foot { display: flex; justify-content: flex-end; gap: 10px; padding: 12px 18px; border-top: 1px solid var(--border-soft); }
.ee-dialog .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 0; }
.ee-dialog .facts .full { grid-column: 1 / -1; }
.ee-dialog .facts dt { color: var(--text-secondary); font-size: 10px; }
.ee-dialog .facts dd { margin: 4px 0 0; font-size: 12px; }
.ee-dialog .facts dd small { display: block; color: var(--text-muted); font-size: 10.5px; }
.ee-dialog .facts .pre { white-space: pre-wrap; line-height: 1.6; }
.ee-dialog .badge { display: inline-block; padding: 5px 8px; border-radius: 5px; font-size: 10px; font-weight: 600; }
.ee-dialog .badge.green { color: var(--green); background: var(--green-soft); }
.ee-dialog .badge.orange { color: var(--orange); background: var(--orange-soft); }
.ee-dialog .badge.red { color: var(--red); background: var(--red-soft); }
.ee-dialog .badge.neutral { color: var(--text-secondary); background: var(--bg-card-soft); }
.ee-dialog .steps { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.ee-dialog .steps li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 9px; background: var(--bg-card-soft); }
.ee-dialog .steps strong { display: block; font-size: 12px; }
.ee-dialog .steps small { display: block; margin-top: 2px; color: var(--text-muted); font-size: 11px; }
.ee-dialog .small-btn { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border: 1px solid var(--border); border-radius: 7px; background: var(--primary-soft); color: var(--primary); font: inherit; font-size: 11px; font-weight: 600; white-space: nowrap; cursor: pointer; }
.ee-dialog .small-btn:disabled { opacity: .5; cursor: not-allowed; }
.ee-dialog .link { padding: 0; border: 0; background: transparent; color: var(--primary); font: inherit; font-size: 11px; text-decoration: underline; cursor: pointer; }
.ee-dialog .hidden { display: none; }
.ee-dialog .dropzone { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 18px 14px; border: 1.5px dashed var(--border); border-radius: 10px; background: var(--bg-card-soft); color: var(--text-secondary); font: inherit; font-size: 12px; text-align: center; cursor: pointer; }
.ee-dialog .dropzone:hover { border-color: var(--primary); }
.ee-dialog .dropzone svg { color: var(--primary); }
.ee-dialog .field { display: flex; flex-direction: column; gap: 6px; color: var(--text-secondary); font-size: 11px; font-weight: 500; }
.ee-dialog .field textarea { box-sizing: border-box; width: 100%; min-height: 60px; padding: 8px 11px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card-soft); color: var(--text-primary); font: inherit; font-size: 12px; resize: vertical; }
.ee-dialog .closed-note { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--bg-card-soft); color: var(--text-secondary); font-size: 12px; }
.ee-dialog .portal-btn { display: inline-flex; align-items: center; justify-content: center; min-height: 38px; padding: 8px 16px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card); color: var(--text-primary); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.ee-dialog .portal-btn.primary { border-color: transparent; background: linear-gradient(135deg, #1f68f2, #2878ff); color: #fff; }
.ee-dialog .portal-btn:disabled { opacity: .6; cursor: default; }
@media (max-width: 520px) { .ee-dialog .facts { grid-template-columns: 1fr; } .ee-dialog .steps li { flex-wrap: wrap; } }
</style>
