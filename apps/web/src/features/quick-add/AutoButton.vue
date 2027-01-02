<script setup lang="ts">
import AppIcon from '../../components/AppIcon.vue'

defineProps<{ label: string; caption: string }>()
</script>

<template>
  <button type="button" class="stars" data-testid="open-message" :aria-label="label">
    <span class="stars__icons">
      <AppIcon name="stars" />
      <AppIcon name="pencil" />
      <AppIcon name="mic" />
    </span>
    {{ caption }}
  </button>
</template>

<style scoped>
/* The one button in a colour of the logo, beside the save button. */
.stars {
  position: relative;
  display: flex;
  width: 68px;
  flex: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--radius-panel);
  background: var(--logo-violet);
  padding: 4px;
  color: var(--on-fill);
  font: inherit;
  font-size: var(--font-xs);
  font-weight: 700;
  cursor: pointer;
}

.stars__icons {
  display: grid;
}

/* One icon at a time. */
.stars .icon {
  grid-area: 1 / 1;
  opacity: 0;
}

.stars .icon:nth-of-type(1) {
  opacity: 1;
}

.stars::after {
  content: 'BETA';
  position: absolute;
  top: -9px;
  left: -6px;
  border: 1px solid var(--warn);
  border-radius: var(--radius-pill);
  background: var(--warn-soft);
  padding: 1px 6px;
  color: var(--warn-text);
  font-size: var(--font-xs);
  font-weight: 700;
}

@media (prefers-reduced-motion: no-preference) {
  /* In longhands: the build drops the duration of `animation: 6s infinite`. */
  .stars .icon {
    animation-name: icon-turn;
    animation-duration: 6s;
    animation-iteration-count: infinite;
  }

  /* 2 s each: a negative delay starts the others further into the loop. */
  .stars .icon:nth-of-type(2) {
    animation-delay: -4s;
  }

  .stars .icon:nth-of-type(3) {
    animation-delay: -2s;
  }
}

@keyframes icon-turn {
  0%,
  28%,
  100% {
    opacity: 1;
    transform: none;
  }

  33% {
    opacity: 0;
    transform: scale(0.4) rotate(40deg);
  }

  95% {
    opacity: 0;
    transform: scale(0.4) rotate(-40deg);
  }
}
</style>
