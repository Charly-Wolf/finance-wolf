<script setup lang="ts">
import { PERSON_NAMES, type Person } from '@finance-wolf/shared'
import AppIcon from './AppIcon.vue'
import PersonAvatar from './PersonAvatar.vue'

defineProps<{
  title: string
  subtitle: string
  person?: Person | undefined
  area?: 'money' | 'bills' | undefined
  /** Given, a close button with this name takes the place of the brand and the avatar. */
  closeLabel?: string | undefined
  /** Given, the avatar is the button that opens the settings. */
  menuLabel?: string | undefined
  /** Given, an arrow with this name takes the place of the brand. */
  backLabel?: string | undefined
  /** Given with `closeLabel`, the violet button of the stars with this name. */
  starsLabel?: string | undefined
  /** The word under that button. */
  starsCaption?: string | undefined
  icon?: 'wallet' | 'list' | 'file' | undefined
}>()
const emit = defineEmits<{ close: []; settings: []; back: []; stars: [] }>()
</script>

<template>
  <header :class="['app-bar', { closable: closeLabel }, area && ['tinted', `area-${area}`]]">
    <div class="brand">
      <button
        v-if="closeLabel"
        type="button"
        class="close"
        data-testid="entry-close"
        :aria-label="closeLabel"
        @click="emit('close')"
      >
        <AppIcon name="close" />
      </button>
      <button
        v-else-if="backLabel"
        type="button"
        class="close back"
        data-testid="back"
        :aria-label="backLabel"
        @click="emit('back')"
      >
        <AppIcon name="chevron" />
      </button>
      <span v-else-if="area" class="area-icon">
        <AppIcon :name="icon ?? (area === 'money' ? 'wallet' : 'file')" />
      </span>
      <img v-else class="brand-mark" :src="'/icon.svg'" alt="" width="40" height="40" />
      <div>
        <h1>{{ title }}</h1>
        <p v-if="subtitle">{{ subtitle }}</p>
      </div>
    </div>
    <button
      v-if="closeLabel && starsLabel"
      type="button"
      class="stars"
      data-testid="open-message"
      :aria-label="starsLabel"
      @click="emit('stars')"
    >
      <span class="stars__circle">
        <AppIcon name="stars" />
        <AppIcon name="pencil" />
      </span>
      <span v-if="starsCaption" class="stars__caption">{{ starsCaption }}</span>
    </button>
    <button
      v-if="person && menuLabel && !closeLabel"
      type="button"
      class="menu"
      data-testid="open-settings"
      :aria-label="`${menuLabel} · ${PERSON_NAMES[person]}`"
      @click="emit('settings')"
    >
      <AppIcon name="gear" />
      <PersonAvatar :person="person" />
    </button>
    <PersonAvatar
      v-else-if="person && !closeLabel"
      :person="person"
      role="img"
      :aria-label="PERSON_NAMES[person]"
    />
  </header>
</template>

<style scoped>
.app-bar {
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(12px + env(safe-area-inset-top)) 20px 12px;
  background: var(--bg);
}

.app-bar.tinted {
  margin-bottom: 12px;
  border-bottom: 2px solid var(--area);
  background: var(--area-soft);
}

.area-icon {
  display: grid;
  width: 40px;
  height: 40px;
  flex: none;
  place-items: center;
  border-radius: var(--radius-control);
  color: var(--on-fill);
  background: var(--area);
}

.tinted h1 {
  color: var(--area);
}

.app-bar.tinted p {
  color: var(--text);
}

.brand {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
}

.brand-mark {
  width: 40px;
  height: 40px;
  flex: none;
}

h1,
p {
  margin: 0;
}

h1 {
  overflow: hidden;
  font-size: var(--font-title);
  font-weight: 750;
  letter-spacing: -0.025em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.close {
  display: grid;
  width: 44px;
  height: 44px;
  flex: none;
  place-items: center;
  margin-left: -12px;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--text);
}

.back :deep(.icon) {
  transform: rotate(180deg);
}

/* The one button in a colour of the logo, with its word under it. */
.stars {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--logo-violet);
  font-size: var(--font-xs);
  font-weight: 700;
}

.stars__circle {
  position: relative;
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border-radius: 50%;
  background: var(--logo-violet);
  color: var(--on-fill);
}

/* One icon at a time, the stars for most of each turn. */
.stars .icon {
  grid-area: 1 / 1;
  opacity: 0;
}

.stars .icon:nth-of-type(1) {
  opacity: 1;
}

/* Drawn here, not written in the button: its name already says "beta". */
.stars__circle::after {
  content: 'BETA';
  position: absolute;
  top: -5px;
  left: -14px;
  border: 1px solid var(--warn);
  border-radius: var(--radius-pill);
  background: var(--warn-soft);
  padding: 1px 6px;
  color: var(--warn-text);
  font-size: var(--font-xs);
  font-weight: 700;
}

@media (prefers-reduced-motion: no-preference) {
  /* In longhands: the build drops the duration of `animation: 5s infinite`. */
  .stars .icon {
    animation-duration: 5s;
    animation-iteration-count: infinite;
  }

  .stars .icon:nth-of-type(1) {
    animation-name: icon-first;
  }

  .stars .icon:nth-of-type(2) {
    animation-name: icon-second;
  }
}

@keyframes icon-first {
  0%,
  75%,
  100% {
    opacity: 1;
    transform: none;
  }

  80%,
  95% {
    opacity: 0;
    transform: scale(0.4) rotate(40deg);
  }
}

@keyframes icon-second {
  0%,
  75%,
  100% {
    opacity: 0;
    transform: scale(0.4) rotate(-40deg);
  }

  80%,
  95% {
    opacity: 1;
    transform: none;
  }
}

/* The avatar opens Ajustes; the gear says where it leads. */
.menu {
  display: flex;
  min-height: 44px;
  flex: none;
  align-items: center;
  gap: 8px;
  padding: 4px 4px 4px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-pill);
  color: var(--text);
  background: var(--card);
}

/* The longest date, "30 septiembre 2026", must fit a narrow phone. */
@media (max-width: 379px) {
  h1 {
    font-size: var(--font-xl);
  }
}

.closable .brand {
  gap: 6px;
}

.closable h1 {
  font-size: var(--font-xl);
}

.app-bar p {
  margin-top: 2px;
  color: var(--muted);
  font-size: var(--font-m);
}
</style>
