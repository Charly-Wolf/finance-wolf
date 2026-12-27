<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchHealth, type Health } from './health'
import { locales, type Locale } from './i18n'
import QuickAdd from './QuickAdd.vue'

const { t, locale } = useI18n()
const health = ref<Health | null>(null)
const unreachable = ref(false)

onMounted(async () => {
  try {
    health.value = await fetchHealth()
  } catch {
    unreachable.value = true
  }
})

function setLocale(next: Locale) {
  locale.value = next
  localStorage.setItem('locale', next)
}
</script>

<template>
  <main>
    <h1>{{ t('title') }}</h1>
    <nav>
      <button
        v-for="code in locales"
        :key="code"
        :data-testid="`locale-${code}`"
        :aria-pressed="locale === code"
        @click="setLocale(code)"
      >
        {{ t(`language.${code}`) }}
      </button>
    </nav>
    <QuickAdd />
    <section class="health">
      <h2>{{ t('health.heading') }}</h2>
      <p v-if="unreachable">{{ t('health.unreachable') }}</p>
      <ul v-else-if="health">
        <li>{{ t('health.api', { status: health.status }) }}</li>
        <li>{{ t('health.db', { status: health.db }) }}</li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
main {
  min-height: 100vh;
  background: #f4f5f7;
  padding: 20px 16px 32px;
  font-family:
    Inter,
    Roboto,
    system-ui,
    -apple-system,
    'Segoe UI',
    sans-serif;
}

h1 {
  margin: 0;
  text-align: center;
  font-size: 1rem;
}

nav {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin: 10px 0 20px;
}

nav button {
  border: 1px solid #e2e5e9;
  border-radius: 10px;
  background: #fff;
  padding: 6px 10px;
  font: inherit;
  color: #596273;
}

.health {
  width: min(100%, 560px);
  margin: 20px auto 0;
  color: #6b7280;
  font-size: 0.8rem;
}

.health h2 {
  font-size: 0.8rem;
}

.health ul {
  display: flex;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
