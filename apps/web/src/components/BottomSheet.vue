<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useBackClose } from '../composables/useBackStack'

const props = defineProps<{
  labelledby: string
  /** Something is being saved: the sheet stays until it is known how it ended. */
  busy?: boolean
  /** The content names its own missing fields, instead of the browser. */
  novalidate?: boolean
}>()
const emit = defineEmits<{ close: []; submit: [] }>()
const dialog = ref<HTMLFormElement | null>(null)
// A drag that starts in a field and ends on the scrim must not close the sheet.
const pressedScrim = ref(false)

onMounted(() => dialog.value?.focus())
// The button that was pressed is disabled meanwhile and loses the focus, and Escape with it.
watch(
  () => props.busy,
  (busy) => busy && dialog.value?.focus({ preventScroll: true }),
  { flush: 'post' },
)

function close() {
  if (!props.busy) emit('close')
}

useBackClose(close)

function trapFocus(event: KeyboardEvent) {
  const controls = [
    ...(dialog.value?.querySelectorAll<HTMLElement>(
      'a[href], button:not(:disabled), input, select, textarea',
    ) ?? []),
  ]
  const first = controls[0]
  const last = controls.at(-1)
  const active = document.activeElement
  if (event.shiftKey && (active === first || active === dialog.value)) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first?.focus()
  }
}
</script>

<template>
  <div
    class="scrim"
    @pointerdown="pressedScrim = $event.target === $event.currentTarget"
    @click.self="pressedScrim && close()"
  >
    <form
      ref="dialog"
      class="sheet"
      :novalidate="novalidate"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="labelledby"
      tabindex="-1"
      @submit.prevent="emit('submit')"
      @keydown.esc="close"
      @keydown.tab="trapFocus"
    >
      <slot />
    </form>
  </div>
</template>

<style scoped>
.scrim {
  position: absolute;
  z-index: 10;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  background: color-mix(in srgb, var(--text) 42%, transparent);
}

.sheet {
  display: flex;
  max-height: 94%;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  border-radius: 24px 24px 0 0;
  background: var(--card);
  padding: 18px 18px calc(22px + env(safe-area-inset-bottom));
  color: var(--text);
  box-shadow: 0 -8px 30px color-mix(in srgb, var(--text) 12%, transparent);
}

.sheet > :slotted(*) {
  flex: none;
}
</style>
