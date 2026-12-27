<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchHealth, type Health } from './health'
import { locales, type Locale } from './i18n'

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
    <section>
      <h2>{{ t('health.heading') }}</h2>
      <p v-if="unreachable">{{ t('health.unreachable') }}</p>
      <ul v-else-if="health">
        <li>{{ t('health.api', { status: health.status }) }}</li>
        <li>{{ t('health.db', { status: health.db }) }}</li>
      </ul>
    </section>
  </main>
</template>
