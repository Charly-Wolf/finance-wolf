<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBar from './components/AppBar.vue'
import BottomNav from './components/BottomNav.vue'
import type { Screen } from './components/screen'
import SessionGate from './components/SessionGate.vue'
import BalancesScreen from './features/balances/BalancesScreen.vue'
import HistoryScreen from './features/history/HistoryScreen.vue'
import MoreScreen from './features/more/MoreScreen.vue'
import { fetchHealth, type Health } from './lib/health'
import ObligationsScreen from './features/obligations/ObligationsScreen.vue'
import PulseScreen from './features/pulse/PulseScreen.vue'
import QuickAddScreen from './features/quick-add/QuickAddScreen.vue'
import { currentPeriod, monthLabel } from './lib/dates'
import { checkSession, session } from './composables/useSession'

const { t } = useI18n()
const health = ref<Health | null>(null)
const unreachable = ref(false)
const obligationSummary = ref<{ count: number; paid: number } | null>(null)
const screen = ref<Screen>('pulse')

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
  if (screen.value === 'balances') return t('balances.subtitle')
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
      <AppBar :title="title" :subtitle="subtitle" :signed-in="session === 'signed-in'" />

      <SessionGate v-if="session !== 'signed-in'" class="screen-content" />

      <div v-else class="screen-content" tabindex="0">
        <PulseScreen v-if="screen === 'pulse'" @open-obligations="screen = 'obligations'" />
        <QuickAddScreen v-else-if="screen === 'quick-add'" />
        <BalancesScreen v-else-if="screen === 'balances'" @open-history="screen = 'history'" />
        <HistoryScreen v-else-if="screen === 'history'" @back="screen = 'balances'" />
        <ObligationsScreen
          v-else-if="screen === 'obligations'"
          @summary="obligationSummary = $event"
        />
        <MoreScreen v-else :health="health" :unreachable="unreachable" />
      </div>

      <!-- History is opened from Saldos, so that tab stays selected. -->
      <BottomNav
        v-if="session === 'signed-in'"
        :model-value="screen === 'history' ? 'balances' : screen"
        @update:model-value="screen = $event"
      />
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

.screen-content {
  flex: 1;
  overflow-y: auto;
  padding: 0 16px 96px;
  overscroll-behavior: contain;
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
