<script setup lang="ts">
import type { Person } from '@finance-wolf/shared'

/** The initial of a person in their colour. `soft` is for a list, where a filled one weighs too much. */
withDefaults(
  defineProps<{ person: Person; size?: 'small' | 'medium' | 'large'; soft?: boolean }>(),
  { size: 'medium', soft: false },
)
</script>

<template>
  <span :class="['avatar', `person-${person.toLowerCase()}`, size, { soft }]">{{ person }}</span>
</template>

<style scoped>
.avatar {
  --person: var(--carlos);
  --person-soft: var(--carlos-soft);
  display: grid;
  width: 34px;
  height: 34px;
  flex: none;
  place-items: center;
  border-radius: 50%;
  color: var(--on-fill);
  background: var(--person);
  font-size: var(--font-l);
  font-weight: 700;
}

.person-d {
  --person: var(--dani);
  --person-soft: var(--dani-soft);
}

.small {
  width: 26px;
  height: 26px;
  font-size: var(--font-xs);
}

.large {
  width: 52px;
  height: 52px;
  font-size: var(--font-title);
}

.soft {
  color: var(--person);
  background: var(--person-soft);
}
</style>
