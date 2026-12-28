<script setup lang="ts">
defineProps<{ title: string; subtitle: string; signedIn: boolean }>()
</script>

<template>
  <header class="app-bar">
    <div class="brand">
      <span class="brand-mark">FW</span>
      <div>
        <h1>{{ title }}</h1>
        <p v-if="subtitle">{{ subtitle }}</p>
      </div>
    </div>
    <span v-if="signedIn" class="avatar" role="img" aria-label="Carlos">C</span>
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

.brand {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
}

.brand-mark {
  display: grid;
  width: 34px;
  height: 34px;
  flex: none;
  place-items: center;
  border-radius: 11px;
  color: #fff;
  background: var(--brand);
  font-size: 15px;
  font-weight: 800;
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
</style>
