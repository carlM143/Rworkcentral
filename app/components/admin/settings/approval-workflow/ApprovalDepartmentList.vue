<!-- Departments of the selected company; shows how many request types each has set up. -->
<script setup lang="ts">
import { Building2, Search } from 'lucide-vue-next'
import type { ApprovalDepartmentOption } from '~/types/settings/approvalWorkflow'

const props = defineProps<{
  departments: ApprovalDepartmentOption[]
  loading: boolean
  /** request types configured per department id */
  configured: Record<number, number>
  totalTypes: number
}>()

const selected = defineModel<number | null>({ required: true })

const search = ref('')

const filtered = computed(() => {
  const term = search.value.trim().toLowerCase()
  return term
    ? props.departments.filter(d => `${d.department_name} ${d.department_code}`.toLowerCase().includes(term))
    : props.departments
})
</script>

<template>
  <section class="panel dept-panel">
    <header class="panel-header">
      <span class="panel-icon"><Building2 :size="17" /></span>
      <div>
        <h2>Departments</h2>
        <p>Pick a department to set its approvers.</p>
      </div>
    </header>

    <div class="dept-search">
      <Search :size="14" />
      <input v-model="search" type="search" placeholder="Search department" aria-label="Search department">
    </div>

    <p v-if="loading" class="dept-note">Loading departments…</p>
    <p v-else-if="!departments.length" class="dept-note">This company has no departments yet.</p>

    <ul v-else class="dept-list">
      <li v-for="d in filtered" :key="d.id">
        <button
          type="button"
          class="dept-item"
          :class="{ active: selected === d.id }"
          :aria-current="selected === d.id"
          @click="selected = d.id"
        >
          <span class="dept-text">
            <strong>{{ d.department_name }}</strong>
            <small>{{ d.department_code }}</small>
          </span>
          <span
            class="dept-badge"
            :class="{ done: configured[d.id] === totalTypes, some: configured[d.id] && configured[d.id]! < totalTypes }"
          >
            {{ configured[d.id] ? `${configured[d.id]}/${totalTypes}` : 'Not set' }}
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped src="../../../../assets/css/settings-form.css"></style>

<style scoped>
.dept-panel { display: flex; flex-direction: column; }
.dept-search { display: flex; align-items: center; gap: 8px; margin: 12px 14px 4px; padding: 0 10px; border: 1px solid var(--border); border-radius: 9px; background: var(--bg-card-soft); color: var(--text-muted); }
.dept-search input { width: 100%; height: 36px; border: 0; background: transparent; color: var(--text-primary); font-family: inherit; font-size: 13px; outline: none; }
.dept-note { margin: 0; padding: 18px; color: var(--text-muted); font-size: 12px; text-align: center; }
.dept-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; max-height: 560px; margin: 0; padding: 10px; overflow-x: hidden; overflow-y: auto; list-style: none; }
.dept-list > li { min-width: 0; }
.dept-item { box-sizing: border-box; display: flex; width: 100%; min-width: 0; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid transparent; border-radius: 9px; background: transparent; color: inherit; font-family: inherit; text-align: left; cursor: pointer; }
.dept-item:hover { background: var(--bg-card-soft); }
.dept-item.active { border-color: var(--primary); background: var(--primary-soft); }
.dept-item:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.dept-text { min-width: 0; flex: 1; }
.dept-text strong { display: block; overflow: hidden; color: var(--text-primary); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.dept-text small { color: var(--text-muted); font-size: 11px; }
.dept-badge { padding: 3px 8px; border-radius: 999px; background: var(--bg-card-soft); color: var(--text-muted); font-size: 10px; font-weight: 700; white-space: nowrap; }
.dept-badge.some { background: var(--orange-soft); color: var(--orange); }
.dept-badge.done { background: var(--green-soft); color: var(--green); }
</style>
