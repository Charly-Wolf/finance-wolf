<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import VoiceRecorder from '../../components/VoiceRecorder.vue'
import { useViewer } from '../../composables/useViewer'
import { exampleKeys, exampleTextKey, type ExampleKey } from './examples'

const props = defineProps<{
  /** False until the accounts are read: a message cannot be matched to them before. */
  ready: boolean
  /** The last text tried held no movement. */
  unread: boolean
}>()
const emit = defineEmits<{ close: []; complete: []; edit: [] }>()
const text = defineModel<string>({ required: true })
const { t } = useI18n()
const field = ref<HTMLTextAreaElement | null>(null)
const { me } = useViewer()
const showExamples = ref(false)
const pasteFailed = ref(false)

/** A recording is on its way to the field. */
const recording = ref(false)
watch(text, () => emit('edit'))

/** Read only on this tap; the phone may refuse, and pasting in the field still works. */
async function paste() {
  pasteFailed.value = false
  try {
    const copied = await navigator.clipboard.readText()
    // An image reads as no text: what was typed must not go.
    if (!copied) throw new Error('Nothing to paste')
    text.value = copied
  } catch {
    pasteFailed.value = true
    field.value?.focus()
  }
}

function say(said: string) {
  text.value = said
  showExamples.value = false
  pasteFailed.value = false
}

const exampleText = (example: ExampleKey) => t(exampleTextKey(example, me.value))

const write = (example: ExampleKey) => say(exampleText(example))

function submit() {
  // Completar is not on screen while the examples are, nor while recording.
  if (!showExamples.value && !recording.value && props.ready && text.value.trim()) emit('complete')
}
</script>

<template>
  <BottomSheet labelledby="message-title" @close="emit('close')" @submit="submit">
    <div class="head">
      <h2 id="message-title">{{ t('message.title') }}</h2>
      <button type="button" @click="emit('close')">{{ t('entry.close') }}</button>
    </div>
    <VoiceRecorder @text="say" @busy="recording = $event" />
    <textarea
      ref="field"
      v-model="text"
      rows="3"
      :readonly="recording"
      data-testid="message-text"
      :aria-label="t('message.title')"
      :placeholder="t('message.placeholder')"
    />
    <p v-if="unread" class="warn" role="alert">{{ t('message.unread') }}</p>
    <p v-if="pasteFailed" class="warn" role="alert">{{ t('message.pasteFailed') }}</p>
    <button
      v-if="!showExamples && !recording"
      type="button"
      data-testid="message-paste"
      @click="paste"
    >
      <AppIcon name="copy" />{{ t('message.paste') }}
    </button>
    <template v-else-if="!recording">
      <h3>{{ t('message.examplesHint') }}</h3>
      <button
        v-for="example in exampleKeys"
        :key="example"
        type="button"
        class="example"
        :data-testid="`example-${example}`"
        @click="write(example)"
      >
        <span class="example__words">
          <b>{{ t(`message.examples.${example}.title`) }}</b>
          <span>{{ exampleText(example) }}</span>
        </span>
        <AppIcon name="insert" />
      </button>
    </template>
    <button
      v-if="!recording"
      type="button"
      data-testid="message-examples"
      :aria-expanded="showExamples"
      @click="showExamples = !showExamples"
    >
      {{ showExamples ? t('message.hideExamples') : t('message.showExamples') }}
      <span aria-hidden="true">{{ showExamples ? '▴' : '▾' }}</span>
    </button>
    <button
      v-if="!showExamples && !recording"
      class="primary"
      data-testid="message-complete"
      :disabled="!ready || !text.trim()"
    >
      {{ t('message.complete') }}
    </button>
  </BottomSheet>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

h2,
h3,
p {
  margin: 0;
}

h2 {
  font-size: var(--font-xl);
}

h3 {
  color: var(--muted);
  font-size: var(--font-s);
}

textarea {
  min-height: 96px;
  resize: vertical;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 10px 12px;
  color: var(--text);
  font: inherit;
  font-size: var(--font-l);
}

textarea:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px var(--brand-soft);
  outline: none;
}

button {
  display: flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 8px 14px;
  color: var(--text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

button:disabled {
  cursor: default;
  opacity: 0.6;
}

.primary {
  border-color: var(--brand);
  background: var(--brand);
  color: var(--on-fill);
}

.warn {
  border: 1px solid var(--warn);
  border-radius: var(--radius-control);
  background: var(--warn-soft);
  padding: 10px 12px;
  color: var(--warn-text);
  font-size: var(--font-m);
}

.example {
  justify-content: space-between;
  padding: 8px 12px;
  font-size: var(--font-m);
  font-weight: 400;
  text-align: left;
}

.example__words {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.example__words span {
  color: var(--muted);
}

.example .icon {
  flex: none;
  color: var(--brand);
}
</style>
