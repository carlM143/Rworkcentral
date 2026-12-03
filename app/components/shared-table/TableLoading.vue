<script setup lang="ts">
/**
 * Loading state shown in place of a table while its rows load: the table
 * card with its heading and a spinner, same as the other modules' tables.
 */
withDefaults(defineProps<{
  title?: string
  description?: string
  label?: string
}>(), {
  title: '',
  description: '',
  label: 'Loading records...',
})
</script>

<template>
  <article class="tl-card" aria-busy="true">
    <header v-if="title" class="tl-head">
      <h3>{{ title }}</h3>
      <p v-if="description">{{ description }}</p>
    </header>
    <div class="tl-body" role="status" aria-live="polite">
      <span class="tl-spinner" aria-hidden="true" />
      <strong>{{ label }}</strong>
    </div>
  </article>
</template>

<style scoped>
.tl-card { overflow: hidden; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); box-shadow: var(--shadow); }
.tl-head { padding: 16px 18px; border-bottom: 1px solid var(--border-soft); }
.tl-head h3 { margin: 0; color: var(--text-primary); font-size: 15px; font-weight: 700; }
.tl-head p { margin: 4px 0 0; color: var(--text-muted); font-size: 11.5px; }
.tl-body { display: flex; min-height: 220px; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 24px; color: var(--text-secondary); font-size: 13px; }
.tl-body strong { font-weight: 600; }
.tl-spinner { width: 22px; height: 22px; border: 2px solid var(--border); border-top-color: var(--primary); border-radius: 50%; animation: tl-spin 0.7s linear infinite; }
@keyframes tl-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .tl-spinner { animation: none; } }
</style>