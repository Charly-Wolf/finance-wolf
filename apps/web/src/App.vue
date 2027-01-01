<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { PERSON_NAMES } from '@finance-wolf/shared'
import AppBar from './components/AppBar.vue'
import BottomNav from './components/BottomNav.vue'
import ComingSoon from './components/ComingSoon.vue'
import DiscardSheet from './components/DiscardSheet.vue'
import SessionGate from './components/SessionGate.vue'
import BalancesScreen from './features/balances/BalancesScreen.vue'
import CategoriesScreen from './features/categories/CategoriesScreen.vue'
import HistoryScreen from './features/history/HistoryScreen.vue'
import MoreScreen from './features/more/MoreScreen.vue'
import { fetchHealth, type Health } from './lib/health'
import OpeningScreen from './features/opening/OpeningScreen.vue'
import ObligationsScreen from './features/obligations/ObligationsScreen.vue'
import PulseScreen from './features/pulse/PulseScreen.vue'
import QuickAddScreen from './features/quick-add/QuickAddScreen.vue'
import { dayTitle, todayInBuenosAires } from './lib/dates'
import { BILLS_ENABLED } from './lib/features'
import { resetCardEyes } from './composables/useHiddenCard'
import { useNavigation } from './composables/useNavigation'
import { useResume } from './composables/useResume'
import { loadSettings } from './composables/useSettings'
import { checkSession, person, session } from './composables/useSession'
import type { Screen } from './components/screen'

const { t } = useI18n()
const health = ref<Health | null>(null)
const unreachable = ref(false)
const quickAdd = ref<InstanceType<typeof QuickAddScreen> | null>(null)
const { screen, leavingTo, savedMonth, open, close, keep, discard, saved } = useNavigation(
  () => quickAdd.value,
)

const area = computed(() => {
  if (session.value !== 'signed-in') return undefined
  if (screen.value === 'balances' || screen.value === 'history') return 'money'
  return screen.value === 'obligations' ? 'bills' : undefined
})
const inSettings = computed(() => ['more', 'opening', 'categories'].includes(screen.value))
/** Where the avatar was tapped, for the arrow of Ajustes. */
const settingsFrom = ref<Screen>('pulse')
function openSettings() {
  settingsFrom.value = screen.value
  open('more')
}
function back() {
  open(screen.value === 'more' ? settingsFrom.value : 'more')
}
const title = computed(() => {
  if (session.value !== 'signed-in') return t('title')
  if (screen.value === 'balances') return t('balances.heading')
  if (screen.value === 'history') return t('history.heading')
  if (screen.value === 'obligations') return t('areas.bills.title')
  if (screen.value === 'pulse') return dayTitle(todayInBuenosAires())
  if (screen.value === 'more') return t('more.heading')
  if (screen.value === 'opening') return t('opening.heading')
  if (screen.value === 'categories') return t('categories.heading')
  return t('quickAdd.heading')
})
const subtitle = computed(() => {
  if (session.value !== 'signed-in') return ''
  if (area.value) return t(`areas.${area.value}.subtitle`)
  if (screen.value === 'pulse') {
    return t('app.pulseSubtitle', { name: person.value && PERSON_NAMES[person.value] })
  }
  if (screen.value === 'opening') return t('opening.subtitle')
  if (screen.value === 'categories') return t('categories.subtitle')
  return ''
})

watch(session, async (state) => {
  if (state !== 'signed-in') return
  void loadSettings()
  try {
    health.value = await fetchHealth()
    unreachable.value = false
  } catch {
    unreachable.value = true
  }
})

// Coming back is opening the app again: the cards are as the settings say.
useResume(() => {
  if (session.value !== 'signed-in') return
  resetCardEyes()
  void loadSettings()
})

onMounted(checkSession)
</script>

<template>
  <div class="app-stage">
    <main class="phone-shell" data-testid="app-shell">
      <AppBar
        :title="title"
        :subtitle="subtitle"
        :area="area"
        :person="session === 'signed-in' && screen !== 'more' ? person : undefined"
        :close-label="
          session === 'signed-in' && screen === 'quick-add' ? t('entry.close') : undefined
        "
        :menu-label="session === 'signed-in' && !inSettings ? t('navigation.settings') : undefined"
        :back-label="session === 'signed-in' && inSettings ? t('navigation.back') : undefined"
        :stars-label="
          session === 'signed-in' && screen === 'quick-add' ? t('message.open') : undefined
        "
        :stars-caption="t('message.caption')"
        :icon="screen === 'history' ? 'list' : undefined"
        @close="close"
        @settings="openSettings"
        @back="back"
        @stars="quickAdd?.openMessage()"
      />

      <SessionGate v-if="session !== 'signed-in'" class="screen-content" />

      <div v-else class="screen-content" tabindex="0">
        <PulseScreen v-if="screen === 'pulse'" @open="open" />
        <QuickAddScreen v-else-if="screen === 'quick-add'" ref="quickAdd" @saved="saved" />
        <BalancesScreen v-else-if="screen === 'balances'" @open="open" />
        <HistoryScreen v-else-if="screen === 'history'" :saved-month="savedMonth" />
        <template v-else-if="screen === 'obligations'">
          <ObligationsScreen v-if="BILLS_ENABLED" />
          <div v-else class="mockup-card area-bills"><ComingSoon /></div>
        </template>
        <OpeningScreen v-else-if="screen === 'opening'" />
        <CategoriesScreen v-else-if="screen === 'categories'" />
        <MoreScreen v-else :health="health" :unreachable="unreachable" @open="open" />
      </div>

      <BottomNav
        v-if="session === 'signed-in'"
        :model-value="screen"
        @update:model-value="open"
        @close="close"
      />
      <DiscardSheet v-if="leavingTo" :unclear="quickAdd?.unclear" @keep="keep" @discard="discard" />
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
  box-shadow: 0 18px 50px color-mix(in srgb, var(--text) 18%, transparent);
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
