<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import BalanceScreen from './BalanceScreen.vue'
import { fetchHealth, type Health } from './health'
import ObligationsScreen from './ObligationsScreen.vue'
import { currentPeriod, monthLabel } from './obligations'
import PulseScreen from './PulseScreen.vue'
import QuickAdd from './QuickAdd.vue'
import { checkSession, session } from './session'

const { t } = useI18n()
const health = ref<Health | null>(null)
const unreachable = ref(false)
const obligationSummary = ref<{ count: number; paid: number } | null>(null)
const screen = ref<'pulse' | 'quick-add' | 'balances' | 'obligations' | 'more'>('pulse')

const title = computed(() => {
  if (session.value !== 'signed-in') return t('title')
  if (screen.value === 'pulse') return monthLabel(currentPeriod())
  if (screen.value === 'more') return t('more.heading')
  return t(`${screen.value === 'quick-add' ? 'quickAdd' : screen.value}.heading`)
})
const subtitle = computed(() => {
  if (session.value !== 'signed-in') return ''
  if (screen.value === 'pulse') {
    const day = new Intl.DateTimeFormat('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      day: 'numeric',
      month: 'short',
    }).format(new Date())
    return t('app.pulseSubtitle', { day })
  }
  if (screen.value === 'more') return t('app.settingsSubtitle')
  if (screen.value === 'obligations' && obligationSummary.value) {
    return t('obligations.summary', obligationSummary.value)
  }
  return ''
})

watch(session, async (state) => {
  if (state !== 'signed-in') return
  try {
    health.value = await fetchHealth()
    unreachable.value = false
  } catch {
    unreachable.value = true
  }
})

onMounted(checkSession)
</script>

<template>
  <div class="app-stage">
    <main class="phone-shell" data-testid="app-shell">
      <header class="app-bar">
        <div class="brand">
          <span class="brand-mark">FW</span>
          <div>
            <h1>{{ title }}</h1>
            <p v-if="subtitle">{{ subtitle }}</p>
          </div>
        </div>
        <span v-if="session === 'signed-in'" class="avatar" role="img" aria-label="Carlos">C</span>
      </header>

      <div v-if="session !== 'signed-in'" class="screen-content gate">
        <p v-if="session === 'checking'" role="status">{{ t('session.checking') }}</p>
        <template v-else-if="session === 'signed-out'">
          <p>{{ t('session.signedOut') }}</p>
          <a class="session-action" data-testid="login" href="/api/login">{{
            t('session.login')
          }}</a>
        </template>
        <template v-else-if="session === 'not-member'">
          <p role="alert">{{ t('session.notMember') }}</p>
          <a class="session-action" data-testid="logout" href="/cdn-cgi/access/logout">{{
            t('session.logout')
          }}</a>
        </template>
        <template v-else>
          <p role="alert">{{ t('session.unavailable') }}</p>
          <button class="session-action" type="button" data-testid="retry" @click="checkSession">
            {{ t('session.retry') }}
          </button>
        </template>
      </div>

      <div v-else class="screen-content" tabindex="0">
        <PulseScreen v-if="screen === 'pulse'" @open-obligations="screen = 'obligations'" />
        <QuickAdd v-else-if="screen === 'quick-add'" />
        <BalanceScreen v-else-if="screen === 'balances'" />
        <ObligationsScreen
          v-else-if="screen === 'obligations'"
          @summary="obligationSummary = $event"
        />
        <section v-else class="more-panel">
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
      </div>

      <nav
        v-if="session === 'signed-in'"
        class="bottom-nav"
        data-testid="bottom-navigation"
        :aria-label="t('navigation.label')"
      >
        <button
          type="button"
          data-testid="screen-pulse"
          :aria-pressed="screen === 'pulse'"
          @click="screen = 'pulse'"
        >
          <AppIcon name="home" />
          <span>{{ t('navigation.pulse') }}</span>
        </button>
        <button
          type="button"
          data-testid="screen-obligations"
          :aria-pressed="screen === 'obligations'"
          @click="screen = 'obligations'"
        >
          <AppIcon name="list" />
          <span>{{ t('navigation.obligations') }}</span>
        </button>
        <button
          class="quick-add-fab"
          type="button"
          data-testid="screen-quick-add"
          :aria-label="t('navigation.quickAdd')"
          :aria-pressed="screen === 'quick-add'"
          @click="screen = 'quick-add'"
        >
          <AppIcon name="plus" />
        </button>
        <button
          type="button"
          data-testid="screen-balances"
          :aria-pressed="screen === 'balances'"
          @click="screen = 'balances'"
        >
          <AppIcon name="scale" />
          <span>{{ t('navigation.balances') }}</span>
        </button>
        <button
          type="button"
          data-testid="screen-more"
          :aria-pressed="screen === 'more'"
          @click="screen = 'more'"
        >
          <AppIcon name="more" />
          <span>{{ t('navigation.more') }}</span>
        </button>
      </nav>
    </main>
  </div>
</template>

<style scoped>
.app-stage {
  min-height: 100vh;
  padding: 24px;
  display: grid;
  place-items: center;
}

.phone-shell {
  position: relative;
  display: flex;
  width: min(412px, 100%);
  height: min(915px, calc(100vh - 48px));
  min-height: min(700px, calc(100vh - 48px));
  overflow: hidden;
  flex-direction: column;
  border-radius: 28px;
  background: var(--bg);
  box-shadow: 0 18px 50px rgb(15 23 42 / 18%);
}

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

.screen-content {
  flex: 1;
  overflow-y: auto;
  padding: 0 16px 96px;
  overscroll-behavior: contain;
}

.bottom-nav {
  position: absolute;
  z-index: 5;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  height: calc(76px + env(safe-area-inset-bottom));
  align-items: center;
  justify-content: space-around;
  padding: 0 10px env(safe-area-inset-bottom);
  border-top: 1px solid var(--line);
  background: rgb(255 255 255 / 94%);
  backdrop-filter: blur(14px);
}

.bottom-nav button {
  display: flex;
  width: 64px;
  align-items: center;
  flex-direction: column;
  gap: 3px;
  border: 0;
  color: var(--muted);
  background: transparent;
  font-size: 11px;
  font-weight: 600;
}

.bottom-nav button[aria-pressed='true'] {
  color: var(--brand);
}

.bottom-nav .quick-add-fab {
  width: 54px;
  height: 54px;
  justify-content: center;
  margin-top: -26px;
  border-radius: 18px;
  color: #fff;
  background: var(--brand);
  box-shadow: 0 6px 16px rgb(13 122 105 / 35%);
}

.quick-add-fab :deep(.icon) {
  width: 26px;
  height: 26px;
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

.session {
  display: grid;
  gap: 8px;
}

.session h2 {
  margin-bottom: 4px;
}

.session-action {
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 10px;
  color: var(--brand);
  background: var(--card);
  font: inherit;
  font-weight: 650;
  text-align: center;
  text-decoration: none;
}

.gate {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 16px;
  text-align: center;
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

@media (max-width: 459px) {
  .app-stage {
    display: block;
    padding: 0;
  }

  .phone-shell {
    width: 100%;
    height: 100dvh;
    min-height: 100dvh;
    border-radius: 0;
    box-shadow: none;
  }
}
</style>
