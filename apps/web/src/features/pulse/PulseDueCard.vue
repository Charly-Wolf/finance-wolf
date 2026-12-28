<script setup lang="ts">
import type { Currency, PulseResponse } from '@finance-wolf/shared'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { formatMoney as money } from '../../lib/money'
import { obligationIcon } from '../../lib/obligationIcon'

defineProps<{ items: PulseResponse['nextDue'] }>()
const emit = defineEmits<{ 'open-obligations': [] }>()
const { t } = useI18n()
const copyFailed = ref(false)

function amountLabel(minor: number | null, currency: Currency): string {
  return minor === null ? t('pulse.amountPending') : money(minor, currency)
}

function dueLabel(status: string): string {
  return t(`obligations.status.${status}`)
}

async function copyReference(reference: string) {
  copyFailed.value = false
  try {
    await navigator.clipboard.writeText(reference)
  } catch {
    copyFailed.value = true
  }
}
</script>

<template>
  <article class="mockup-card upcoming" data-testid="pulse-due-card">
    <h3>
      {{ t('pulse.nextDue') }}
      <button
        type="button"
        class="text-button"
        data-testid="pulse-view-all"
        @click="emit('open-obligations')"
      >
        {{ t('pulse.viewAll') }}
      </button>
    </h3>
    <p v-if="items.length === 0" class="muted">{{ t('pulse.noneDue') }}</p>
    <ul v-else>
      <li v-for="(item, index) in items" :key="item.id">
        <div class="due-main">
          <span :class="['icon-tile', item.status]"
            ><AppIcon :name="obligationIcon(item.label)"
          /></span>
          <div class="due-copy">
            <strong>{{ item.label }}</strong>
            <span
              :class="{
                dangerText: item.status === 'overdue',
                warningText: item.status === 'due-soon',
              }"
            >
              {{ dueLabel(item.status) }} · {{ amountLabel(item.expectedMinor, item.currency) }}
            </span>
          </div>
          <span class="avatar">{{ item.responsible }}</span>
        </div>
        <div v-if="index === 0" class="due-actions">
          <a
            v-if="item.biller.portalUrl"
            class="button"
            :href="item.biller.portalUrl"
            target="_blank"
            rel="noreferrer"
          >
            <AppIcon name="external" />{{ t('pulse.portal') }}
          </a>
          <button
            v-if="item.reference"
            type="button"
            class="button"
            data-testid="pulse-copy-reference"
            @click="copyReference(item.reference)"
          >
            <AppIcon name="copy" />{{ item.reference }}
          </button>
          <button
            type="button"
            class="button primary"
            data-testid="pulse-open-obligations"
            @click="emit('open-obligations')"
          >
            {{ t('pulse.pay') }}
          </button>
        </div>
      </li>
    </ul>
    <p v-if="copyFailed" class="error">{{ t('pulse.copyError') }}</p>
  </article>
</template>

<style scoped src="./pulse.css"></style>

<style scoped>
/* The screen's card padding also reaches this root, so this must outrank it. */
.mockup-card.upcoming {
  padding-bottom: 6px;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  padding: 11px 0;
}

li + li {
  border-top: 1px solid var(--line);
}

.due-main {
  display: flex;
  align-items: center;
  gap: 12px;
}

.icon-tile {
  display: grid;
  width: 40px;
  height: 40px;
  flex: none;
  place-items: center;
  border-radius: 12px;
  color: #475467;
  background: #eef0f3;
}

li .icon-tile.overdue {
  color: #5b50d6;
  background: #ecebfd;
}

li .icon-tile.due-soon {
  color: #1d6fd1;
  background: #e3f1fd;
}

.due-copy {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 3px;
}

.due-copy span {
  color: var(--muted);
  font-size: 12.5px;
}

.due-copy strong {
  font-size: 15px;
}

.avatar {
  display: grid;
  width: 26px;
  height: 26px;
  flex: none;
  place-items: center;
  border-radius: 50%;
  color: var(--carlos);
  background: var(--carlos-soft);
  font-size: 11px;
  font-weight: 700;
}

.due-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  padding-left: 52px;
  flex-wrap: wrap;
}

.button :deep(.icon) {
  width: 15px;
  height: 15px;
}

.text-button {
  border: 0;
  padding: 4px;
  color: var(--brand);
  background: transparent;
  font-size: 11.5px;
  letter-spacing: 0;
  text-transform: none;
}

.dangerText {
  color: var(--bad) !important;
  font-weight: 700;
}

.warningText {
  color: var(--warn) !important;
  font-weight: 700;
}
</style>
