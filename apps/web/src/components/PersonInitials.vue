<script setup lang="ts">
import type { Person } from '@finance-wolf/shared'

/** `large` is for a button; `label` is read instead of the initials, which nothing else names there. */
defineProps<{ people: readonly Person[]; large?: boolean; label?: string }>()
</script>

<template>
  <!-- The initials and colours of the avatars: they identify the person, whoever looks. -->
  <span :class="['initials', { large }]" :role="label ? 'img' : undefined" :aria-label="label">
    <span v-for="person in people" :key="person" :class="['initial', person]" aria-hidden="true">
      {{ person }}
    </span>
  </span>
</template>

<style scoped>
.initials {
  display: inline-flex;
  flex: none;
  align-items: center;
  vertical-align: middle;
}

.initial {
  display: grid;
  width: 18px;
  height: 18px;
  place-items: center;
  border-radius: 50%;
  color: var(--on-fill);
  font-size: var(--font-xs);
  font-weight: 700;
}

.initial + .initial {
  margin-left: -4px;
  box-shadow: 0 0 0 1.5px var(--card);
}

.large .initial {
  width: 28px;
  height: 28px;
  font-size: var(--font-s);
}

.large .initial + .initial {
  margin-left: -8px;
}

.C {
  background: var(--carlos);
}

.D {
  background: var(--dani);
}
</style>
