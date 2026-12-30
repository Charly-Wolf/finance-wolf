<script setup lang="ts">
import { BANK_CHECK_DAYS_CHOICES, type BankCheckDays } from '@finance-wolf/shared'
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AccountTiles from '../../components/AccountTiles.vue'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import { useLoad } from '../../composables/useLoad'
import { useResume } from '../../composables/useResume'
import { fetchSettings, putSettings } from '../../lib/api'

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
    days.value = (await putSettings({ bankCheckDays: value })).bankCheckDays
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
    <button ref="row" type="button" class="age-row" data-testid="bank-check-age" @click="start">
      <span>{{ t('more.bankCheckAge.title') }}</span>
      <span class="value">{{ shown }}</span>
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
      <p class="hint">{{ t('more.bankCheckAge.shared') }}</p>
      <p v-if="saveFailed" class="error" role="alert">{{ t('more.bankCheckAge.saveError') }}</p>
      <button class="primary" :disabled="saving">
        {{ t(saving ? 'more.bankCheckAge.saving' : 'more.bankCheckAge.save') }}
      </button>
    </BottomSheet>
  </div>
</template>

<style scoped>
h3,
p {
  margin: 0;
}

h3 {
  font-size: 17px;
}

.age-row {
  display: flex;
  width: 100%;
  min-height: 44px;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  padding: 9px 13px;
  color: var(--text);
  font: inherit;
  font-weight: 650;
  text-align: left;
  cursor: pointer;
}

.value {
  color: var(--muted);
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
  font-size: 13px;
}

.hint {
  color: var(--muted);
  font-size: 11.5px;
}

.error {
  border-radius: 14px;
  background: var(--bad-soft);
  padding: 10px 12px;
  color: #a31d26;
  font-size: 13px;
}

.primary {
  border: 1px solid var(--brand);
  border-radius: 14px;
  background: var(--brand);
  padding: 14px;
  color: #fff;
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

.primary:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
</style>
