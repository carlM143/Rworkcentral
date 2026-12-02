<script setup lang="ts">
import {
  CircleCheck,
  CircleX,
  Clock3,
  Eye,
  Paperclip,
  PencilLine,
  UserRound,
} from 'lucide-vue-next'

import type {
  ManualTimeEntry,
} from '~/types/manualTimeEntry'

withDefaults(defineProps<{
  entries: ManualTimeEntry[]
  loading?: boolean
  showingFrom: number
  showingTo: number
  totalItems: number
  totalPages: number
}>(), {
  loading: false,
})

const currentPage = defineModel<number>('page', { default: 1 })

const emit = defineEmits<{
  view: [entry: ManualTimeEntry]
  edit: [entry: ManualTimeEntry]
  validate: [entry: ManualTimeEntry]
  employee: [entry: ManualTimeEntry]
  timeLog: [entry: ManualTimeEntry]
  cancel: [entry: ManualTimeEntry]
}>()

type ManualTimeAction = 'view' | 'edit' | 'validate' | 'employee' | 'timeLog' | 'cancel'

// Same actions and visibility rules as before (edit unless cancelled; validate/cancel only while pending)
const menuItems = (entry: ManualTimeEntry) => [
  { key: 'view', label: 'View Details', icon: Eye },
  ...(entry.status !== 'Cancelled'
    ? [{ key: 'edit', label: 'Edit Manual Entry', icon: PencilLine }]
    : []),
  ...(entry.status === 'Pending'
    ? [{ key: 'validate', label: 'Validate Entry', icon: CircleCheck }]
    : []),
  { key: 'employee', label: 'View Employee', icon: UserRound, dividerBefore: true },
  { key: 'timeLog', label: 'View Time Log', icon: Clock3 },
  ...(entry.status === 'Pending'
    ? [{ key: 'cancel', label: 'Cancel Entry', icon: CircleX, danger: true, dividerBefore: true }]
    : []),
]

const onAction = (entry: ManualTimeEntry, key: string) => {
  switch (key as ManualTimeAction) {
    case 'view': emit('view', entry); break
    case 'edit': emit('edit', entry); break
    case 'validate': emit('validate', entry); break
    case 'employee': emit('employee', entry); break
    case 'timeLog': emit('timeLog', entry); break
    case 'cancel': emit('cancel', entry); break
  }
}

const formatDate = (value: string): string => {
  if (!value) return '—'

  const date = new Date(`${value.slice(0, 10)}T00:00:00`)

  if (Number.isNaN(date.getTime())) return '—'

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

const formatTime = (value?: string | null): string => {
  if (!value) return '—'

  // Supports HH:mm, HH:mm:ss, and full datetime strings.
  const timePart = value.includes(' ')
    ? value.split(' ').pop() ?? ''
    : value

  // Preserve already formatted AM/PM values.
  if (/[ap]m/i.test(timePart)) return timePart

  const match = timePart.match(/^(\d{1,2}):(\d{2})/)

  if (!match) return value

  const hour = Number(match[1])
  const minute = match[2]

  if (hour > 23) return value

  return `${String(hour % 12 || 12).padStart(2, '0')}:${minute} ${hour >= 12 ? 'PM' : 'AM'}`
}

const getTimeIn = (entry: ManualTimeEntry): string => {
  if (entry.timeIn) return formatTime(entry.timeIn)

  // Compatibility for old records.
  if (entry.entryType === 'Time In') {
    return formatTime(entry.time)
  }

  return '—'
}

const getTimeOut = (entry: ManualTimeEntry): string => {
  if (entry.timeOut) return formatTime(entry.timeOut)

  // Compatibility for old records.
  if (entry.entryType === 'Time Out') {
    return formatTime(entry.time)
  }

  return '—'
}

const getAttendanceStatus = (entry: ManualTimeEntry): string => {
  if (entry.attendanceStatus) {
    return entry.attendanceStatus
  }

  if (entry.timeIn !== undefined || entry.timeOut !== undefined) {
    if (entry.timeIn && entry.timeOut) return 'Complete'
    if (!entry.timeIn && !entry.timeOut) return 'Missing'
    return 'Incomplete'
  }

  return 'Not Available'
}

const getStatusClass = (value: string): string => {
  const status = value.trim().toLowerCase()

  if (status === 'complete') return 'status-complete'
  if (status === 'late') return 'status-late'
  if (status === 'undertime') return 'status-undertime'
  if (status === 'incomplete') return 'status-incomplete'

  if (status === 'missing' || status === 'missing log' || status === 'absent') {
    return 'status-missing'
  }

  return 'status-default'
}

const getRemarks = (entry: ManualTimeEntry): string =>
  entry.remarks?.trim() || entry.reason?.trim() || '—'
</script>

<template>
  <BaseDataTable
    title="Manual Time Entries"
    description="Review manually recorded attendance, time entries, remarks and attendance status."
    :has-rows="entries.length > 0"
    :loading="loading"
    min-width="1080px"
    empty-title="No manual time entries found"
    empty-description="There are no manual attendance records matching your filters."
  >
    <template #headers>
      <th>Employee</th>
      <th>Date</th>
      <th>Schedule</th>
      <th>Time In</th>
      <th>Time Out</th>
      <th>Remarks</th>
      <th>Attendance Status</th>
      <th class="text-right">Actions</th>
    </template>

    <template #rows>
      <tr
        v-for="entry in entries"
        :key="entry.id"
      >
        <!-- EMPLOYEE -->
        <td>
          <strong class="employee-name">{{ entry.employeeName }}</strong>
        </td>

        <!-- DATE -->
        <td class="nowrap">
          {{ formatDate(entry.attendanceDate) }}
        </td>

        <!-- SCHEDULE -->
        <td class="nowrap">
          {{ entry.schedule || 'Not recorded' }}
        </td>

        <!-- TIME IN -->
        <td>
          <span
            class="time-value"
            :class="{ 'time-empty': getTimeIn(entry) === '—' }"
          >
            {{ getTimeIn(entry) }}
          </span>
        </td>

        <!-- TIME OUT -->
        <td>
          <span
            class="time-value"
            :class="{ 'time-empty': getTimeOut(entry) === '—' }"
          >
            {{ getTimeOut(entry) }}
          </span>
        </td>

        <!-- REMARKS -->
        <td>
          <div class="remarks-cell">
            <span :title="getRemarks(entry)">
              {{ getRemarks(entry) }}
            </span>

            <Paperclip
              v-if="entry.attachment"
              :size="13"
              aria-label="Has attachment"
            />
          </div>
        </td>

        <!-- ATTENDANCE STATUS -->
        <td>
          <span
            class="status-pill"
            :class="getStatusClass(getAttendanceStatus(entry))"
          >
            {{ getAttendanceStatus(entry) }}
          </span>
        </td>

        <!-- ACTIONS -->
        <td class="text-right">
          <TableActionMenu
            :items="menuItems(entry)"
            :label="`Actions for ${entry.employeeName}`"
            @select="key => onAction(entry, key)"
          />
        </td>
      </tr>
    </template>
  </BaseDataTable>

  <!-- Below the card, same as the other shared-table screens -->
  <BaseTableFooter
    v-model="currentPage"
    :showing-from="showingFrom"
    :showing-to="showingTo"
    :total-items="totalItems"
    :total-pages="totalPages"
    item-label="manual time entries"
  />
</template>

<style scoped>
.employee-name {
  display: block;
  min-width: 170px;
}

.nowrap {
  white-space: nowrap;
}

.time-value {
  color: var(--primary);
  font-weight: 600;
  white-space: nowrap;
}

.time-value.time-empty {
  color: var(--text-muted);
  font-weight: 400;
}

.remarks-cell {
  display: flex;
  max-width: 230px;
  align-items: center;
  gap: 6px;
}

.remarks-cell span {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.remarks-cell svg {
  flex-shrink: 0;
  color: var(--primary);
}

/* Attendance status colors (pill shape and dot come from BaseDataTable's .status-pill) */
.status-complete {
  background: rgba(16, 185, 129, 0.13);
  color: #10b981;
}

.status-late,
.status-incomplete {
  background: rgba(245, 158, 11, 0.13);
  color: #f59e0b;
}

.status-undertime {
  background: rgba(249, 115, 22, 0.13);
  color: #fb923c;
}

.status-missing {
  background: rgba(239, 68, 68, 0.13);
  color: #f87171;
}

.status-default {
  background: var(--primary-soft);
  color: var(--primary);
}
</style>
