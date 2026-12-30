<script setup lang="ts">
import { PERSON_NAMES, type Person } from '@finance-wolf/shared'
import AppIcon from './AppIcon.vue'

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
  icon?: 'wallet' | 'list' | 'file' | undefined
}>()
const emit = defineEmits<{ close: []; settings: []; back: [] }>()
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
      v-if="person && menuLabel && !closeLabel"
      type="button"
      class="menu"
      data-testid="open-settings"
      :aria-label="`${menuLabel} · ${PERSON_NAMES[person]}`"
      @click="emit('settings')"
    >
      <AppIcon name="menu" />
      <span :class="['avatar', `person-${person.toLowerCase()}`]">{{ person }}</span>
    </button>
    <span
      v-else-if="person && !closeLabel"
      :class="['avatar', `person-${person.toLowerCase()}`]"
      role="img"
      :aria-label="PERSON_NAMES[person]"
      >{{ person }}</span
    >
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
  border-radius: 12px;
  color: #fff;
  background: var(--area);
}

.tinted h1 {
  color: var(--area);
}

.app-bar.tinted p {
  color: #3f4753;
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
  font-size: 22px;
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
  border-radius: 12px;
  background: transparent;
  color: var(--text);
}

.back :deep(.icon) {
  transform: rotate(180deg);
}

/* The menu lines and the avatar in one pill: it says there is more behind. */
.menu {
  display: flex;
  min-height: 44px;
  flex: none;
  align-items: center;
  gap: 10px;
  padding: 4px 4px 4px 12px;
  border: 1px solid var(--line);
  border-radius: 99px;
  color: var(--text);
  background: var(--card);
  box-shadow: var(--shadow);
}

/* The longest date, "30 septiembre 2026", must fit a narrow phone. */
@media (max-width: 379px) {
  h1 {
    font-size: 19px;
  }
}

.closable .brand {
  gap: 6px;
}

.closable h1 {
  font-size: 18px;
}

.app-bar p {
  margin-top: 2px;
  color: var(--muted);
  font-size: 13px;
}

.avatar {
  display: grid;
  width: 34px;
  height: 34px;
  flex: none;
  place-items: center;
  border-radius: 50%;
  color: var(--carlos);
  background: var(--carlos-soft);
  font-size: 14px;
  font-weight: 700;
}

.avatar.person-d {
  color: var(--dani);
  background: var(--dani-soft);
}
</style>
