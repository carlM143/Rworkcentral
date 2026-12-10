<script setup lang="ts">
import { ArrowDown, ArrowUp, CornerDownLeft, FileText, History, Search, UserRound, X } from 'lucide-vue-next'
import { ADMIN_MENU, SYSTEM_MENU } from '~/utils/adminAccess'

interface PageHit { kind: 'page', key: string, label: string, group: string | null, to: string, icon: unknown }
interface EmployeeHit { kind: 'employee', key: string, id: number, emp_id: string, name: string, department: string | null, active: boolean }
type Hit = PageHit | EmployeeHit

const auth = useAuth()
const { $api } = useNuxtApp()

const open = ref(false)
const query = ref('')
const active = ref(0)
const input = ref<HTMLInputElement | null>(null)
const listEl = ref<HTMLElement | null>(null)

const isMac = ref(false)
onMounted(() => { isMac.value = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) })

// ---------- pages from the sidebar (only what the user may open) ----------
const allowedPages = computed<PageHit[]>(() =>
  [...ADMIN_MENU, ...SYSTEM_MENU].flatMap((item) => {
    const own: PageHit[] = item.to && (!item.access || auth.canAny(item.access.module, item.access.names))
      ? [{ kind: 'page', key: item.to, label: item.label, group: null, to: item.to, icon: item.icon }]
      : []
    const kids: PageHit[] = (item.children ?? [])
      .filter(c => auth.canAny(c.access.module, c.access.names))
      .map(c => ({ kind: 'page', key: c.to, label: c.label, group: item.label, to: c.to, icon: item.icon }))
    return [...own, ...kids]
  }),
)

const words = computed(() => query.value.trim().toLowerCase().split(/\s+/).filter(Boolean))

const pageHits = computed(() => {
  if (!words.value.length) return []
  return allowedPages.value
    .map((p) => {
      const label = p.label.toLowerCase()
      const hay = `${label} ${(p.group ?? '').toLowerCase()} ${p.to.toLowerCase()}`
      if (!words.value.every(w => hay.includes(w))) return null
      const score = label.startsWith(words.value[0]!) ? 0 : label.includes(words.value[0]!) ? 1 : 2
      return { p, score }
    })
    .filter((x): x is { p: PageHit, score: number } => x !== null)
    .sort((a, b) => a.score - b.score || a.p.label.localeCompare(b.p.label))
    .slice(0, 7)
    .map(x => x.p)
})

// ---------- recent pages ----------
const RECENT_KEY = 'rwc-admin-search-recent'
const recent = ref<string[]>([])
const readRecent = () => {
  try { recent.value = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]') } catch { recent.value = [] }
}
const remember = (to: string) => {
  recent.value = [to, ...recent.value.filter(r => r !== to)].slice(0, 5)
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent.value)) } catch { /* ignore */ }
}
const recentHits = computed(() =>
  recent.value.map(to => allowedPages.value.find(p => p.to === to)).filter((p): p is PageHit => !!p),
)

// ---------- employees (backend) ----------
const canSearchEmployees = computed(() => auth.canAny('employees', ['directory.view']))
const employeeHits = ref<EmployeeHit[]>([])
const searchingEmployees = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
let seq = 0

watch(query, (q) => {
  active.value = 0
  clearTimeout(timer)
  const term = q.trim()
  if (!canSearchEmployees.value || term.length < 2) {
    employeeHits.value = []
    searchingEmployees.value = false
    return
  }
  searchingEmployees.value = true
  const mine = ++seq
  timer = setTimeout(async () => {
    try {
      const res = await $api<{ data: Omit<EmployeeHit, 'kind' | 'key'>[] }>('/admin/global-search/employees', { query: { q: term } })
      if (mine !== seq) return
      employeeHits.value = res.data.map(e => ({ ...e, kind: 'employee', key: `emp-${e.id}` }))
    } catch {
      if (mine === seq) employeeHits.value = []
    } finally {
      if (mine === seq) searchingEmployees.value = false
    }
  }, 250)
})

// ---------- sections + keyboard ----------
const sections = computed(() => {
  if (!words.value.length) {
    return [
      ...(recentHits.value.length ? [{ title: 'Recent', items: recentHits.value as Hit[] }] : []),
      { title: 'Go to', items: allowedPages.value.slice(0, recentHits.value.length ? 4 : 8) as Hit[] },
    ]
  }
  return [
    ...(pageHits.value.length ? [{ title: 'Pages', items: pageHits.value as Hit[] }] : []),
    ...(employeeHits.value.length ? [{ title: 'Employees', items: employeeHits.value as Hit[] }] : []),
  ]
})
const flat = computed(() => sections.value.flatMap(s => s.items))
const indexOf = (hit: Hit) => flat.value.findIndex(h => h.key === hit.key)

const move = (step: number) => {
  if (!flat.value.length) return
  active.value = (active.value + step + flat.value.length) % flat.value.length
  nextTick(() => listEl.value?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' }))
}

const choose = async (hit?: Hit) => {
  if (!hit) return
  close()
  if (hit.kind === 'page') {
    remember(hit.to)
    await navigateTo(hit.to)
  } else {
    // Employee Directory opens filtered to this employee.
    await navigateTo({ path: '/admin/employees', query: { search: hit.emp_id || hit.name } })
  }
}

const show = async () => {
  readRecent()
  query.value = ''
  active.value = 0
  open.value = true
  await nextTick()
  input.value?.focus()
}
const close = () => { open.value = false }

const onInputKey = (e: KeyboardEvent) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); move(1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1) }
  else if (e.key === 'Enter') { e.preventDefault(); void choose(flat.value[active.value]) }
  else if (e.key === 'Escape') { e.preventDefault(); close() }
}

// Ctrl/⌘ + K anywhere; "/" when not typing in a field.
const onGlobalKey = (e: KeyboardEvent) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    open.value ? close() : void show()
    return
  }
  const t = e.target as HTMLElement | null
  const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
  if (e.key === '/' && !typing && !open.value) {
    e.preventDefault()
    void show()
  }
}
onMounted(() => window.addEventListener('keydown', onGlobalKey))
onBeforeUnmount(() => { window.removeEventListener('keydown', onGlobalKey); clearTimeout(timer) })

// Close when the page changes (e.g. browser back).
const route = useRoute()
watch(() => route.fullPath, close)

// Bold the typed words in a label.
const mark = (text: string) => {
  const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
  let out = esc(text)
  for (const w of words.value) {
    const re = new RegExp(`(${esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig')
    out = out.replace(re, '<mark>$1</mark>')
  }
  return out
}
</script>

<template>
  <button type="button" class="search-box gs-trigger" aria-label="Search pages and employees" @click="show">
    <Search :size="19" class="search-icon" />
    <span class="gs-placeholder">Search employees, features...</span>
    <kbd>{{ isMac ? '⌘ K' : 'Ctrl K' }}</kbd>
  </button>

  <Teleport to="body">
    <Transition name="gs-fade">
      <div v-if="open" class="gs-overlay" @mousedown.self="close">
        <div class="gs-panel" role="dialog" aria-modal="true" aria-label="Search">
          <div class="gs-input-row">
            <Search :size="18" class="gs-input-icon" />
            <input
              ref="input"
              v-model="query"
              type="text"
              class="gs-input"
              :placeholder="canSearchEmployees ? 'Search a page, employee name or ID…' : 'Search a page…'"
              autocomplete="off"
              spellcheck="false"
              role="combobox"
              aria-expanded="true"
              aria-controls="gs-results"
              @keydown="onInputKey"
            >
            <span v-if="searchingEmployees" class="gs-spinner" aria-label="Searching" />
            <button type="button" class="gs-close" aria-label="Close" @click="close"><X :size="16" /></button>
          </div>

          <div id="gs-results" ref="listEl" class="gs-results" role="listbox">
            <template v-for="section in sections" :key="section.title">
              <p class="gs-section">{{ section.title }}</p>
              <button
                v-for="hit in section.items"
                :key="hit.key"
                type="button"
                class="gs-item"
                role="option"
                :data-active="indexOf(hit) === active"
                :aria-selected="indexOf(hit) === active"
                @mousemove="active = indexOf(hit)"
                @click="choose(hit)"
              >
                <template v-if="hit.kind === 'page'">
                  <span class="gs-icon">
                    <History v-if="section.title === 'Recent'" :size="16" />
                    <component :is="hit.icon || FileText" v-else :size="16" />
                  </span>
                  <span class="gs-text">
                    <strong v-html="mark(hit.label)" />
                    <small>{{ hit.group ? `${hit.group} › ${hit.label}` : hit.to }}</small>
                  </span>
                  <span class="gs-tag">Page</span>
                </template>
                <template v-else>
                  <span class="gs-icon gs-icon--emp"><UserRound :size="16" /></span>
                  <span class="gs-text">
                    <strong v-html="mark(hit.name)" />
                    <small>{{ hit.emp_id }}{{ hit.department ? ` · ${hit.department}` : '' }}</small>
                  </span>
                  <span class="gs-tag" :class="{ 'gs-tag--off': !hit.active }">{{ hit.active ? 'Employee' : 'Inactive' }}</span>
                </template>
              </button>
            </template>

            <div v-if="words.length && !flat.length && !searchingEmployees" class="gs-empty">
              <Search :size="22" />
              <p>No results for “{{ query.trim() }}”</p>
              <small>Try another word, an employee ID, or a page name like “payroll”.</small>
            </div>
          </div>

          <div class="gs-footer">
            <span><kbd><ArrowUp :size="11" /></kbd><kbd><ArrowDown :size="11" /></kbd> move</span>
            <span><kbd><CornerDownLeft :size="11" /></kbd> open</span>
            <span><kbd>Esc</kbd> close</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.gs-trigger { cursor: pointer; text-align: left; font: inherit; }
.gs-trigger:hover { border-color: #8fb4ff; }
.gs-placeholder { flex: 1; margin-left: 9px; overflow: hidden; color: var(--text-muted); font-size: 13px; white-space: nowrap; text-overflow: ellipsis; }

.gs-overlay { position: fixed; inset: 0; z-index: 2000; display: flex; justify-content: center; align-items: flex-start; padding: 12vh 16px 16px; background: rgba(5, 10, 20, .55); backdrop-filter: blur(3px); }
.gs-panel { display: flex; flex-direction: column; width: min(620px, 100%); max-height: 70vh; overflow: hidden; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-card); color: var(--text-primary); box-shadow: 0 24px 60px rgba(0, 0, 0, .35); }

.gs-input-row { display: flex; align-items: center; gap: 10px; padding: 0 14px; border-bottom: 1px solid var(--border); }
.gs-input-icon { flex-shrink: 0; color: var(--primary); }
.gs-input { flex: 1; height: 54px; border: 0; outline: 0; background: transparent; color: var(--text-primary); font-size: 15px; }
.gs-input::placeholder { color: var(--text-muted); }
.gs-close { display: grid; place-items: center; width: 28px; height: 28px; border: 1px solid var(--border); border-radius: 7px; background: var(--bg-card-soft); color: var(--text-muted); cursor: pointer; }
.gs-close:hover { color: var(--text-primary); }
.gs-spinner { width: 16px; height: 16px; border: 2px solid var(--border); border-top-color: var(--primary); border-radius: 50%; animation: gs-spin .7s linear infinite; }
@keyframes gs-spin { to { transform: rotate(360deg); } }

.gs-results { flex: 1; overflow-y: auto; padding: 6px 8px 10px; }
.gs-section { margin: 10px 8px 6px; color: var(--text-muted); font-size: 10px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; }
.gs-item { display: flex; align-items: center; gap: 12px; width: 100%; padding: 9px 10px; border: 0; border-radius: 9px; background: transparent; color: inherit; text-align: left; cursor: pointer; }
.gs-item[data-active="true"] { background: var(--primary-soft); box-shadow: inset 3px 0 0 var(--primary); }
.gs-icon { display: grid; flex-shrink: 0; place-items: center; width: 32px; height: 32px; border-radius: 8px; background: var(--bg-card-soft); color: var(--primary); }
.gs-icon--emp { color: var(--green); }
.gs-text { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 2px; }
.gs-text strong { overflow: hidden; font-size: 13px; font-weight: 600; white-space: nowrap; text-overflow: ellipsis; }
.gs-text strong :deep(mark) { padding: 0 1px; border-radius: 3px; background: rgba(36, 107, 253, .22); color: inherit; }
.gs-text small { overflow: hidden; color: var(--text-muted); font-size: 11px; white-space: nowrap; text-overflow: ellipsis; }
.gs-tag { flex-shrink: 0; padding: 2px 8px; border: 1px solid var(--border); border-radius: 999px; color: var(--text-muted); font-size: 10px; font-weight: 600; }
.gs-tag--off { border-color: rgba(239, 68, 68, .35); color: var(--red); }

.gs-empty { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 34px 16px; color: var(--text-muted); text-align: center; }
.gs-empty p { margin: 4px 0 0; color: var(--text-primary); font-size: 14px; font-weight: 600; }
.gs-empty small { font-size: 12px; }

.gs-footer { display: flex; gap: 16px; padding: 9px 14px; border-top: 1px solid var(--border); background: var(--bg-card-soft); color: var(--text-muted); font-size: 11px; }
.gs-footer span { display: inline-flex; align-items: center; gap: 4px; }
.gs-footer kbd { display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 5px; border: 1px solid var(--border); border-radius: 5px; background: var(--bg-card); font-size: 10px; font-family: inherit; }

.gs-fade-enter-active, .gs-fade-leave-active { transition: opacity .15s ease; }
.gs-fade-enter-from, .gs-fade-leave-to { opacity: 0; }

@media (max-width: 640px) {
  .gs-overlay { padding: 8px; }
  .gs-panel { max-height: calc(100vh - 16px); }
  .gs-footer { display: none; }
}
</style>