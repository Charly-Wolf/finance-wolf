<script setup lang="ts">
import type { Person } from '@finance-wolf/shared'
import PersonInitials from './PersonInitials.vue'

/** What a "for whom" button shows: the initials and what that choice does, on one line. */
defineProps<{ people: readonly Person[]; name: string }>()
</script>

<template>
  <span class="person-choice">
    <PersonInitials :people="people" :label="name" large />
    <small><slot /></small>
  </span>
</template>

<style scoped>
/* A longer text, as each one's dollars, goes under the initials. */
.person-choice {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-content: center;
  align-items: center;
  justify-content: center;
  gap: 2px 6px;
  text-align: center;
}

small {
  color: var(--muted);
  font-size: var(--font-s);
}
</style>
