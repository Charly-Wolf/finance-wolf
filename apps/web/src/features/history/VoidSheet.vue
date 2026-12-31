<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import BottomSheet from '../../components/BottomSheet.vue'
import { formatMoney } from '../../lib/money'
import type { HistoryRowModel } from './history'

defineProps<{ row: HistoryRowModel; submitting: boolean; failed: boolean }>()
const emit = defineEmits<{ close: []; submit: [] }>()
const { t } = useI18n()
</script>

<template>
  <BottomSheet
    labelledby="void-title"
    :busy="submitting"
    @close="emit('close')"
    @submit="emit('submit')"
  >
    <h3 id="void-title">{{ t('history.voidTitle') }}</h3>
    <p>
      <strong>{{ row.description }}</strong>
      <template v-for="amount in row.amounts" :key="amount.currency">
        · {{ formatMoney(amount.minor, amount.currency) }}
      </template>
    </p>
    <p class="hint">{{ t('history.voidHint') }}</p>
    <p v-if="row.isOpening" class="opening" role="note">{{ t('history.voidOpeningHint') }}</p>
    <p v-if="row.isPayment" class="hint">{{ t('history.voidPaymentHint') }}</p>
    <p v-if="failed" class="error" role="alert">{{ t('history.voidError') }}</p>
    <button class="confirm" data-testid="void-submit" :disabled="submitting">
      {{ submitting ? t('history.voiding') : t('history.confirmVoid') }}
    </button>
    <button type="button" data-testid="void-cancel" :disabled="submitting" @click="emit('close')">
      {{ t('history.cancel') }}
    </button>
  </BottomSheet>
</template>

<style scoped>
h3,
p {
  margin: 0;
}

h3 {
  font-size: 17px;
}

.hint {
  color: var(--muted);
  font-size: 13px;
}

.opening {
  border-radius: 12px;
  background: var(--warn-soft);
  padding: 10px 12px;
  color: var(--warn-text);
  font-size: 14px;
}

.error {
  border-radius: 12px;
  background: var(--bad-soft);
  padding: 10px 12px;
  color: var(--bad-text);
  font-size: 14px;
}

button {
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  padding: 14px;
  color: var(--text);
  font-size: 15px;
  font-weight: 700;
}

.confirm {
  border-color: var(--bad);
  background: var(--bad);
  color: var(--on-fill);
}
</style>
