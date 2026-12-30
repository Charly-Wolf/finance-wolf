<script setup lang="ts">
import AppIcon from './AppIcon.vue'

/** Hides or shows the card it sits in the corner of. */
defineProps<{ hidden: boolean; label: string }>()
const emit = defineEmits<{ toggle: [] }>()
</script>

<template>
  <button type="button" class="eye" :aria-label="label" @click="emit('toggle')">
    <AppIcon :name="hidden ? 'eyeOff' : 'eye'" />
  </button>
</template>

<style scoped>
.eye {
  position: absolute;
  z-index: 1;
  top: 4px;
  right: 4px;
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border: 0;
  background: none;
  color: inherit;
}

.icon {
  width: 24px;
  height: 24px;
}
</style>
