<script setup lang="ts">
import { editAmount, type AmountEdit } from '../lib/amountInput'

// Classes, test ids and listeners fall through to the input.
const model = defineModel<string | undefined>()

function kindOf(event: Event): AmountEdit['kind'] {
  const { inputType = '', data } = event as InputEvent
  if (inputType === 'deleteContentForward') return 'delete-forward'
  if (inputType.startsWith('delete')) return 'delete-back'
  // One character is a key; more is a paste or a fill.
  return inputType.startsWith('insert') && data?.length === 1 ? 'type' : 'replace'
}

let selection: [number, number] | undefined

function onBeforeInput(event: Event) {
  const { selectionStart, selectionEnd } = event.target as HTMLInputElement
  selection =
    selectionStart === null || selectionEnd === null ? undefined : [selectionStart, selectionEnd]
}

function onInput(event: Event) {
  const input = event.target as HTMLInputElement
  const next = editAmount(model.value ?? '', {
    text: input.value,
    caret: input.selectionStart ?? input.value.length,
    kind: kindOf(event),
    selection,
  })
  selection = undefined
  // Written here too: the model may not change, and then Vue leaves the input alone.
  input.value = next.text
  input.setSelectionRange(next.caret, next.caret)
  model.value = next.text
}
</script>

<template>
  <input
    :value="model"
    inputmode="decimal"
    autocomplete="off"
    @beforeinput="onBeforeInput"
    @input="onInput"
  />
</template>
