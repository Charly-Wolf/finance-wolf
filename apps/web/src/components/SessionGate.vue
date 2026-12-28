<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { checkSession, session } from '../composables/useSession'

const { t } = useI18n()
</script>

<template>
  <div class="gate">
    <p v-if="session === 'checking'" role="status">{{ t('session.checking') }}</p>
    <template v-else-if="session === 'signed-out'">
      <p>{{ t('session.signedOut') }}</p>
      <a class="session-action" data-testid="login" href="/api/login">{{ t('session.login') }}</a>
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
</template>

<style scoped>
p {
  margin: 0;
}

.gate {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 16px;
  text-align: center;
}
</style>
