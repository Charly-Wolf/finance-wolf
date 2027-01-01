<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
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
const copied = ref<ExampleKey>()

// After the sheet takes the focus for itself.
onMounted(() => nextTick(() => field.value?.focus()))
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

const exampleText = (example: ExampleKey) => t(exampleTextKey(example, me.value))

function write(example: ExampleKey) {
  text.value = exampleText(example)
  showExamples.value = false
  pasteFailed.value = false
}

async function copy(example: ExampleKey) {
  try {
    await navigator.clipboard.writeText(exampleText(example))
    copied.value = example
  } catch {
    copied.value = undefined
  }
}

function submit() {
  // Completar is not on screen while the examples are.
  if (!showExamples.value && props.ready && text.value.trim()) emit('complete')
}
</script>

<template>
  <BottomSheet labelledby="message-title" @close="emit('close')" @submit="submit">
    <div class="head">
      <h2 id="message-title">{{ t('message.title') }}</h2>
      <button type="button" @click="emit('close')">{{ t('entry.close') }}</button>
    </div>
    <textarea
      ref="field"
      v-model="text"
      rows="3"
      data-testid="message-text"
      :aria-label="t('message.title')"
      :placeholder="t('message.placeholder')"
    />
    <p v-if="unread" class="warn" role="alert">{{ t('message.unread') }}</p>
    <p v-if="pasteFailed" class="warn" role="alert">{{ t('message.pasteFailed') }}</p>
    <button v-if="!showExamples" type="button" data-testid="message-paste" @click="paste">
      <AppIcon name="copy" />{{ t('message.paste') }}
    </button>
    <template v-else>
      <h3>{{ t('message.examplesHint') }}</h3>
      <div v-for="example in exampleKeys" :key="example" class="example">
        <button
          type="button"
          class="write"
          :data-testid="`example-${example}`"
          @click="write(example)"
        >
          <b>{{ t(`message.examples.${example}.title`) }}</b>
          <span>{{ exampleText(example) }}</span>
        </button>
        <button type="button" class="copy" :data-testid="`copy-${example}`" @click="copy(example)">
          {{ copied === example ? t('message.copied') : t('message.copy') }}
        </button>
      </div>
    </template>
    <button
      type="button"
      data-testid="message-examples"
      :aria-expanded="showExamples"
      @click="showExamples = !showExamples"
    >
      {{ showExamples ? t('message.hideExamples') : t('message.showExamples') }}
      <span aria-hidden="true">{{ showExamples ? '▴' : '▾' }}</span>
    </button>
    <button
      v-if="!showExamples"
      class="primary"
      data-testid="message-complete"
      :disabled="!ready || !text.trim()"
    >
      {{ t('message.complete') }}
    </button>
  </BottomSheet>
</template>

<style scoped>
.head,
.example {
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
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  padding-right: 4px;
  font-size: var(--font-m);
}

.write {
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  border: 0;
  padding: 8px 0 8px 12px;
  text-align: left;
  font-weight: 400;
}

.write span {
  color: var(--muted);
}

.copy {
  flex: none;
  border: 0;
  color: var(--muted);
}
</style>
