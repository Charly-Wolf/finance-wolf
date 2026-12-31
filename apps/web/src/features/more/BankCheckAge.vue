<script setup lang="ts">
import { BANK_CHECK_DAYS_CHOICES, type BankCheckDays } from '@finance-wolf/shared'
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AccountTiles from '../../components/AccountTiles.vue'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import { useLoad } from '../../composables/useLoad'
import { useResume } from '../../composables/useResume'
import { saveSettings } from '../../composables/useSettings'
import { fetchSettings } from '../../lib/api'

const { t } = useI18n()
const days = ref<BankCheckDays>()
const open = ref(false)
const chosen = ref('')
const saving = ref(false)
const saveFailed = ref(false)
const row = ref<HTMLButtonElement | null>(null)
/** A read that started before a save ended may still hold the old value. */
let saves = 0

const { loadFailed, load, refresh } = useLoad(async (isCurrent) => {
  const before = saves
  const settings = await fetchSettings()
  if (isCurrent() && before === saves) days.value = settings.bankCheckDays
})
onMounted(load)
useResume(refresh)

const key = (value: BankCheckDays) => String(value ?? 'never')

function label(value: BankCheckDays): string {
  return value === null
    ? t('more.bankCheckAge.never')
    : t('more.bankCheckAge.days', { days: value })
}

const options = computed(() =>
  BANK_CHECK_DAYS_CHOICES.map((value) => ({ id: key(value), label: label(value) })),
)

const shown = computed(() => {
  if (days.value !== undefined) return label(days.value)
  return loadFailed.value ? t('more.bankCheckAge.unread') : '…'
})

/** Without the stored value the sheet would offer a guess, so it reads again instead. */
function start() {
  if (days.value === undefined) {
    if (loadFailed.value) void load()
    return
  }
  chosen.value = key(days.value)
  saveFailed.value = false
  open.value = true
}

function hide() {
  open.value = false
  void nextTick(() => row.value?.focus())
}

function close() {
  if (!saving.value) hide()
}

async function save() {
  const value = BANK_CHECK_DAYS_CHOICES.find((candidate) => key(candidate) === chosen.value)
  if (saving.value || value === undefined) return
  saving.value = true
  saveFailed.value = false
  try {
    await saveSettings({ bankCheckDays: value })
    days.value = value
    saves += 1
    hide()
  } catch {
    saveFailed.value = true
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <button ref="row" type="button" class="row" data-testid="bank-check-age" @click="start">
      <span class="ic"><AppIcon name="clock" /></span>
      <span class="txt">
        <b>{{ t('more.bankCheckAge.row') }}</b>
        <small>{{ t('more.bankCheckAge.rowAbout') }}</small>
      </span>
      <span class="value">{{ shown }}</span>
      <AppIcon name="chevron" class="chevron" />
    </button>
    <BottomSheet
      v-if="open"
      labelledby="bank-check-age-title"
      :busy="saving"
      @close="close"
      @submit="save"
    >
      <div class="heading">
        <h3 id="bank-check-age-title">{{ t('more.bankCheckAge.title') }}</h3>
        <button
          type="button"
          class="close"
          :aria-label="t('more.bankCheckAge.close')"
          @click="close"
        >
          <AppIcon name="close" />
        </button>
      </div>
      <p class="about">{{ t('more.bankCheckAge.about') }}</p>
      <AccountTiles
        v-model="chosen"
        name="bank-check-days"
        :legend="t('more.bankCheckAge.after')"
        :options="options"
      />
      <p class="hint">{{ t('more.bankCheckAge.personal') }}</p>
      <p v-if="saveFailed" class="error" role="alert">{{ t('more.bankCheckAge.saveError') }}</p>
      <button class="primary" :disabled="saving">
        {{ t(saving ? 'more.bankCheckAge.saving' : 'more.bankCheckAge.save') }}
      </button>
    </BottomSheet>
  </div>
</template>

<style scoped src="./rows.css"></style>

<style scoped>
h3,
p {
  margin: 0;
}

h3 {
  font-size: var(--font-xl);
}

.value {
  color: var(--muted);
  font-size: var(--font-m);
  white-space: nowrap;
}

.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.close {
  display: grid;
  min-width: 44px;
  min-height: 44px;
  place-items: center;
  border: 0;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

.about {
  color: var(--muted);
  font-size: var(--font-m);
}

.hint {
  color: var(--muted);
  font-size: var(--font-s);
}

.error {
  border-radius: var(--radius-panel);
  background: var(--bad-soft);
  padding: 10px 12px;
  color: var(--bad-text);
  font-size: var(--font-m);
}

.primary {
  border: 1px solid var(--brand);
  border-radius: var(--radius-panel);
  background: var(--brand);
  padding: 14px;
  color: var(--on-fill);
  font: inherit;
  font-size: var(--font-l);
  font-weight: 700;
  cursor: pointer;
}

.primary:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
</style>
