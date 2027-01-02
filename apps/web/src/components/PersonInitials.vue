<script setup lang="ts">
import type { Person } from '@finance-wolf/shared'

defineProps<{ people: readonly Person[] }>()
</script>

<template>
  <!-- The initials and colours of the avatars: they identify the person, whoever looks. -->
  <span class="initials">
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

.C {
  background: var(--carlos);
}

.D {
  background: var(--dani);
}
</style>
