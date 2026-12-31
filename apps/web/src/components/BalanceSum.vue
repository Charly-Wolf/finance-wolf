<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useViewer } from '../composables/useViewer'
import { formatMoney, maskedMoney } from '../lib/money'
import type { PersonPart } from '../lib/personAmounts'

const props = defineProps<{ part: PersonPart; hidden?: boolean }>()
const { t } = useI18n()
const { me, otherName } = useViewer()

/** What the balance is made of. One line alone would only repeat the figure of the dollars. */
const lines = computed(() => {
  const { person, currency, minor, poolMinor, ownMinor } = props.part
  const side = person === me.value ? 'mine' : 'theirs'
  // What is left once both parts are taken off is the debt, seen from this person.
  const debt = minor - poolMinor - ownMinor
  const found: { key: string; text: string; minor: number }[] = []
  if (currency === 'ARS' || poolMinor !== 0)
    found.push({ key: 'half', text: t('balances.sum.half'), minor: poolMinor })
  if (ownMinor !== 0) {
    const text = t(`balances.sum.own.${side === 'mine' ? `mine.${person}` : side}`)
    found.push({ key: 'own', text, minor: ownMinor })
  }
  if (debt !== 0) {
    const text = t(`balances.sum.${side}.${debt > 0 ? 'plus' : 'minus'}`, { name: otherName.value })
    found.push({ key: 'debt', text, minor: Math.abs(debt) })
  }
  return currency === 'ARS' || found.length > 1 ? found : []
})
</script>

<template>
  <dl v-if="lines.length" class="sum">
    <div v-for="line in lines" :key="line.key">
      <dt>{{ line.text }}</dt>
      <dd>
        {{ hidden ? maskedMoney(part.currency) : formatMoney(line.minor, part.currency) }}
      </dd>
    </div>
  </dl>
</template>

<style scoped>
.sum {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 3px 0 0;
  font-size: var(--font-m);
  font-variant-numeric: tabular-nums;
}

.sum > div {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 10px;
}

dd {
  margin: 0 0 0 auto;
  white-space: nowrap;
}
</style>
