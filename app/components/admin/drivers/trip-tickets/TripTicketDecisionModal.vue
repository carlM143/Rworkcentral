<!--
  Approve / reject a trip ticket (department approver or HR), or skip the
  pending department approval (HR override). Shows the approval route.
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Ban, CheckCircle2, FastForward } from 'lucide-vue-next'
import AppModalShell from '~/components/shared/AppModalShell.vue'
import TripApprovalSteps from '~/components/admin/drivers/trip-tickets/TripApprovalSteps.vue'
import { driverErrorMessage, driverTimeText } from '~/composables/admin/drivers/useDriverApi'
import { useTripTicketApi, type TripTicketRecord } from '~/composables/admin/drivers/useTripTicketApi'

const props = defineProps<{
  record: TripTicketRecord
  decision: 'approve' | 'reject' | 'override'
}>()

const emit = defineEmits<{
  close: []
  saved: [record: TripTicketRecord, message: string]
}>()

const api = useTripTicketApi()
const saving = ref(false)
const error = ref('')
const remarks = ref('')

const title = computed(() => ({
  approve: 'Approve Trip Ticket',
  reject: 'Reject Trip Ticket',
  override: 'Skip Department Approval',
})[props.decision])

const reasonRequired = computed(() => props.decision !== 'approve')

const dateText = (v: string) =>
  new Date(`${v}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

const submit = async () => {
  error.value = ''
  if (reasonRequired.value && !remarks.value.trim()) {
    error.value = props.decision === 'reject' ? 'Enter the reason for rejecting.' : 'Enter the reason for skipping department approval.'
    return
  }
  saving.value = true
  try {
    const response = props.decision === 'approve'
      ? await api.approve(props.record.id, remarks.value)
      : props.decision === 'reject'
        ? await api.reject(props.record.id, remarks.value)
        : await api.override(props.record.id, remarks.value)
    emit('saved', response.data, response.message)
  } catch (err) {
    error.value = driverErrorMessage(err, 'Unable to save the decision.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppModalShell
    :eyebrow="record.ticket_no"
    :title="title"
    :subtitle="`${dateText(record.trip_date)} · ${record.destination}`"
    :busy="saving"
    @close="emit('close')"
  >
    <div class="review-note">
      <strong>{{ record.requested_by?.name ?? 'Unknown' }}</strong>
      <template v-if="record.requesting_department"> ({{ record.requesting_department.name }})</template>
      requests a trip to <strong>{{ record.destination }}</strong>,
      {{ driverTimeText(record.scheduled_departure) }}–{{ driverTimeText(record.expected_return) }},
      by <strong>{{ record.vehicle_mode === 'company' ? `${record.vehicle_label} · ${record.driver?.name ?? 'no driver'}` : record.vehicle_label }}</strong>,
      {{ record.passengers.length }} passenger(s).
      <span class="purpose">Purpose: {{ record.purpose }}</span>
    </div>

    <h3 class="steps-title">Approval route</h3>
    <TripApprovalSteps :approval="record.approval" />

    <p v-if="decision === 'reject'" class="hint">
      Rejecting cancels the ticket. The driver and vehicle become free for that time again.
    </p>
    <p v-else-if="decision === 'override'" class="hint">
      The pending department approvals are skipped and recorded with your reason.
      {{ record.approval.hr_final_required ? 'The ticket then waits for HR final approval.' : 'The ticket is then approved.' }}
    </p>

    <label for="ttd-remarks">
      {{ decision === 'approve' ? 'Remarks (optional)' : 'Reason (required)' }}
    </label>
    <textarea
      id="ttd-remarks"
      v-model="remarks"
      rows="3"
      maxlength="1000"
      :placeholder="decision === 'approve' ? 'Add a note for the requester (optional)' : decision === 'reject' ? 'Why is this trip rejected?' : 'Why is department approval skipped? (e.g. approver on leave)'"
    />

    <p v-if="error" class="error">{{ error }}</p>

    <div class="modal-actions">
      <button type="button" class="btn ghost" :disabled="saving" @click="emit('close')">Close</button>
      <button
        type="button"
        class="btn"
        :class="decision === 'reject' ? 'reject' : 'primary'"
        :disabled="saving"
        @click="submit"
      >
        <CheckCircle2 v-if="decision === 'approve'" :size="15" />
        <Ban v-else-if="decision === 'reject'" :size="15" />
        <FastForward v-else :size="15" />
        {{ saving ? 'Saving...' : decision === 'approve' ? 'Approve' : decision === 'reject' ? 'Reject ticket' : 'Skip and continue' }}
      </button>
    </div>
  </AppModalShell>
</template>

<style scoped>
.purpose { display: block; margin-top: 6px; color: var(--text-muted); }
.steps-title { margin: 16px 0 8px; font-size: 13px; }
textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 9px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-card-soft);
  color: var(--text-primary);
  font-family: inherit;
  font-size: 13px;
  resize: vertical;
}
textarea:focus { border-color: var(--primary); outline: none; }
</style>
