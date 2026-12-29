<script setup lang="ts">
import { BriefcaseBusiness, Building2, Landmark, MapPin, UserRound, Clock3, BadgeCheck } from 'lucide-vue-next'
import { useEmployeeApi } from '~/composables/admin/employee/useEmployeeApi'
import type {
  EmployeeFormCompanyOption,
  EmployeeFormDepartmentOption,
  EmployeeFormLocationOption,
  EmployeeFormPositionOption,
} from '~/types/employee-form'

const { form } = useEmployeeForm()
const { $api } = useNuxtApp()
const { error: showError } = useToast()
const employeeApi = useEmployeeApi()

interface EmploymentTypeRecord { id: number; name: string }
interface ApiResponse<T> { success: boolean; message: string; data: T }

const employmentTypes = ref<EmploymentTypeRecord[]>([])
const loadingEmploymentTypes = ref(false)
const employmentTypeOptions = computed(() => employmentTypes.value.map(type => type.name))

// =====================================================
// ORGANIZATION: Company → Location + Department → Position
// (GET /admin/employees/form-options; active records only)
// =====================================================

const companyOptions = ref<EmployeeFormCompanyOption[]>([])
const locationOptions = ref<EmployeeFormLocationOption[]>([])
const departmentOptions = ref<EmployeeFormDepartmentOption[]>([])
const positionOptions = ref<EmployeeFormPositionOption[]>([])

const loadingCompanies = ref(false)
const loadingCompanyOptions = ref(false)
const loadingPositions = ref(false)
const organizationError = ref('')

// Ignore responses that arrive after the selection changed again
let companyRequest = 0
let positionRequest = 0
let loadedCompanyId: number | null = null
let loadedDepartmentId: number | null = null

const clearDepartment = () => {
  form.value.departmentId = null
  form.value.department = ''
  clearPosition()
}

const clearPosition = () => {
  form.value.positionId = null
  form.value.position = ''
}

const clearLocation = () => {
  form.value.workLocationId = null
  form.value.workLocation = ''
}

const loadCompanies = async () => {
  loadingCompanies.value = true
  organizationError.value = ''
  try {
    const response = await employeeApi.getFormOptions()
    companyOptions.value = response.data.companies ?? []

    const selected = companyOptions.value.find(item => item.id === form.value.companyId)
    if (selected) form.value.company = selected.company_name
  } catch {
    companyOptions.value = []
    organizationError.value = 'Unable to load companies.'
    showError('Organization Data Unavailable', organizationError.value)
  } finally {
    loadingCompanies.value = false
  }
}

// The selected company's locations and departments
const loadCompanyOptions = async (companyId: number | null) => {
  const request = ++companyRequest
  loadedCompanyId = companyId
  locationOptions.value = []
  departmentOptions.value = []

  if (!companyId) return

  loadingCompanyOptions.value = true
  organizationError.value = ''
  try {
    const response = await employeeApi.getFormOptions({ companyId })
    if (request !== companyRequest) return

    locationOptions.value = response.data.locations ?? []
    departmentOptions.value = response.data.departments ?? []

    // Keep the current selections only when they belong to this company
    const department = departmentOptions.value.find(item => item.id === form.value.departmentId)
    if (department) form.value.department = department.department_name
    else if (form.value.departmentId) clearDepartment()

    const location = locationOptions.value.find(item => item.id === form.value.workLocationId)
    if (!location && form.value.workLocationId) clearLocation()
  } catch {
    if (request !== companyRequest) return
    organizationError.value = 'Unable to load the locations and departments of this company.'
    showError('Organization Data Unavailable', organizationError.value)
  } finally {
    if (request === companyRequest) loadingCompanyOptions.value = false
  }
}

// The selected department's positions
const loadPositions = async (departmentId: number | null) => {
  const request = ++positionRequest
  loadedDepartmentId = departmentId
  positionOptions.value = []

  if (!departmentId || !form.value.companyId) return

  loadingPositions.value = true
  try {
    const response = await employeeApi.getFormOptions({ companyId: form.value.companyId, departmentId })
    if (request !== positionRequest) return

    positionOptions.value = response.data.positions ?? []

    const position = positionOptions.value.find(item => item.id === form.value.positionId)
    if (position) form.value.position = position.position
    else if (form.value.positionId) clearPosition()
  } catch {
    if (request !== positionRequest) return
    organizationError.value = 'Unable to load the positions of this department.'
    showError('Organization Data Unavailable', organizationError.value)
  } finally {
    if (request === positionRequest) loadingPositions.value = false
  }
}

// Load dependent options when the company / department is set, including when an
// existing employee's data arrives after the form is mounted (Edit).
watch(() => form.value.companyId, (id) => {
  if (id !== loadedCompanyId) void loadCompanyOptions(id)
}, { immediate: true })

watch(() => form.value.departmentId, (id) => {
  if (id !== loadedDepartmentId) void loadPositions(id)
}, { immediate: true })

watch([() => form.value.workLocationId, locationOptions], ([id]) => {
  const location = locationOptions.value.find(item => item.id === id)
  if (location) form.value.workLocation = `${location.location_name} (${location.city})`
  else if (!id) form.value.workLocation = ''
}, { immediate: true })

const retryOrganization = () => {
  void loadCompanies()
  void loadCompanyOptions(form.value.companyId)
  void loadPositions(form.value.departmentId)
}

const {
  schedules,
  loading: loadingWorkSchedules,
  loadSchedules,
} = useWorkSchedules()

// Show active schedules, plus the employee's assigned template during Edit
// even if that template has since been deactivated.
const workScheduleOptions = computed(() =>
  schedules.value.filter(schedule =>
    schedule.status === 'Active'
    || schedule.id === Number(form.value.workScheduleId),
  ),
)

// The employee stores the template ID; its working/rest days and shift times
// are managed only in the Work Schedules module.
const loadAvailableWorkSchedules = async () => {
  try {
    await loadSchedules()

    const selected = schedules.value.find(
      schedule => schedule.id === Number(form.value.workScheduleId),
    )

    if (selected) {
      // Retain an existing employee's assignment during Edit.
      form.value.workSchedule = selected.name
    } else if (!form.value.workScheduleId) {
      // Create: leave unselected because employment.work_schedule_id is nullable.
      form.value.workSchedule = ''
    }
  } catch {
    showError(
      'Work Schedules Unavailable',
      'Could not load work schedules from the database.',
    )
  }
}

const selectWorkSchedule = (event: Event) => {
  const value = (event.target as HTMLSelectElement).value
  const id = value ? Number(value) : null
  const selected = schedules.value.find(schedule => schedule.id === id)

  form.value.workScheduleId = selected?.id ?? null
  form.value.workSchedule = selected?.name ?? ''
}

// Keep the name synced when an existing employee's data arrives asynchronously.
watch([() => form.value.workScheduleId, schedules], ([id]) => {
  const selected = schedules.value.find(schedule => schedule.id === Number(id))
  if (selected) form.value.workSchedule = selected.name
}, { immediate: true })

const employeeSummary = computed(() => {
  const name = [form.value.firstName, form.value.middleName, form.value.lastName].filter(Boolean).join(' ')
  return name || 'New Employee'
})

// EMPLOYMENT TYPES
const loadEmploymentTypes = async () => {
  loadingEmploymentTypes.value = true
  try {
    const response = await $api<ApiResponse<EmploymentTypeRecord[]>>('/admin/employment-types')
    employmentTypes.value = response.data

    const selected = response.data.find(type => type.name === form.value.employmentType)
    form.value.employmentTypeId = selected?.id ?? null
  } catch {
    employmentTypes.value = []
    showError('Employment Types Unavailable', 'Could not load employment types from the database.')
  } finally {
    loadingEmploymentTypes.value = false
  }
}

watch(() => form.value.employmentType, name => {
  const selected = employmentTypes.value.find(type => type.name === name)
  form.value.employmentTypeId = selected?.id ?? null
})

// A new company resets its location, department and position
const selectCompany = (event: Event) => {
  const value = (event.target as HTMLSelectElement).value
  const selected = companyOptions.value.find(item => item.id === Number(value))

  form.value.companyId = selected?.id ?? null
  form.value.company = selected?.company_name ?? ''
  clearLocation()
  clearDepartment()
}

// A new department resets its position
const selectDepartment = (event: Event) => {
  const value = (event.target as HTMLSelectElement).value
  const selected = departmentOptions.value.find(item => item.id === Number(value))

  form.value.departmentId = selected?.id ?? null
  form.value.department = selected?.department_name ?? ''
  clearPosition()
}

const selectPosition = (event: Event) => {
  const value = (event.target as HTMLSelectElement).value
  const selected = positionOptions.value.find(item => item.id === Number(value))

  form.value.positionId = selected?.id ?? null
  form.value.position = selected?.position ?? ''
}

const selectLocation = (event: Event) => {
  const value = (event.target as HTMLSelectElement).value
  form.value.workLocationId = value ? Number(value) : null
}

onMounted(() => {
  void loadEmploymentTypes()
  void loadCompanies()
  void loadAvailableWorkSchedules()
})
</script>

<template>
  <FormSection
    title="Employment Information"
    description="Set the employee's official work assignment, position and employment details."
    :icon="BriefcaseBusiness"
  >
    <div class="employment-layout">
      <!-- EMPLOYEE SUMMARY -->
      <aside class="summary-column">
        <div class="employee-summary">
          <div class="summary-avatar"><UserRound :size="28" /></div>
          <strong>{{ employeeSummary }}</strong>
        </div>

        <div class="summary-box">
          <div class="summary-item">
            <div class="summary-icon"><Landmark :size="15" /></div>
            <div>
              <span>Company</span>
              <strong>{{ form.company || 'Not selected' }}</strong>
            </div>
          </div>

          <div class="summary-item">
            <div class="summary-icon"><MapPin :size="15" /></div>
            <div>
              <span>Work Location</span>
              <strong>{{ form.workLocation || 'Not selected' }}</strong>
            </div>
          </div>

          <div class="summary-item">
            <div class="summary-icon"><Building2 :size="15" /></div>
            <div>
              <span>Department</span>
              <strong>{{ form.department || 'Not selected' }}</strong>
            </div>
          </div>

          <div class="summary-item">
            <div class="summary-icon"><BriefcaseBusiness :size="15" /></div>
            <div>
              <span>Position</span>
              <strong>{{ form.position || 'Not selected' }}</strong>
            </div>
          </div>

          <div class="summary-item">
            <div class="summary-icon"><BadgeCheck :size="15" /></div>
            <div>
              <span>Employment Type</span>
              <strong>{{ form.employmentType || 'Not selected' }}</strong>
            </div>
          </div>
        </div>

        <div class="summary-note">
          Employment details will be used by Timekeeping, Leave, Payroll and Approval workflows.
        </div>
      </aside>

      <!-- FORM -->
      <div class="employment-form">
        <div class="section-title">
          <div class="section-title-icon"><BriefcaseBusiness :size="16" /></div>
          <div>
            <strong>Basic Employment Details</strong>
            <span>Hiring date and employment classification.</span>
          </div>
        </div>

        <div class="form-grid two-column">
          <AppDateInput v-model="form.dateHired" label="Date Hired" required />

          <div class="form-field">
            <label class="field-label">Employment Type <span>*</span></label>
            <AppSelect v-model="form.employmentType" :options="employmentTypeOptions" placeholder="Select employment type" />
            <small v-if="loadingEmploymentTypes" class="field-hint">Loading employment types...</small>
          </div>

          <!-- BIOMETRIC ID: user ID enrolled in the biometric device -->
          <div class="form-field">
            <label class="field-label" for="employee-biometric-no">Biometric ID</label>
            <AppInput
              id="employee-biometric-no"
              v-model="form.biometricNo"
              placeholder="e.g. 25"
              maxlength="50"
            />
            <small class="field-hint">
              The user ID enrolled in the biometric device. Imported time logs are matched with this ID. Leave blank if not yet enrolled.
            </small>
          </div>
        </div>

        <!-- ORGANIZATION ASSIGNMENT -->
        <div class="section-divider" />

        <div class="section-title">
          <div class="section-title-icon green"><Building2 :size="16" /></div>
          <div>
            <strong>Organization Assignment</strong>
            <span>Select the company first; its locations and departments follow, then the department's positions.</span>
          </div>
        </div>

        <div class="form-grid two-column">
          <!-- COMPANY -->
          <div class="form-field">
            <label class="field-label" for="employee-company">Company <span>*</span></label>
            <select
              id="employee-company"
              class="lookup-select"
              :value="form.companyId ?? ''"
              :disabled="loadingCompanies || !companyOptions.length"
              required
              @change="selectCompany"
            >
              <option value="">{{ loadingCompanies ? 'Loading companies...' : 'Select company' }}</option>
              <option v-for="item in companyOptions" :key="item.id" :value="item.id">
                {{ item.company_name }}
              </option>
            </select>
            <small v-if="!loadingCompanies && !companyOptions.length && !organizationError" class="field-hint">
              No active companies. Add one in Settings › Company Information.
            </small>
          </div>

          <!-- WORK LOCATION: FILTERED BY COMPANY -->
          <div class="form-field">
            <label class="field-label" for="employee-work-location">Work Location</label>
            <select
              id="employee-work-location"
              class="lookup-select"
              :value="form.workLocationId ?? ''"
              :disabled="!form.companyId || loadingCompanyOptions || !locationOptions.length"
              @change="selectLocation"
            >
              <option value="">
                {{ !form.companyId ? 'Select company first' : loadingCompanyOptions ? 'Loading locations...' : 'Select work location' }}
              </option>
              <option v-for="location in locationOptions" :key="location.id" :value="location.id">
                {{ location.location_name }} ({{ location.city }}{{ location.province ? `, ${location.province}` : '' }})
              </option>
            </select>
            <small v-if="form.companyId && !loadingCompanyOptions && !locationOptions.length && !organizationError" class="field-hint">
              This company has no active locations.
            </small>
          </div>

          <!-- DEPARTMENT: FILTERED BY COMPANY -->
          <div class="form-field">
            <label class="field-label" for="employee-department">Department <span>*</span></label>
            <select
              id="employee-department"
              class="lookup-select"
              :value="form.departmentId ?? ''"
              :disabled="!form.companyId || loadingCompanyOptions || !departmentOptions.length"
              required
              @change="selectDepartment"
            >
              <option value="">
                {{ !form.companyId ? 'Select company first' : loadingCompanyOptions ? 'Loading departments...' : 'Select department' }}
              </option>
              <option v-for="item in departmentOptions" :key="item.id" :value="item.id">
                {{ item.department_name }}
              </option>
            </select>
            <small v-if="form.companyId && !loadingCompanyOptions && !departmentOptions.length && !organizationError" class="field-hint">
              This company has no active departments.
            </small>
          </div>

          <!-- POSITION: FILTERED BY DEPARTMENT -->
          <div class="form-field">
            <label class="field-label" for="employee-position">Position / Designation <span>*</span></label>
            <select
              id="employee-position"
              class="lookup-select"
              :value="form.positionId ?? ''"
              :disabled="!form.departmentId || loadingPositions || !positionOptions.length"
              required
              @change="selectPosition"
            >
              <option value="">
                {{ !form.departmentId ? 'Select department first' : loadingPositions ? 'Loading positions...' : 'Select position' }}
              </option>
              <option v-for="item in positionOptions" :key="item.id" :value="item.id">
                {{ item.position }}
              </option>
            </select>
            <small v-if="form.departmentId && !loadingPositions && !positionOptions.length && !organizationError" class="field-hint">
              No active positions available for this department.
            </small>
          </div>
        </div>

        <div v-if="organizationError" class="organization-error" role="alert">
          <span>{{ organizationError }}</span>
          <button
            type="button"
            :disabled="loadingCompanies || loadingCompanyOptions || loadingPositions"
            @click="retryOrganization"
          >
            Retry
          </button>
        </div>

        <!-- WORK SCHEDULE: Template assignment only. No per-employee shift editing. -->
        <div class="section-divider" />

        <div class="section-title">
          <div class="section-title-icon orange"><Clock3 :size="16" /></div>
          <div>
            <strong>Work Schedule</strong>
            <span>Assign a preconfigured work schedule to this employee.</span>
          </div>
        </div>

        <div class="form-field">
          <label class="field-label" for="employee-work-schedule">Work Schedule Template</label>
          <select
            id="employee-work-schedule"
            class="lookup-select"
            :value="form.workScheduleId ?? ''"
            :disabled="loadingWorkSchedules"
            @change="selectWorkSchedule"
          >
            <option value="">{{ loadingWorkSchedules ? 'Loading work schedules...' : 'No work schedule (optional)' }}</option>
            <option v-for="sch in workScheduleOptions" :key="sch.id" :value="sch.id">
              {{ sch.name }} ({{ sch.code }})
            </option>
          </select>
        </div>
      </div>
    </div>
  </FormSection>
</template>

<style scoped>
.employment-layout{display:grid;grid-template-columns:230px minmax(0,1fr);gap:24px}
.summary-column{padding-right:22px;border-right:1px solid var(--border-soft)}
.employee-summary{display:flex;flex-direction:column;align-items:center;padding-bottom:18px;text-align:center}
.summary-avatar{display:flex;width:72px;height:72px;align-items:center;justify-content:center;margin-bottom:10px;border-radius:50%;background:var(--primary-soft);color:var(--primary)}
.employee-summary strong{max-width:190px;overflow:hidden;color:var(--text-primary);font-size:12px;font-weight:700;white-space:nowrap;text-overflow:ellipsis}
.summary-box{overflow:hidden;border:1px solid var(--border);border-radius:10px;background:var(--bg-card-soft)}
.summary-item{display:flex;align-items:center;gap:9px;padding:11px;border-bottom:1px solid var(--border-soft)}
.summary-item:last-child{border-bottom:0}
.summary-icon{display:flex;width:30px;height:30px;flex-shrink:0;align-items:center;justify-content:center;border-radius:8px;background:var(--primary-soft);color:var(--primary)}
.summary-item span,.summary-item strong{display:block}
.summary-item span{color:var(--text-muted);font-size:8px}
.summary-item strong{margin-top:2px;color:var(--text-primary);font-size:9px;font-weight:600}
.summary-note{margin-top:13px;padding:10px;border-radius:8px;background:var(--primary-soft);color:var(--text-secondary);font-size:8px;line-height:1.55}
.employment-form{min-width:0}
.section-title{display:flex;align-items:center;gap:9px;margin-bottom:14px}
.section-title-icon{display:flex;width:31px;height:31px;flex-shrink:0;align-items:center;justify-content:center;border-radius:8px;background:var(--primary-soft);color:var(--primary)}
.section-title-icon.green{background:var(--green-soft);color:var(--green)}
.section-title-icon.orange{background:var(--orange-soft);color:var(--orange)}
.section-title strong,.section-title span{display:block}
.section-title strong{color:var(--text-primary);font-size:11px;font-weight:650}
.section-title span{margin-top:2px;color:var(--text-muted);font-size:8px}
.form-grid{display:grid;gap:14px}
.two-column{grid-template-columns:repeat(2,minmax(0,1fr))}
.form-field{min-width:0}
.field-label{display:block;margin-bottom:7px;color:var(--text-secondary);font-size:10px;font-weight:600}
.field-label span{color:var(--red)}
.field-hint{display:block;margin-top:5px;color:var(--text-muted);font-size:8px}
.lookup-select{width:100%;height:40px;padding:0 34px 0 12px;border:1px solid var(--border);border-radius:8px;outline:0;background:var(--bg-card);color:var(--text-primary);font-size:12px;font-family:inherit;cursor:pointer;transition:border-color .18s ease,box-shadow .18s ease}
.lookup-select:focus{border-color:var(--primary);box-shadow:0 0 0 3px rgba(36,107,253,.08)}
.lookup-select:disabled{opacity:.6;cursor:not-allowed}
.lookup-select option{background:var(--bg-card);color:var(--text-primary)}
.organization-error{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px;padding:10px;border:1px solid var(--red);border-radius:8px;color:var(--red);font-size:10px}
.organization-error button{padding:6px 11px;border:1px solid var(--border);border-radius:6px;background:var(--bg-card);color:var(--text-primary);cursor:pointer}
.section-divider{height:1px;margin:24px 0 18px;background:var(--border-soft)}
@media(max-width:900px){.employment-layout{grid-template-columns:1fr}.summary-column{width:100%;max-width:450px;margin:0 auto;padding-right:0;padding-bottom:20px;border-right:0;border-bottom:1px solid var(--border-soft)}}
@media(max-width:600px){.two-column{grid-template-columns:1fr}}
</style>
