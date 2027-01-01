<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { MAX_SECONDS, useRecorder } from '../composables/useRecorder'
import AppIcon from './AppIcon.vue'

/** Takes the voice and gives back text; what to do with it is the parent's. */
const emit = defineEmits<{ text: [text: string]; busy: [busy: boolean] }>()
const { t } = useI18n()
const { state, seconds, error, start, stop } = useRecorder((text) => emit('text', text))

const ending = computed(() => state.value === 'recording' && seconds.value >= MAX_SECONDS - 10)
const clock = (value: number) => `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`
const label = computed(() =>
  t(`message.voice.${{ idle: 'record', recording: 'stop', sending: 'sending' }[state.value]}`),
)

watch(
  () => state.value !== 'idle',
  (busy) => emit('busy', busy),
)
</script>

<template>
  <div class="voice">
    <button
      type="button"
      class="mic"
      :class="[state, { ending }]"
      :style="{ '--done': `${(seconds / MAX_SECONDS) * 100}%` }"
      data-testid="voice-button"
      :aria-label="label"
      :aria-disabled="state === 'sending'"
      @click="state === 'recording' ? stop() : start()"
    >
      <span class="face">
        <span v-if="state === 'recording'" class="square" />
        <AppIcon v-else name="mic" />
      </span>
    </button>
    <template v-if="state === 'recording'">
      <p class="elapsed" :class="{ ending }">
        {{ clock(seconds) }} <span class="hint">/ {{ clock(MAX_SECONDS) }}</span>
      </p>
      <p v-if="ending" class="warn" role="alert">{{ t('message.voice.ending') }}</p>
      <p v-else class="hint">{{ t('message.voice.tapToStop') }}</p>
    </template>
    <p v-else-if="state === 'sending'" class="hint" role="status">
      <b>{{ t('message.voice.sending') }}</b>
    </p>
    <template v-else>
      <p class="hint">
        <b>{{ t('message.voice.tapToTalk') }}</b> {{ t('message.voice.limit') }}
      </p>
      <p v-if="error" class="warn" role="alert">{{ t(`message.voice.errors.${error}`) }}</p>
    </template>
  </div>
</template>

<style scoped>
.voice {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

p {
  margin: 0;
}

.mic {
  --ring: var(--logo-violet);

  width: 140px;
  height: 140px;
  align-self: center;
  border: 0;
  border-radius: 50%;
  background: none;
  padding: 6px;
  cursor: pointer;
}

.face {
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
  border-radius: 50%;
  background: var(--logo-violet);
  color: var(--on-fill);
}

.face .icon {
  width: 56px;
  height: 56px;
}

.recording {
  background: conic-gradient(var(--ring) var(--done), var(--line) 0);
}

.recording .face {
  background: var(--bad-text);
}

.ending {
  --ring: var(--warn);
}

.square {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-control);
  background: currentColor;
}

.sending {
  background: conic-gradient(var(--ring) 25%, var(--line) 0);
  cursor: default;
  animation: turn 1s linear infinite;
}

.sending .face {
  animation: turn 1s linear infinite reverse;
}

@keyframes turn {
  to {
    transform: rotate(1turn);
  }
}

@media (prefers-reduced-motion: reduce) {
  .sending,
  .sending .face {
    animation: none;
  }
}

.hint {
  color: var(--muted);
  font-size: var(--font-m);
  text-align: center;
}

.elapsed {
  font-size: var(--font-xl);
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  text-align: center;
}

.elapsed.ending {
  color: var(--warn-text);
}

.warn {
  border: 1px solid var(--warn);
  border-radius: var(--radius-control);
  background: var(--warn-soft);
  padding: 10px 12px;
  color: var(--warn-text);
  font-size: var(--font-m);
}
</style>
