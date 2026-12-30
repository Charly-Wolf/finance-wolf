<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import BottomSheet from './BottomSheet.vue'

defineProps<{ unclear?: boolean | undefined }>()
const emit = defineEmits<{ keep: []; discard: [] }>()
const { t } = useI18n()
</script>

<template>
  <BottomSheet labelledby="discard-title" @close="emit('keep')">
    <h3 id="discard-title">{{ t('entry.discardTitle') }}</h3>
    <p>{{ t(unclear ? 'entry.unclearHint' : 'entry.discardHint') }}</p>
    <button type="button" class="keep" data-testid="discard-keep" @click="emit('keep')">
      {{ t('entry.keep') }}
    </button>
    <button type="button" data-testid="discard-confirm" @click="emit('discard')">
      {{ t('entry.discard') }}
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

p {
  color: var(--muted);
  font-size: 13px;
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

.keep {
  border-color: var(--brand);
  background: var(--brand);
  color: #fff;
}
</style>
