<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { Screen } from '../../components/screen'
import type { Health } from '../../lib/health'
import BankCheckAge from './BankCheckAge.vue'

defineProps<{ health: Health | null; unreachable: boolean }>()
const emit = defineEmits<{ open: [screen: Screen] }>()
const { t } = useI18n()
</script>

<template>
  <section class="more-panel">
    <article class="mockup-card">
      <h2>{{ t('more.ledger') }}</h2>
      <button
        type="button"
        class="row-action"
        data-testid="open-opening"
        @click="emit('open', 'opening')"
      >
        {{ t('opening.heading') }}
      </button>
      <button
        type="button"
        class="row-action"
        data-testid="open-categories"
        @click="emit('open', 'categories')"
      >
        {{ t('categories.heading') }}
      </button>
      <BankCheckAge class="age" />
    </article>
    <article class="mockup-card session">
      <h2>{{ t('session.heading') }}</h2>
      <a class="session-action" data-testid="logout" href="/cdn-cgi/access/logout">{{
        t('session.logout')
      }}</a>
    </article>
    <article class="mockup-card health">
      <h2>{{ t('health.heading') }}</h2>
      <p v-if="unreachable">{{ t('health.unreachable') }}</p>
      <ul v-else-if="health">
        <li>{{ t('health.api', { status: health.status }) }}</li>
        <li>{{ t('health.db', { status: health.db }) }}</li>
      </ul>
    </article>
  </section>
</template>

<style scoped>
p {
  margin: 0;
}

.more-panel {
  display: grid;
  gap: 12px;
}

.mockup-card {
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  padding: 16px;
  box-shadow: var(--shadow);
}

.mockup-card h2 {
  margin: 0 0 12px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 650;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.row-action {
  width: 100%;
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  padding: 9px 13px;
  color: var(--text);
  font: inherit;
  font-weight: 650;
  text-align: left;
  cursor: pointer;
}

.row-action + .row-action,
.age {
  margin-top: 8px;
}

.session {
  display: grid;
  gap: 8px;
}

.session h2 {
  margin-bottom: 4px;
}

.health {
  color: var(--muted);
  font-size: 13px;
}

.health p {
  color: var(--bad);
}

.health ul {
  display: flex;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
