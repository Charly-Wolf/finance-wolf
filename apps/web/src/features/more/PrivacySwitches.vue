<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { loadSettings, saveSettings, useSettings } from '../../composables/useSettings'

const { t } = useI18n()
const { settings, loadFailed } = useSettings()
/** What was just tapped, shown while it is saved. */
const pending = ref<{ hideDollars?: boolean; hidePesos?: boolean }>({})
const saving = ref(false)
const failed = ref(false)

const switches = computed(() =>
  (
    [
      { key: 'hideDollars', card: 'dollars', icon: 'dollar' },
      { key: 'hidePesos', card: 'pesos', icon: 'wallet' },
    ] as const
  ).map((row) => ({ ...row, on: pending.value[row.key] ?? settings.value?.[row.key] })),
)

async function flip(key: 'hideDollars' | 'hidePesos', on: boolean) {
  if (saving.value) return
  saving.value = true
  failed.value = false
  pending.value = { [key]: !on }
  try {
    await saveSettings({ [key]: !on })
  } catch {
    failed.value = true
  } finally {
    pending.value = {}
    saving.value = false
  }
}

onMounted(loadSettings)
</script>

<template>
  <div>
    <button
      v-for="row in switches"
      :key="row.key"
      type="button"
      class="row"
      role="switch"
      :aria-checked="row.on ?? false"
      :disabled="row.on === undefined"
      :data-testid="`setting-hide-${row.card}`"
      @click="row.on !== undefined && flip(row.key, row.on)"
    >
      <span class="ic"><AppIcon :name="row.icon" /></span>
      <span class="txt">
        <b>{{ t(`more.hide.${row.card}`) }}</b>
        <small>{{ t('more.hide.how') }}</small>
      </span>
      <span :class="['switch', { on: row.on }]" aria-hidden="true" />
    </button>
    <p v-if="failed" class="error" role="alert">{{ t('more.saveError') }}</p>
    <div v-if="loadFailed && !settings" class="error unread" role="alert">
      <span>{{ t('more.unread') }}</span>
      <button type="button" data-testid="settings-retry" @click="loadSettings">
        {{ t('more.retry') }}
      </button>
    </div>
  </div>
</template>

<style scoped src="./rows.css"></style>

<style scoped>
.row + .row {
  border-top: 1px solid var(--line);
}

.row:disabled {
  cursor: default;
  opacity: 0.6;
}

.switch {
  position: relative;
  width: 50px;
  height: 30px;
  flex: none;
  border-radius: var(--radius-pill);
  background: var(--muted);
}

.switch::after {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--card);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--text) 30%, transparent);
  content: '';
  transition: left 0.15s;
}

.switch.on {
  background: var(--brand);
}

.switch.on::after {
  left: 23px;
}

.error {
  margin: 0;
  background: var(--bad-soft);
  padding: 10px 14px;
  color: var(--bad-text);
  font-size: var(--font-m);
}

.unread {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.unread button {
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 6px 12px;
}
</style>
