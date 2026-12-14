
import type {
  ManualTimeEntry,
  ManualTimeEntryStatus,
  ManualTimeEntryType,
} from '~/types/manualTimeEntry'

interface ManualTimeApiRecord {
  id: number
  employee_id: number
  employee_number: string | null
  employee_name: string | null
  department?: string | null
  work_date: string
  time_in: string | null
  time_out: string | null
  scheduled_time_in: string | null
  scheduled_time_out: string | null
  raw_late_minutes: number
  grace_period_minutes: number
  chargeable_late_minutes: number
  undertime_minutes: number
  worked_minutes: number
  source: string
  remarks: string | null
  status: string
  created_at: string | null
  updated_at: string | null
}

interface ApiResponse<T> {
  success: boolean
  message?: string
  data: T
}

interface ManualTimeListResponse extends ApiResponse<ManualTimeApiRecord[]> {
  meta?: { current_page: number, last_page: number, per_page: number, total: number, from: number, to: number }
  stats?: { today: number, total: number, incomplete: number }
  departments?: string[]
}

// Entry filter: label shown → value sent to the API
const ENTRY_FILTERS: Record<string, string> = {
  'Time In & Out': 'complete',
  'Time In only': 'in_only',
  'Time Out only': 'out_only',
}

export interface SaveManualAttendancePayload {
  employee_id: number
  work_date: string
  time_in?: string | null
  time_out?: string | null
  remarks?: string | null
}

export const useManualTimeEntries = () => {
  const { $api } = useNuxtApp()

  const entries = useState<ManualTimeEntry[]>(
    'manual-time-entries',
    () => [],
  )

  const loading = useState<boolean>(
    'manual-time-loading',
    () => false,
  )

  const fetchError = useState<string | null>(
    'manual-time-error',
    () => null,
  )

  const search = ref('')
  const department = ref('')
  const entryType = ref('')
  const status = ref('')
  const dateFrom = ref('')
  const dateTo = ref('')

  const currentPage = ref(1)
  const perPage = ref(10)

  // Filled by the API (filters and pagination are done in Laravel)
  const totalItems = useState<number>('manual-time-total', () => 0)
  const lastPage = useState<number>('manual-time-last-page', () => 1)
  const rangeFrom = useState<number>('manual-time-from', () => 0)
  const rangeTo = useState<number>('manual-time-to', () => 0)
  const serverStats = useState<{ today: number, total: number, incomplete: number }>(
    'manual-time-stats',
    () => ({ today: 0, total: 0, incomplete: 0 }),
  )
  const departmentList = useState<string[]>('manual-time-departments', () => [])

  const formatTime = (value?: string | null): string => {
    if (!value) return ''

    const [hourText = '0', minute = '00'] =
      value.slice(0, 5).split(':')

    const hour = Number(hourText)

    return `${hour % 12 || 12}:${minute} ${
      hour >= 12 ? 'PM' : 'AM'
    }`
  }

  const formatSchedule = (
    timeIn?: string | null,
    timeOut?: string | null,
  ): string => {
    if (!timeIn || !timeOut) return 'Not recorded'

    return `${formatTime(timeIn)} - ${formatTime(timeOut)}`
  }

  const normalizeStatus = (
    value: string,
  ): ManualTimeEntryStatus => {
    if (value.toLowerCase() === 'cancelled') {
      return 'Cancelled'
    }

    // This API currently saves directly to time_logs.
    return 'Completed'
  }

  const mapRecord = (
    record: ManualTimeApiRecord,
  ): ManualTimeEntry => {
    const attendanceType: ManualTimeEntryType =
      record.time_in ? 'Time In' : 'Time Out'

    const attendanceTime =
      record.time_in || record.time_out || ''

    return {
      id: record.id,

      entryNumber:
        `MTL-${String(record.id).padStart(5, '0')}`,

      employeeId: record.employee_id,

      employeeNumber:
        record.employee_number ?? '',

      employeeName:
        record.employee_name ?? 'Unknown Employee',

      department:
        record.department ?? '',

      position: '',

      
      attendanceDate: record.work_date,

      schedule: formatSchedule(
        record.scheduled_time_in,
        record.scheduled_time_out,
      ),

      // Actual attendance values from Laravel
      timeIn: record.time_in,
      timeOut: record.time_out,

      attendanceStatus: record.status,

      remarks: record.remarks ?? '',


      entryType: attendanceType,

      time: formatTime(attendanceTime),

      reason: record.remarks ?? '',

      status: normalizeStatus(record.status),

      encodedBy: 'HR / Administrator',

      encodedAt:
        record.created_at ?? '',

      updatedAt: record.updated_at ?? undefined,

      // Attendance computation from time_logs
      rawLateMinutes: record.raw_late_minutes ?? 0,
      gracePeriodMinutes: record.grace_period_minutes ?? 0,
      chargeableLateMinutes: record.chargeable_late_minutes ?? 0,
      undertimeMinutes: record.undertime_minutes ?? 0,
      workedMinutes: record.worked_minutes ?? 0,
      source: record.source,

      validatedBy: undefined,
      validatedAt: undefined,
    }
  }

  const getApiMessage = (err: unknown): string => {
    const apiError = err as {
      data?: {
        message?: string
        errors?: Record<string, string[]>
      }
      message?: string
    }

    const validationErrors = apiError.data?.errors

    if (validationErrors) {
      const firstGroup = Object.values(validationErrors)[0]

      if (firstGroup?.[0]) {
        return firstGroup[0]
      }
    }

    return apiError.data?.message ??
      apiError.message ??
      'Unable to complete the request.'
  }

  let requestId = 0

  const fetchEntries = async (): Promise<void> => {
    const mine = ++requestId
    loading.value = true
    fetchError.value = null

    // Only filled filters are sent
    const query: Record<string, string | number> = {
      page: currentPage.value,
      per_page: perPage.value,
    }
    if (search.value.trim()) query.search = search.value.trim()
    if (department.value) query.department = department.value
    if (status.value) query.status = status.value
    if (entryType.value && ENTRY_FILTERS[entryType.value]) query.entry = ENTRY_FILTERS[entryType.value]!
    if (dateFrom.value) query.date_from = dateFrom.value
    if (dateTo.value) query.date_to = dateTo.value

    try {
      const response = await $api<ManualTimeListResponse>('/admin/manual-time-entries', {
        method: 'GET',
        query,
      })

      if (mine !== requestId) return // a newer search is already running

      entries.value = Array.isArray(response.data)
        ? response.data.map(mapRecord)
        : []

      totalItems.value = response.meta?.total ?? entries.value.length
      lastPage.value = response.meta?.last_page ?? 1
      rangeFrom.value = response.meta?.from ?? (entries.value.length ? 1 : 0)
      rangeTo.value = response.meta?.to ?? entries.value.length
      if (response.stats) serverStats.value = response.stats
      if (response.departments) departmentList.value = response.departments
    } catch (err: unknown) {
      if (mine !== requestId) return
      fetchError.value = getApiMessage(err)
      entries.value = []
      totalItems.value = 0
    } finally {
      if (mine === requestId) loading.value = false
    }
  }

  const saveManualAttendance = async (
    payload: SaveManualAttendancePayload,
  ): Promise<ManualTimeEntry> => {
    const response = await $api<
      ApiResponse<ManualTimeApiRecord>
    >('/admin/manual-time-entries', {
      method: 'POST',
      body: payload,
    })

    if (!response.success || !response.data) {
      throw new Error(
        response.message ?? 'Unable to save manual attendance.',
      )
    }

    const saved = mapRecord(response.data)

    const existingIndex = entries.value.findIndex(
      item => item.id === saved.id,
    )

    if (existingIndex >= 0) {
      entries.value.splice(existingIndex, 1, saved)
    } else {
      entries.value.unshift(saved)
    }

    return saved
  }

  
const getManualEntry = async (
  id: number,
): Promise<ManualTimeEntry> => {
  const response = await $api<
    ApiResponse<ManualTimeApiRecord>
  >(`/admin/manual-time-entries/${id}`, {
    method: 'GET',
  })

  if (!response.success || !response.data) {
    throw new Error(
      response.message ?? 'Manual attendance not found.',
    )
  }

  const entry = mapRecord(response.data)

  const index = entries.value.findIndex(
    item => item.id === entry.id,
  )

  if (index >= 0) {
    entries.value.splice(index, 1, entry)
  } else {
    entries.value.push(entry)
  }

  return entry
}

const updateManualAttendance = async (
  id: number,
  payload: {
    time_in: string | null
    time_out: string | null
    remarks?: string | null
  },
): Promise<ManualTimeEntry> => {
  const response = await $api<
    ApiResponse<ManualTimeApiRecord>
  >(`/admin/manual-time-entries/${id}`, {
    method: 'PATCH',
    body: payload,
  })

  if (!response.success || !response.data) {
    throw new Error(
      response.message ?? 'Unable to update manual attendance.',
    )
  }

  const updated = mapRecord(response.data)

  const index = entries.value.findIndex(
    item => item.id === updated.id,
  )

  if (index >= 0) {
    entries.value.splice(index, 1, updated)
  } else {
    entries.value.push(updated)
  }

  return updated
}

  const validateEntry = (_id: number): boolean => false
  const cancelEntry = (_id: number): boolean => false

  // The API already returns only the matching rows of the current page.
  const filteredEntries = computed(() => entries.value)

  const departments = computed(() => departmentList.value)

  const entryTypeOptions = Object.keys(ENTRY_FILTERS)

  // Attendance status saved in Time Logs
  const statusOptions = ['Complete', 'Late', 'Undertime', 'Incomplete', 'Missing']

  const stats = computed(() => ({
    today: serverStats.value.today,
    pending: 0,
    completed: serverStats.value.total,
    missingLogs: serverStats.value.incomplete,
  }))

  const totalPages = computed(() => Math.max(1, lastPage.value))

  const paginatedEntries = computed(() => entries.value)

  const showingFrom = computed(() => rangeFrom.value)

  const showingTo = computed(() => rangeTo.value)

  const resetFilters = () => {
    search.value = ''
    department.value = ''
    entryType.value = ''
    status.value = ''
    dateFrom.value = ''
    dateTo.value = ''
    currentPage.value = 1
  }

  // Any filter change → back to page 1 and reload from the API.
  // Search waits until typing stops (350 ms) so the API is not called per key.
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  const reloadFromFirstPage = () => {
    if (currentPage.value !== 1) {
      currentPage.value = 1 // the page watcher reloads
      return
    }
    void fetchEntries()
  }

  watch(search, () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(reloadFromFirstPage, 350)
  })

  watch([department, entryType, status, dateFrom, dateTo], () => {
    // Date To earlier than Date From: wait until the range is valid
    if (dateFrom.value && dateTo.value && dateTo.value < dateFrom.value) return
    reloadFromFirstPage()
  })

  watch(currentPage, () => {
    void fetchEntries()
  })

  
return {
  entries,
  loading,
  error: fetchError,

  search,
  department,
  entryType,
  status,
  dateFrom,
  dateTo,

  currentPage,
  perPage,
  filteredEntries,
  totalItems,
  paginatedEntries,
  totalPages,
  showingFrom,
  showingTo,

  stats,
  departments,
  entryTypeOptions,
  statusOptions,

  fetchEntries,
  getManualEntry,
  saveManualAttendance,
  updateManualAttendance,
  validateEntry,
  cancelEntry,
  resetFilters,
 }
}
