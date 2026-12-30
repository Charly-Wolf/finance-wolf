<script setup lang="ts">
import { PERSON_NAMES } from '@finance-wolf/shared'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import type { Screen } from '../../components/screen'
import type { Health } from '../../lib/health'
import { useViewer } from '../../composables/useViewer'
import BankCheckAge from './BankCheckAge.vue'
import PrivacySwitches from './PrivacySwitches.vue'

defineProps<{ health: Health | null; unreachable: boolean }>()
const emit = defineEmits<{ open: [screen: Screen] }>()
const { t } = useI18n()
const { me, other } = useViewer()
</script>

<template>
  <section class="settings">
    <div class="profile">
      <span :class="['avatar', `person-${me.toLowerCase()}`]" aria-hidden="true">{{ me }}</span>
      <div>
        <b>{{ PERSON_NAMES[me] }}</b>
        <small>{{ t('more.signedIn') }}</small>
      </div>
    </div>

    <div class="head">
      <h2><AppIcon name="user" />{{ t('more.mine.title') }}</h2>
      <p>{{ t('more.mine.about', { name: PERSON_NAMES[other] }) }}</p>
    </div>
    <div class="group">
      <PrivacySwitches />
      <BankCheckAge class="divided" />
    </div>

    <div class="head">
      <h2><AppIcon name="users" />{{ t('more.shared.title') }}</h2>
      <p>{{ t('more.shared.about') }}</p>
    </div>
    <div class="group">
      <button type="button" class="row" data-testid="open-opening" @click="emit('open', 'opening')">
        <span class="ic"><AppIcon name="scale" /></span>
        <span class="txt">
          <b>{{ t('opening.heading') }}</b>
          <small>{{ t('more.openingAbout') }}</small>
        </span>
        <AppIcon name="chevron" class="chevron" />
      </button>
      <button
        type="button"
        class="row divided"
        data-testid="open-categories"
        @click="emit('open', 'categories')"
      >
        <span class="ic"><AppIcon name="list" /></span>
        <span class="txt">
          <b>{{ t('categories.heading') }}</b>
          <small>{{ t('more.categoriesAbout') }}</small>
        </span>
        <AppIcon name="chevron" class="chevron" />
      </button>
    </div>

    <div class="group">
      <a class="row logout" data-testid="logout" href="/cdn-cgi/access/logout">
        <AppIcon name="logout" />{{ t('session.logout') }}
      </a>
    </div>

    <p v-if="unreachable" class="status bad" role="alert">{{ t('health.unreachable') }}</p>
    <p v-else-if="health && health.status === 'ok' && health.db === 'ok'" class="status">
      <span class="dot" />{{ t('health.allGood') }}
    </p>
    <p v-else-if="health" class="status bad">
      {{ t('health.api', { status: health.status }) }} ·
      {{ t('health.db', { status: health.db }) }}
    </p>
  </section>
</template>

<style scoped src="./rows.css"></style>

<style scoped>
.profile {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 6px 4px 14px;
}

.profile b {
  display: block;
  font-size: 20px;
  letter-spacing: -0.01em;
}

.profile small {
  color: var(--muted);
  font-size: 12.5px;
}

.avatar {
  display: grid;
  width: 52px;
  height: 52px;
  flex: none;
  place-items: center;
  border-radius: 50%;
  background: var(--carlos-soft);
  color: var(--carlos);
  font-size: 20px;
  font-weight: 700;
}

.avatar.person-d {
  background: var(--dani-soft);
  color: var(--dani);
}

.head {
  margin: 10px 0 8px;
  padding: 0 6px;
}

.head h2 {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  font-size: 14px;
}

.head .icon {
  width: 16px;
  height: 16px;
}

.head p {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 12.5px;
}

.group {
  overflow: hidden;
  margin-bottom: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  box-shadow: var(--shadow);
}

.divided {
  border-top: 1px solid var(--line);
}

.logout {
  min-height: 52px;
  justify-content: center;
  color: var(--bad);
  font-weight: 650;
}

.logout .icon {
  width: 18px;
  height: 18px;
}

.status {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin: 4px 0 12px;
  color: var(--muted);
  font-size: 11.5px;
}

.status.bad {
  color: var(--bad);
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ok);
}
</style>
