<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import BottomSheet from './BottomSheet.vue'

defineProps<{
  unclear?: boolean | undefined
  /** A correction is being closed, not a new movement. */
  edit?: boolean
}>()
const emit = defineEmits<{ keep: []; discard: [] }>()
const { t } = useI18n()
</script>

<template>
  <BottomSheet labelledby="discard-title" @close="emit('keep')">
    <h3 id="discard-title">{{ t(edit ? 'history.discardTitle' : 'entry.discardTitle') }}</h3>
    <p v-if="unclear">{{ t('entry.unclearHint') }}</p>
    <p v-else>{{ t(edit ? 'history.discardHint' : 'entry.discardHint') }}</p>
    <button type="button" class="keep" data-testid="discard-keep" @click="emit('keep')">
      {{ t(edit ? 'history.keep' : 'entry.keep') }}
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
  font-size: var(--font-xl);
}

p {
  color: var(--muted);
  font-size: var(--font-m);
}

button {
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--card);
  padding: 14px;
  color: var(--text);
  font-size: var(--font-l);
  font-weight: 700;
}

.keep {
  border-color: var(--brand);
  background: var(--brand);
  color: var(--on-fill);
}
</style>
